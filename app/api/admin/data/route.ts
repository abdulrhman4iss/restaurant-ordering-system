import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { roleFromRequest } from "@/lib/auth";

/**
 * Server-side data gateway.
 * Dashboard writes/reads of orders must NOT go through the public anon
 * key (RLS correctly rejects anon writes and would expose all orders).
 * The role cookie (owner/cashier) is checked here, then Supabase is
 * accessed with SUPABASE_SERVICE_ROLE_KEY (server-only env in Vercel).
 * createOrder is public but prices/fees/open-state are recomputed from
 * the database so a tampered client cannot change totals.
 */
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars missing");
  return createClient(url, key, { auth: { persistSession: false } });
}
const bad = (m: string, s = 400) => NextResponse.json({ ok: false, error: m }, { status: s });
const num = (v: unknown) => Number(v ?? 0);

export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("multipart/form-data")) {
      if (roleFromRequest(req) !== "owner") return bad("غير مصرح", 401);
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return bad("لا توجد صورة");
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024)
        return bad("الصورة يجب أن تكون ملف صورة بحجم أقل من 5MB");
      const path = `${Date.now()}-${file.name.replace(/[^\w.]+/g, "_")}`;
      const { error } = await db().storage.from("menu-images")
        .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true });
      if (error) throw error;
      return NextResponse.json({ ok: true, url: db().storage.from("menu-images").getPublicUrl(path).data.publicUrl });
    }

    const { action, payload } = await req.json().catch(() => ({}));
    const role = roleFromRequest(req);
    const ownerOnly = ["saveSettings", "saveCategory", "deleteCategory", "saveItem", "deleteItem", "saveZone", "deleteZone"];
    if (ownerOnly.includes(action) && role !== "owner") return bad("غير مصرح", 401);
    if (["listOrders", "updateOrderStatus"].includes(action) && !role) return bad("غير مصرح", 401);
    const s = db();
    const run = async (q: PromiseLike<{ error: unknown }>) => {
      const { error } = await q;
      if (error) throw error;
      return NextResponse.json({ ok: true });
    };

    switch (action) {
      case "saveSettings": return run(s.from("settings").upsert({ id: 1, ...payload }));
      case "saveCategory": return run(s.from("categories").upsert(payload));
      case "deleteCategory": return run(s.from("categories").delete().eq("id", payload.id));
      case "saveItem": return run(s.from("menu_items").upsert(payload));
      case "deleteItem": return run(s.from("menu_items").delete().eq("id", payload.id));
      case "saveZone": return run(s.from("delivery_zones").upsert(payload));
      case "deleteZone": return run(s.from("delivery_zones").delete().eq("id", payload.id));
      case "updateOrderStatus": {
        if (!["new", "preparing", "ready", "on_the_way", "delivered", "cancelled"].includes(payload.status))
          return bad("حالة غير صحيحة");
        return run(s.from("orders").update({ status: payload.status }).eq("id", payload.id));
      }
      case "listOrders": {
        const { data, error } = await s.from("orders").select("*")
          .order("created_at", { ascending: false }).limit(200);
        if (error) throw error;
        return NextResponse.json({ ok: true, data });
      }
      case "createOrder": {
        const o = payload ?? {};
        if (!Array.isArray(o.lines) || o.lines.length === 0) return bad("السلة فارغة");
        if (!String(o.customer_name ?? "").trim()) return bad("اكتب الاسم");
        if (!/^\+?\d{7,15}$/.test(String(o.customer_phone ?? ""))) return bad("رقم جوال غير صحيح");
        const { data: settings } = await s.from("settings").select("is_open").eq("id", 1).single();
        if (settings && settings.is_open === false) return bad("المطعم مغلق حاليًا");
        const ids = o.lines.map((l: any) => l.item_id);
        const { data: items, error: ie } = await s.from("menu_items").select("*").in("id", ids);
        if (ie) throw ie;
        let subtotal = 0;
        const lines = o.lines.map((l: any) => {
          const item = (items ?? []).find((i: any) => i.id === l.item_id);
          if (!item || item.available === false) throw new Error("صنف غير متاح: " + (l.name ?? ""));
          const qty = Math.min(99, Math.max(1, Math.floor(num(l.qty)) || 1));
          const wanted: string[] = (l.addons ?? []).map((a: any) => a.name);
          const addons = (item.addons ?? []).filter((a: any) => wanted.includes(a.name))
            .map((a: any) => ({ name: a.name, price: num(a.price) }));
          subtotal += (num(item.price) + addons.reduce((x: number, a: any) => x + a.price, 0)) * qty;
          return { item_id: item.id, name: item.name, price: num(item.price), qty, addons,
            spice: l.spice || undefined, note: String(l.note ?? "").slice(0, 200) || undefined };
        });
        let fee = 0;
        if (o.type === "delivery") {
          if (!String(o.address ?? "").trim()) return bad("اكتب عنوان التوصيل");
          const { data: zone } = await s.from("delivery_zones").select("*").eq("id", o.zone_id).single();
          if (!zone) return bad("منطقة توصيل غير صحيحة");
          if (subtotal < num(zone.min_order)) return bad(`الحد الأدنى للطلب في ${zone.name} هو ${num(zone.min_order)} ر.س`);
          fee = num(zone.fee);
        } else if (o.type !== "pickup") return bad("طريقة استلام غير صحيحة");
        const order = {
          id: o.id, code: o.code, type: o.type, status: "new",
          customer_name: String(o.customer_name).trim().slice(0, 80),
          customer_phone: String(o.customer_phone),
          address: o.type === "delivery" ? String(o.address).trim().slice(0, 300) : "",
          zone_id: o.type === "delivery" ? o.zone_id : null,
          lines, subtotal, delivery_fee: fee, total: subtotal + fee, payment: "cash",
        };
        const { data, error } = await s.from("orders").insert(order).select().single();
        if (error) throw error;
        return NextResponse.json({ ok: true, data });
      }
      default: return bad("إجراء غير معروف");
    }
  } catch (e) {
    return bad(e instanceof Error ? e.message : "خطأ في الخادم", 500);
  }
}
