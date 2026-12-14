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

export async function getSettings(): Promise<Settings> {
  if (!supabaseConfigured) return { ...seedSettings, ...local("settings", seedSettings) };
  const { data } = await supabase().from("settings").select("*").eq("id", 1).single();
  // Merge seed defaults: rows saved before the announcement column existed
  // (or before migration 0002 runs) still show the default announcement.
  // An explicitly cleared announcement ("") is respected and hides the bar.
  return data ? { ...seedSettings, ...(data as Settings), announcement: (data as Settings).announcement ?? seedSettings.announcement } : seedSettings;
}
export async function saveSettings(s: Settings) {
  if (!supabaseConfigured) return saveLocal("settings", s);
  const { error } = await supabase().from("settings").upsert({ id: 1, ...s });
  if (error) throw error;
}
export async function getCategories(): Promise<Category[]> {
  if (!supabaseConfigured) return local("categories", seedCategories).sort((a, b) => a.sort - b.sort);
  const { data } = await supabase().from("categories").select("*").order("sort");
  return (data as Category[]) ?? [];
}
export async function saveCategory(c: Category) {
  if (!supabaseConfigured) {
    const all = local<Category[]>("categories", seedCategories);
    const i = all.findIndex((x) => x.id === c.id);
    if (i >= 0) all[i] = c; else all.push(c);
    return saveLocal("categories", all);
  }
  const { error } = await supabase().from("categories").upsert(c);
  if (error) throw error;
}
export async function deleteCategory(id: string) {
  if (!supabaseConfigured) {
    saveLocal("categories", local<Category[]>("categories", seedCategories).filter((c) => c.id !== id));
    saveLocal("items", local<MenuItem[]>("items", seedItems).filter((i) => i.category_id !== id));
    return;
  }
  const { error } = await supabase().from("categories").delete().eq("id", id);
  if (error) throw error;
}
export async function getItems(): Promise<MenuItem[]> {
  if (!supabaseConfigured) return local("items", seedItems);
  const { data } = await supabase().from("menu_items").select("*").order("name");
  return ((data ?? []) as MenuItem[]).map((i) => ({ ...i, price: Number(i.price), rating: Number(i.rating ?? 0) }));
}
export async function saveItem(item: MenuItem) {
  if (!supabaseConfigured) {
    const all = local<MenuItem[]>("items", seedItems);
    const i = all.findIndex((x) => x.id === item.id);
    if (i >= 0) all[i] = item; else all.push(item);
    return saveLocal("items", all);
  }
  const { error } = await supabase().from("menu_items").upsert(item);
  if (error) throw error;
}
export async function deleteItem(id: string) {
  if (!supabaseConfigured) return saveLocal("items", local<MenuItem[]>("items", seedItems).filter((i) => i.id !== id));
  const { error } = await supabase().from("menu_items").delete().eq("id", id);
  if (error) throw error;
}
export async function getZones(): Promise<DeliveryZone[]> {
  if (!supabaseConfigured) return local("zones", seedZones);
  const { data } = await supabase().from("delivery_zones").select("*").order("name");
  return ((data ?? []) as DeliveryZone[]).map((z) => ({ ...z, fee: Number(z.fee), min_order: Number(z.min_order) }));
}
export async function saveZone(z: DeliveryZone) {
  if (!supabaseConfigured) {
    const all = local<DeliveryZone[]>("zones", seedZones);
    const i = all.findIndex((x) => x.id === z.id);
    if (i >= 0) all[i] = z; else all.push(z);
    return saveLocal("zones", all);
  }
  const { error } = await supabase().from("delivery_zones").upsert(z);
  if (error) throw error;
}
export async function deleteZone(id: string) {
  if (!supabaseConfigured) return saveLocal("zones", local<DeliveryZone[]>("zones", seedZones).filter((z) => z.id !== id));
  const { error } = await supabase().from("delivery_zones").delete().eq("id", id);
  if (error) throw error;
}

export async function createOrder(o: Omit<Order, "id" | "code" | "created_at" | "status">): Promise<Order> {
  const order: Order = {
    ...o, id: uid(), status: "new", created_at: new Date().toISOString(),
    code: "طلب-" + (1000 + Math.floor(Math.random() * 9000)),
  };
  if (!supabaseConfigured) {
    const all = local<Order[]>("orders", []);
    all.unshift(order); saveLocal("orders", all);
    return order;
  }
  const { data, error } = await supabase().from("orders").insert(order).select().single();
  if (error) throw error;
  return data as Order;
}
export async function getOrders(): Promise<Order[]> {
  if (!supabaseConfigured) return local<Order[]>("orders", []);
  const { data } = await supabase().from("orders").select("*").order("created_at", { ascending: false }).limit(200);
  return (data as Order[]) ?? [];
}
export async function getOrder(id: string): Promise<Order | null> {
  if (!supabaseConfigured) return local<Order[]>("orders", []).find((o) => o.id === id) ?? null;
  const { data } = await supabase().from("orders").select("*").eq("id", id).single();
  return (data as Order) ?? null;
}
export async function updateOrderStatus(id: string, status: OrderStatus) {
  if (!supabaseConfigured) {
    const all = local<Order[]>("orders", []);
    const o = all.find((x) => x.id === id);
    if (o) { o.status = status; saveLocal("orders", all); }
    return;
  }
  const { error } = await supabase().from("orders").update({ status }).eq("id", id);
  if (error) throw error;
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
  const path = `${Date.now()}-${file.name.replace(/[^\w.]+/g, "_")}`;
  const { error } = await supabase().storage.from("menu-images").upload(path, file, { upsert: true });
  if (error) throw error;
  return supabase().storage.from("menu-images").getPublicUrl(path).data.publicUrl;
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
