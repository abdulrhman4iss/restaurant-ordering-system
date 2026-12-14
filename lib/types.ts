export interface Category { id: string; name: string; sort: number }
export interface Addon { name: string; price: number }
export interface MenuItem {
  id: string; category_id: string; name: string; description: string;
  price: number; discount_percent: number; image_url: string; addons: Addon[]; spice: boolean;
  available: boolean; rating: number;
}
export interface DeliveryZone { id: string; name: string; fee: number; min_order: number; eta_minutes: number }
export const DEFAULT_ANNOUNCEMENT =
  "🔥 عرض اليوم: توصيل مجاني للطلبات فوق ١٠٠ ريال • برجر + بطاطس + مشروب بسعر خاص • اطلب الآن";
export interface Settings {
  restaurant_name: string; tagline: string; logo_url: string;
  phone: string; address: string; is_open: boolean;
  announcement: string;
  currency: string;
}
export type OrderType = "delivery" | "pickup";
export type OrderStatus = "new" | "preparing" | "ready" | "on_the_way" | "delivered" | "cancelled";
export interface OrderLine { item_id: string; name: string; price: number; qty: number; addons: Addon[]; spice?: string; note?: string;
  original_price?: number; discount_percent?: number }
export interface Order {
  id: string; code: string; type: OrderType; status: OrderStatus;
  customer_name: string; customer_phone: string; address: string;
  zone_id: string | null;
  lines: OrderLine[]; subtotal: number; delivery_fee: number; total: number;
  payment: string; created_at: string;
}
export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: "جديد", preparing: "قيد التحضير", ready: "جاهز",
  on_the_way: "في الطريق", delivered: "تم التسليم", cancelled: "ملغي",
};
export const STATUS_FLOW: OrderStatus[] = ["new", "preparing", "ready", "on_the_way", "delivered"];
