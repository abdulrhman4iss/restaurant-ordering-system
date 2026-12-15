import { seedCategories, seedItems, seedSettings, seedZones } from "./seed";
import { supabase, supabaseConfigured } from "./supabase";
import type { Category, DeliveryZone, MenuItem, Order, OrderStatus, Settings } from "./types";
import { clampDiscount, discountedPrice } from "./price";
import { sanitizeCurrency } from "./currency";

/**
 * Data layer. When Supabase env vars are set, everything reads/writes
 * Supabase (Postgres + Storage + Realtime). Without them the site runs
 * in demo mode on localStorage with the seed menu, so it can be tried
 * instantly before provisioning. Same API either way.
 */
const uid = () => crypto.randomUUID();
function local<T>(key: string, seed: T): T {
  try {
    const raw = localStorage.getItem("ros_" + key);
    if (raw) return JSON.parse(raw) as T;
  } catch { /* ignore */ }
  localStorage.setItem("ros_" + key, JSON.stringify(seed));
  return structuredClone(seed);
}
function saveLocal(key: string, value: unknown) { localStorage.setItem("ros_" + key, JSON.stringify(value)); }
async function api(action: string, payload?: unknown): Promise<any> {
  const r = await fetch("/api/admin/data", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.ok === false) throw new Error(d.error || "تعذر تنفيذ العملية");
  return d;
}
const money = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;

const normSettings = (s: Partial<Settings>): Settings => ({ ...seedSettings, ...s,
  announcement: s.announcement ?? seedSettings.announcement,
  currency: sanitizeCurrency(s.currency) });
export async function getSettings(): Promise<Settings> {
  if (!supabaseConfigured) return normSettings(local("settings", seedSettings));
  const { data, error } = await supabase().from("settings").select("*").eq("id", 1).single();
  // Merge seed defaults: rows saved before the announcement column existed
  // (or before migration 0002 runs) still show the default announcement.
  // An explicitly cleared announcement ("") is respected and hides the bar.
  if (error) throw error;
  return data ? normSettings(data as Settings) : seedSettings;
}
export async function saveSettings(s: Settings) {
  const clean = normSettings(s);
  if (!supabaseConfigured) return saveLocal("settings", clean);
  await api("saveSettings", clean);
}
export async function getCategories(): Promise<Category[]> {
  if (!supabaseConfigured) return local("categories", seedCategories).sort((a, b) => a.sort - b.sort);
  const { data, error } = await supabase().from("categories").select("*").order("sort");
  if (error) throw error;
  return (data as Category[]) ?? [];
}
export async function saveCategory(c: Category) {
  if (!supabaseConfigured) {
    const all = local<Category[]>("categories", seedCategories);
    const i = all.findIndex((x) => x.id === c.id);
    if (i >= 0) all[i] = c; else all.push(c);
    return saveLocal("categories", all);
  }
  await api("saveCategory", c);
}
export async function deleteCategory(id: string) {
  if (!supabaseConfigured) {
    saveLocal("categories", local<Category[]>("categories", seedCategories).filter((c) => c.id !== id));
    saveLocal("items", local<MenuItem[]>("items", seedItems).filter((i) => i.category_id !== id));
    return;
  }
  await api("deleteCategory", { id });
}
const normItem = (i: MenuItem): MenuItem => ({ ...i, price: money(i.price),
  discount_percent: clampDiscount(i.discount_percent), rating: Number(i.rating ?? 0),
  addons: (Array.isArray(i.addons) ? i.addons : []).map((a) => ({ name: a.name, price: money(a.price) })) });
export async function getItems(): Promise<MenuItem[]> {
  if (!supabaseConfigured) return local<MenuItem[]>("items", seedItems).map(normItem);
  const { data, error } = await supabase().from("menu_items").select("*").order("name");
  if (error) throw error;
  return ((data ?? []) as MenuItem[]).map(normItem);
}
export async function saveItem(raw: MenuItem) {
  const item = normItem(raw);
  if (!supabaseConfigured) {
    const all = local<MenuItem[]>("items", seedItems);
    const i = all.findIndex((x) => x.id === item.id);
    if (i >= 0) all[i] = item; else all.push(item);
    return saveLocal("items", all);
  }
  await api("saveItem", item);
}
export async function deleteItem(id: string) {
  if (!supabaseConfigured) return saveLocal("items", local<MenuItem[]>("items", seedItems).filter((i) => i.id !== id));
  await api("deleteItem", { id });
}
const normZone = (z: DeliveryZone): DeliveryZone => {
  const eta = Math.round(Number(z.eta_minutes));
  const seedEta = seedZones.find((s) => s.id === z.id)?.eta_minutes ?? 30;
  return { ...z, fee: money(z.fee), min_order: money(z.min_order),
    eta_minutes: Number.isFinite(eta) && eta >= 5 && eta <= 180 ? eta : seedEta };
};
export async function getZones(): Promise<DeliveryZone[]> {
  if (!supabaseConfigured) return local("zones", seedZones).map(normZone);
  const { data, error } = await supabase().from("delivery_zones").select("*").order("name");
  if (error) throw error;
  return ((data ?? []) as DeliveryZone[]).map(normZone);
}
export async function saveZone(input: DeliveryZone) {
  const z = normZone(input);
  if (!supabaseConfigured) {
    const all = local<DeliveryZone[]>("zones", seedZones);
    const i = all.findIndex((x) => x.id === z.id);
    if (i >= 0) all[i] = z; else all.push(z);
    return saveLocal("zones", all);
  }
  await api("saveZone", z);
}
export async function deleteZone(id: string) {
  if (!supabaseConfigured) return saveLocal("zones", local<DeliveryZone[]>("zones", seedZones).filter((z) => z.id !== id));
  await api("deleteZone", { id });
}

