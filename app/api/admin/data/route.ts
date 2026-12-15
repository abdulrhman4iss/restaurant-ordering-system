import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { roleFromRequest } from "@/lib/auth";
import { clientIp, rateLimited } from "@/lib/ratelimit";
import { DEFAULT_CURRENCY, isValidCurrency, sanitizeCurrency } from "@/lib/currency";
import { clampDiscount, discountedPrice } from "@/lib/price";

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


const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const moneyOk = (v: unknown, max = 100000) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max;
const urlOk = (v: unknown) => { const u = String(v ?? "").trim();
  if (u === "") return true;
  if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(u)) return u.length <= 400000;
  return u.length <= 2000 && /^https:\/\/[^\s"'<>]+$/i.test(u); };
const idOk = (v: unknown) => /^[A-Za-z0-9_-]{1,64}$/.test(String(v ?? ""));
function clean(action: string, pl: any): any | string {
  if (action === "listOrders") return {};
  if (!pl || typeof pl !== "object") return "بيانات غير صحيحة";
  switch (action) {
    case "saveSettings": {
      if (!str(pl.restaurant_name, 80)) return "اكتب اسم المطعم";
      if (!urlOk(pl.logo_url)) return "رابط الشعار غير صحيح";
      const phone = str(pl.phone, 20).replace(/[\s\-().]/g, "");
      if (phone && !/^(\+[1-9]\d{6,14}|\d{7,15})$/.test(phone)) return "رقم جوال المطعم غير صحيح";
      if (pl.currency !== undefined && !isValidCurrency(pl.currency)) return "عملة غير صحيحة";
      return { restaurant_name: str(pl.restaurant_name, 80), tagline: str(pl.tagline, 160),
        logo_url: str(pl.logo_url, 2000), phone, address: str(pl.address, 300),
        is_open: pl.is_open !== false, announcement: str(pl.announcement, 300),
        currency: pl.currency === undefined ? DEFAULT_CURRENCY : sanitizeCurrency(pl.currency) };
    }
    case "saveCategory":
      if (!idOk(pl.id) || !str(pl.name, 60)) return "اكتب اسم القسم";
      return { id: pl.id, name: str(pl.name, 60), sort: Math.min(9999, Math.max(0, Math.floor(num(pl.sort)) || 0)) };
    case "saveItem": {
      if (!idOk(pl.id) || !idOk(pl.category_id) || !str(pl.name, 120)) return "اكتب اسم الطبق واختر قسمه";
      if (!moneyOk(pl.price) || Number(pl.price) <= 0) return "سعر الطبق غير صحيح";
      if (pl.discount_percent !== undefined && pl.discount_percent !== null &&
          (!Number.isFinite(Number(pl.discount_percent)) || Number(pl.discount_percent) < 0 || Number(pl.discount_percent) > 100))
        return "نسبة الخصم يجب أن تكون بين 0 و 100";
      if (!urlOk(pl.image_url)) return "رابط صورة الطبق غير صحيح";
      const addons = (Array.isArray(pl.addons) ? pl.addons : []).slice(0, 20);
      if (addons.some((a: any) => !str(a?.name, 80) || !moneyOk(a?.price, 10000))) return "راجع إضافات الطبق";
      const seen = new Set<string>();
      return { id: pl.id, category_id: pl.category_id, name: str(pl.name, 120),
        description: str(pl.description, 500), price: Math.round(Number(pl.price) * 100) / 100,
        discount_percent: clampDiscount(pl.discount_percent),
        image_url: str(pl.image_url, 2000),
        addons: addons.filter((a: any) => !seen.has(str(a.name,80)) && seen.add(str(a.name,80)))
          .map((a: any) => ({ name: str(a.name, 80), price: Math.round(Number(a.price) * 100) / 100 })),
        spice: pl.spice === true, available: pl.available !== false,
        rating: Math.min(5, Math.max(0, Number(pl.rating) || 5)) };
    }
    case "saveZone": {
      if (!idOk(pl.id) || !str(pl.name, 80)) return "اكتب اسم المنطقة";
      if (!moneyOk(pl.fee, 10000) || !moneyOk(pl.min_order, 100000)) return "رسوم/حد المنطقة غير صحيح";
      const eta = pl.eta_minutes === undefined || pl.eta_minutes === null ? 30 : Number(pl.eta_minutes);
      if (!Number.isInteger(eta) || eta < 5 || eta > 180)
        return "وقت التوصيل المتوقع يجب أن يكون بين 5 و 180 دقيقة";
      return { id: pl.id, name: str(pl.name, 80), fee: Number(pl.fee), min_order: Number(pl.min_order), eta_minutes: eta };
    }
    default: return pl;
  }
}
const TRANSITIONS: Record<string, string[]> = {
  new: ["preparing", "cancelled"], preparing: ["ready", "cancelled"],
  ready: ["on_the_way", "delivered", "cancelled"], on_the_way: ["delivered", "cancelled"],
  delivered: [], cancelled: [],
};

export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("multipart/form-data")) {
      if (roleFromRequest(req) !== "owner") return bad("غير مصرح", 401);
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return bad("لا توجد صورة");
      if (file.size > 5 * 1024 * 1024 || file.size === 0)
        return bad("الصورة يجب أن تكون بحجم أقل من 5MB");
      const buf = Buffer.from(await file.arrayBuffer());
      const kind = buf.subarray(0, 8).toString("hex").startsWith("89504e47") ? ["png", "image/png"]
        : buf.subarray(0, 3).toString("hex") === "ffd8ff" ? ["jpg", "image/jpeg"]
        : buf.subarray(0, 4).toString("ascii") === "GIF8" ? ["gif", "image/gif"]
        : buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP" ? ["webp", "image/webp"]
        : null;
      if (!kind) return bad("الصورة يجب أن تكون PNG أو JPG أو WebP أو GIF");
      const path = `${Date.now()}-${crypto.randomUUID()}.${kind[0]}`;
      const { error } = await db().storage.from("menu-images")
        .upload(path, buf, { contentType: kind[1], upsert: false, cacheControl: "31536000" });
      if (error) throw error;
      return NextResponse.json({ ok: true, url: db().storage.from("menu-images").getPublicUrl(path).data.publicUrl });
    }

    if (Number(req.headers.get("content-length") ?? 0) > 512 * 1024) return bad("البيانات كبيرة جدًا", 413);
    const { action, payload } = await req.json().catch(() => ({}));
    const KNOWN = ["saveSettings","saveCategory","deleteCategory","saveItem","deleteItem","saveZone","deleteZone","listOrders","updateOrderStatus","createOrder","getOrder"];
    if (!KNOWN.includes(action)) return bad("إجراء غير معروف");
    if (action === "createOrder" && rateLimited(`order:${clientIp(req)}`, 20, 60 * 60 * 1000))
      return bad("طلبات كثيرة من هذا الجهاز، انتظر قليلًا", 429);
    if (action === "getOrder" && rateLimited(`track:${clientIp(req)}`, 300, 60 * 1000))
      return bad("طلبات تتبع كثيرة، انتظر قليلًا", 429);
    const role = roleFromRequest(req);
    const ownerOnly = ["saveSettings", "saveCategory", "deleteCategory", "saveItem", "deleteItem", "saveZone", "deleteZone"];
    if (ownerOnly.includes(action) && role !== "owner") return bad("غير مصرح", 401);
    if (["listOrders", "updateOrderStatus"].includes(action) && !role) return bad("غير مصرح", 401);
    if (action === "createOrder") {
      const o = payload ?? {};
      if (!Array.isArray(o.lines) || o.lines.length === 0 || o.lines.length > 50) return bad("السلة فارغة أو كبيرة جدًا");
      if (!idOk(o.id) || !/^[\p{L}\p{N}-]{3,40}$/u.test(String(o.code ?? ""))) return bad("بيانات طلب غير صحيحة");
      if (o.lines.some((l: any) => !idOk(l?.item_id) || (l.addons !== undefined && !Array.isArray(l.addons)) || (l.addons?.length ?? 0) > 20)) return bad("بيانات طلب غير صحيحة");
      if (!str(o.customer_name, 80)) return bad("اكتب الاسم");
      if (!/^(\+[1-9]\d{6,14}|\d{7,15})$/.test(String(o.customer_phone ?? "")) || /^0+$/.test(String(o.customer_phone)))
        return bad("رقم جوال غير صحيح");
      if (!["delivery", "pickup"].includes(o.type)) return bad("طريقة استلام غير صحيحة");
      if (o.type === "delivery" && !str(o.address, 300)) return bad("اكتب عنوان التوصيل");
    }
    if (action === "updateOrderStatus" &&
        (!idOk(payload?.id) || !["new","preparing","ready","on_the_way","delivered","cancelled"].includes(payload?.status)))
      return bad("حالة غير صحيحة");
    if (action === "getOrder" && !idOk(payload?.id)) return bad("طلب غير صحيح");
    const cleanedEarly = clean(action, payload);
    if (typeof cleanedEarly === "string") return bad(cleanedEarly);
    const s = db();
    const run = async (q: PromiseLike<{ error: unknown }>) => {
      const { error } = await q;
      if (error) throw error;
      return NextResponse.json({ ok: true });
    };

    const cleaned = cleanedEarly;
    switch (action) {
      case "saveSettings": return run(s.from("settings").upsert({ id: 1, ...cleaned }));
      case "saveCategory": return run(s.from("categories").upsert(cleaned));
      case "deleteCategory": if (!idOk(payload?.id)) return bad("قسم غير صحيح");
        return run(s.from("categories").delete().eq("id", payload.id));
      case "saveItem": return run(s.from("menu_items").upsert(cleaned));
      case "deleteItem": if (!idOk(payload?.id)) return bad("طبق غير صحيح");
        return run(s.from("menu_items").delete().eq("id", payload.id));
      case "saveZone": return run(s.from("delivery_zones").upsert(cleaned));
      case "deleteZone": if (!idOk(payload?.id)) return bad("منطقة غير صحيحة");
        return run(s.from("delivery_zones").delete().eq("id", payload.id));
      case "updateOrderStatus": {
        const { data: cur, error: ce } = await s.from("orders").select("status,type").eq("id", payload.id).single();
        if (ce || !cur) return bad("الطلب غير موجود", 404);
        if (cur.status === payload.status) return NextResponse.json({ ok: true }); // duplicate click
        if (!(TRANSITIONS[cur.status] ?? []).includes(payload.status))
          return bad("لا يمكن نقل الطلب لهذه الحالة");
        if (cur.type === "pickup" && payload.status === "on_the_way")
          return bad("طلب الاستلام لا يخرج للتوصيل");
        if (cur.type === "delivery" && cur.status === "ready" && payload.status === "delivered")
          return bad("طلب التوصيل يجب أن يخرج للتوصيل أولًا");
        const { data: upd, error: ue } = await s.from("orders")
          .update({ status: payload.status }).eq("id", payload.id).eq("status", cur.status).select("id");
        if (ue) throw ue;
        if (!upd?.length) return bad("تغيّرت حالة الطلب، حدّث الصفحة", 409);
        return NextResponse.json({ ok: true });
      }
      case "listOrders": {
        const { data, error } = await s.from("orders").select("*")
          .order("created_at", { ascending: false }).limit(200);
        if (error) throw error;
        return NextResponse.json({ ok: true, data });
      }
      case "createOrder": {
        const o = payload ?? {};
        if (!Array.isArray(o.lines) || o.lines.length === 0 || o.lines.length > 50) return bad("السلة فارغة أو كبيرة جدًا");
        if (!idOk(o.id) || !str(o.code, 40)) return bad("بيانات طلب غير صحيحة");
        if (!String(o.customer_name ?? "").trim()) return bad("اكتب الاسم");
        if (!/^(\+[1-9]\d{6,14}|\d{7,15})$/.test(String(o.customer_phone ?? "")) || /^0+$/.test(String(o.customer_phone))) return bad("رقم جوال غير صحيح");
        // Tolerate pre-0006 databases (no currency column yet) so orders
        // never break if code deploys before the migration runs.
        let settings: any = null;
        const withCur = await s.from("settings").select("is_open,currency").eq("id", 1).single();
        if (!withCur.error) settings = withCur.data;
        else {
          const plain = await s.from("settings").select("is_open").eq("id", 1).single();
          if (plain.error) throw plain.error;
          settings = plain.data;
        }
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
            .map((a: any) => ({ name: a.name, price: Math.round(num(a.price) * 100) / 100 }));
          const pct = clampDiscount(item.discount_percent);
          const unit = discountedPrice(num(item.price), pct);
          subtotal = Math.round((subtotal + (unit + addons.reduce((x: number, a: any) => x + a.price, 0)) * qty) * 100) / 100;
          return { item_id: item.id, name: item.name, price: unit, qty, addons,
            original_price: Math.round(num(item.price) * 100) / 100, discount_percent: pct,
            spice: ["بدون","خفيف","وسط","حار"].includes(l.spice) ? l.spice : undefined, note: String(l.note ?? "").slice(0, 200) || undefined };
        });
        let fee = 0;
        if (o.type === "delivery") {
          if (!String(o.address ?? "").trim()) return bad("اكتب عنوان التوصيل");
          const { data: zone } = await s.from("delivery_zones").select("*").eq("id", o.zone_id).single();
          if (!zone) return bad("منطقة توصيل غير صحيحة");
          if (subtotal < num(zone.min_order)) return bad(`الحد الأدنى للطلب في ${zone.name} هو ${num(zone.min_order)} ${sanitizeCurrency(settings?.currency)}`);
          fee = Math.round(num(zone.fee) * 100) / 100;
        } else if (o.type !== "pickup") return bad("طريقة استلام غير صحيحة");
        const order = {
          id: o.id, code: o.code, type: o.type, status: "new",
          customer_name: String(o.customer_name).trim().slice(0, 80),
          customer_phone: String(o.customer_phone),
          address: o.type === "delivery" ? String(o.address).trim().slice(0, 300) : "",
          zone_id: o.type === "delivery" ? o.zone_id : null,
          lines, subtotal, delivery_fee: fee, total: Math.round((subtotal + fee) * 100) / 100, payment: "cash",
        };
        const { data, error } = await s.from("orders").insert(order).select().single();
        if (error) {
          if ((error as any).code === "23505") { // duplicate submit/retry: return existing
            const { data: existing } = await s.from("orders").select("*").eq("id", order.id).single();
            if (existing && existing.customer_phone === order.customer_phone) return NextResponse.json({ ok: true, data: existing });
            if (existing) return bad("تعذر إرسال الطلب، حاول مرة أخرى", 409);
          }
          throw error;
        }
        return NextResponse.json({ ok: true, data });
      }
      case "getOrder": {
        if (!idOk(payload?.id)) return bad("طلب غير صحيح");
        const { data, error } = await s.from("orders").select("*").eq("id", payload.id).maybeSingle();
        if (error) throw error;
        return NextResponse.json({ ok: true, data: data ?? null });
      }
      default: return bad("إجراء غير معروف");
    }
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/^[\u0600-\u06FF]/.test(m)) return bad(m, 400);
    console.error("data gateway error:", JSON.stringify(e));
    return bad("حدث خطأ في الخادم، حاول مرة أخرى", 500);
  }
}
