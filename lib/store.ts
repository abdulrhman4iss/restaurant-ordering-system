import { seedCategories, seedItems, seedSettings, seedZones } from "./seed";
import { supabase, supabaseConfigured } from "./supabase";
import type { Category, DeliveryZone, MenuItem, Order, OrderStatus, Settings } from "./types";

/**
 * Data layer. When Supabase env vars are set, everything reads/writes
 * Supabase (Postgres + Storage + Realtime). Without them the site runs
 * in demo mode on localStorage with the seed menu, so it can be tried
 * instantly before provisioning. Same API either way.
 */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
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

export async function getSettings(): Promise<Settings> {
  if (!supabaseConfigured) return { ...seedSettings, ...local("settings", seedSettings) };
  const { data, error } = await supabase().from("settings").select("*").eq("id", 1).single();
  // Merge seed defaults: rows saved before the announcement column existed
  // (or before migration 0002 runs) still show the default announcement.
  // An explicitly cleared announcement ("") is respected and hides the bar.
  if (error) throw error;
  return data ? { ...seedSettings, ...(data as Settings), announcement: (data as Settings).announcement ?? seedSettings.announcement } : seedSettings;
}
export async function saveSettings(s: Settings) {
  if (!supabaseConfigured) return saveLocal("settings", s);
  await api("saveSettings", s);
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
export async function getItems(): Promise<MenuItem[]> {
  if (!supabaseConfigured) return local("items", seedItems);
  const { data, error } = await supabase().from("menu_items").select("*").order("name");
  if (error) throw error;
  return ((data ?? []) as MenuItem[]).map((i) => ({ ...i, price: money(i.price), rating: Number(i.rating ?? 0), addons: (i.addons ?? []).map((a) => ({ name: a.name, price: money(a.price) })) }));
}
export async function saveItem(item: MenuItem) {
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
export async function getZones(): Promise<DeliveryZone[]> {
  if (!supabaseConfigured) return local("zones", seedZones);
  const { data, error } = await supabase().from("delivery_zones").select("*").order("name");
  if (error) throw error;
  return ((data ?? []) as DeliveryZone[]).map((z) => ({ ...z, fee: money(z.fee), min_order: money(z.min_order) }));
}
export async function saveZone(z: DeliveryZone) {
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
    all.unshift(order); saveLocal("orders", all);
    return order;
  }
  const d = await api("createOrder", order);
  return d.data as Order;
}
const normOrder = (o: Order): Order => ({ ...o, subtotal: money(o.subtotal), delivery_fee: money(o.delivery_fee), total: money(o.total),
  lines: (Array.isArray(o.lines) ? o.lines : []).map((l) => ({ ...l, price: money(l.price), qty: Number(l.qty) || 1,
    addons: (Array.isArray(l.addons) ? l.addons : []).filter((a) => a && typeof a.name === "string")
      .map((a) => ({ name: a.name, price: money(a.price) })) })) });
export async function getOrders(): Promise<Order[]> {
  if (!supabaseConfigured) return local<Order[]>("orders", []).map(normOrder);
  const d = await api("listOrders");
  return ((d.data ?? []) as Order[]).map(normOrder);
}
export async function getOrder(id: string): Promise<Order | null> {
  if (!supabaseConfigured) { const o = local<Order[]>("orders", []).find((x) => x.id === id); return o ? normOrder(o) : null; }
  const { data, error } = await supabase().from("orders").select("*").eq("id", id).single();
  if (error) { if ((error as any).code === "PGRST116") return null; throw error; }
  return data ? normOrder(data as Order) : null;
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
  if (!supabaseConfigured) {
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024)
    throw new Error("الصورة يجب أن تكون ملف صورة بحجم أقل من 5MB");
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
  const ch = supabase().channel("orders-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, onChange)
    .subscribe();
  const t = setInterval(onChange, 15000);
  return () => { clearInterval(t); supabase().removeChannel(ch); };
}
export { uid };