export async function createOrder(o: Omit<Order, "id" | "code" | "created_at" | "status">,
  meta?: { id: string; code: string }): Promise<Order> {
  const order: Order = {
    ...o, id: meta?.id ?? uid(), status: "new", created_at: new Date().toISOString(),
    code: meta?.code ?? "طلب-" + Date.now().toString(36).toUpperCase().slice(-6),
  };
  if (!supabaseConfigured) {
    const all = local<Order[]>("orders", []);
    const existing = all.find((x) => x.id === order.id);
    if (existing) return existing; // duplicate submit / retry
    // Demo parity with server: recompute discounted prices/fees from data.
    const menu = local<MenuItem[]>("items", seedItems).map(normItem);
    let subtotal = 0;
    const lines = order.lines.map((l) => {
      const item = menu.find((i) => i.id === l.item_id);
      if (!item || !item.available) throw new Error("صنف غير متاح: " + l.name);
      const qty = Math.min(99, Math.max(1, Math.floor(Number(l.qty)) || 1));
      const wanted = (l.addons ?? []).map((a) => a.name);
      const addons = item.addons.filter((a) => wanted.includes(a.name));
      const unit = discountedPrice(item.price, item.discount_percent);
      subtotal = money(subtotal + (unit + addons.reduce((s, a) => s + a.price, 0)) * qty);
      return { ...l, name: item.name, price: unit, qty, addons,
        original_price: item.price, discount_percent: item.discount_percent };
    });
    let fee = 0;
    if (order.type === "delivery") {
      const zone = local<DeliveryZone[]>("zones", seedZones).find((z) => z.id === order.zone_id);
      if (!zone) throw new Error("منطقة توصيل غير صحيحة");
      if (subtotal < money(zone.min_order)) throw new Error(`الحد الأدنى للطلب في ${zone.name} هو ${money(zone.min_order)} ${sanitizeCurrency(local("settings", seedSettings).currency)}`);
      fee = money(zone.fee);
    }
    const finalOrder = { ...order, lines, subtotal, delivery_fee: fee, total: money(subtotal + fee) };
    all.unshift(finalOrder); saveLocal("orders", all);
    return finalOrder;
  }
  const d = await api("createOrder", order);
  return d.data as Order;
}
const normOrder = (o: Order): Order => ({ ...o, subtotal: money(o.subtotal), delivery_fee: money(o.delivery_fee), total: money(o.total),
  lines: (Array.isArray(o.lines) ? o.lines : []).map((l) => ({ ...l, price: money(l.price), qty: Number(l.qty) || 1,
    original_price: l.original_price === undefined ? undefined : money(l.original_price),
    discount_percent: clampDiscount(l.discount_percent),
    addons: (Array.isArray(l.addons) ? l.addons : []).filter((a) => a && typeof a.name === "string")
      .map((a) => ({ name: a.name, price: money(a.price) })) })) });
export async function getOrders(): Promise<Order[]> {
  if (!supabaseConfigured) return local<Order[]>("orders", []).map(normOrder);
  const d = await api("listOrders", {});
  return ((d.data ?? []) as Order[]).map(normOrder);
}
export async function getOrder(id: string): Promise<Order | null> {
  if (!supabaseConfigured) { const o = local<Order[]>("orders", []).find((x) => x.id === id); return o ? normOrder(o) : null; }
  const d = await api("getOrder", { id });
  return d.data ? normOrder(d.data as Order) : null;
}
export async function updateOrderStatus(id: string, status: OrderStatus) {
  if (!supabaseConfigured) {
    const all = local<Order[]>("orders", []);
    const o = all.find((x) => x.id === id);
    if (o) { o.status = status; saveLocal("orders", all); }
    return;
  }
  await api("updateOrderStatus", { id, status });
}

/** Upload an image (menu item or logo). Supabase Storage in production,
 *  inline data URL in demo mode. Returns a public URL. */
export async function uploadImage(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024 || file.size === 0)
    throw new Error("الصورة يجب أن تكون PNG أو JPG أو WebP أو GIF بحجم أقل من 5MB");
  if (!supabaseConfigured) {
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  const form = new FormData(); form.append("file", file);
  const r = await fetch("/api/admin/data", { method: "POST", body: form });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) throw new Error(d.error || "تعذر رفع الصورة");
  return d.url as string;
}

export function subscribeOrders(onChange: () => void): () => void {
  if (!supabaseConfigured) {
    const t = setInterval(onChange, 4000);
    return () => clearInterval(t);
  }
  // Polling only: anon realtime on orders would expose customer data.
  const t = setInterval(onChange, 8000);
  return () => clearInterval(t);
}
export { uid };
