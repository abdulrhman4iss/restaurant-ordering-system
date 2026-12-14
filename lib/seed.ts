import { DEFAULT_ANNOUNCEMENT, type Category, type DeliveryZone, type MenuItem, type Settings } from "./types";

export const seedSettings: Settings = {
  restaurant_name: "مطعم الذواقة", tagline: "طعم يستحق التجربة", logo_url: "",
  phone: "0500000000", address: "شارع الملك فهد، الرياض", is_open: true,
  announcement: DEFAULT_ANNOUNCEMENT, currency: "ر.س",
};
export const seedCategories: Category[] = [
  { id: "c1", name: "برجر", sort: 1 }, { id: "c2", name: "بيتزا", sort: 2 },
  { id: "c3", name: "مشويات", sort: 3 }, { id: "c4", name: "سلطات", sort: 4 },
  { id: "c5", name: "حلويات ومشروبات", sort: 5 },
];
const img = (id: string) => `https://images.unsplash.com/${id}?w=800&q=80&auto=format&fit=crop`;
export const seedItems: MenuItem[] = [
  { id: "i1", category_id: "c1", name: "برجر كلاسيك", description: "لحم بقري مشوي، جبن شيدر، خس وطماطم وصوص خاص", price: 28, discount_percent: 0, image_url: img("photo-1568901346375-23c9450c58cd"), addons: [{ name: "جبن إضافي", price: 4 }, { name: "بطاطس", price: 8 }, { name: "لحم إضافي", price: 12 }], spice: true, available: true, rating: 4.8 },
  { id: "i2", category_id: "c1", name: "برجر دجاج مقرمش", description: "صدر دجاج مقرمش مع صوص الثوم والمخلل", price: 24, discount_percent: 0, image_url: img("photo-1606755962773-d324e0a13086"), addons: [{ name: "بطاطس", price: 8 }, { name: "صوص حار", price: 2 }], spice: true, available: true, rating: 4.6 },
  { id: "i3", category_id: "c2", name: "بيتزا مارجريتا", description: "عجينة طازجة، صوص طماطم، موزاريلا وريحان", price: 35, discount_percent: 0, image_url: img("photo-1574071318508-1cdbab80d002"), addons: [{ name: "جبن إضافي", price: 7 }, { name: "خضار", price: 5 }], spice: false, available: true, rating: 4.7 },
  { id: "i4", category_id: "c2", name: "بيتزا بيبروني", description: "بيبروني بقري وموزاريلا وصوص خاص", price: 42, discount_percent: 0, image_url: img("photo-1628840042765-356cda07504e"), addons: [{ name: "جبن إضافي", price: 7 }], spice: true, available: true, rating: 4.9 },
  { id: "i5", category_id: "c3", name: "مشكل مشويات", description: "كباب وشيش طاووق وريش مع أرز وسلطة", price: 65, discount_percent: 0, image_url: img("photo-1555939594-58d7cb561ad1"), addons: [{ name: "أرز إضافي", price: 10 }, { name: "حمص", price: 9 }], spice: true, available: true, rating: 4.9 },
  { id: "i6", category_id: "c3", name: "شيش طاووق", description: "مكعبات دجاج متبلة مشوية على الفحم", price: 38, discount_percent: 0, image_url: img("photo-1599487488170-d11ec9c172f0"), addons: [{ name: "بطاطس", price: 8 }], spice: true, available: true, rating: 4.5 },
  { id: "i7", category_id: "c4", name: "سلطة سيزر", description: "خس روماني، دجاج مشوي، بارميزان وصوص سيزر", price: 22, discount_percent: 0, image_url: img("photo-1546793665-c74683f339c1"), addons: [{ name: "دجاج إضافي", price: 8 }], spice: false, available: true, rating: 4.4 },
  { id: "i8", category_id: "c4", name: "فتوش", description: "خضار طازجة وخبز محمص ودبس رمان", price: 18, discount_percent: 0, image_url: img("photo-1512621776951-a57141f2eefd"), addons: [], spice: false, available: true, rating: 4.3 },
  { id: "i9", category_id: "c5", name: "كنافة نابلسية", description: "كنافة بالجبن والقطر مع فستق حلبي", price: 20, discount_percent: 0, image_url: img("photo-1551024506-0bccd828d307"), addons: [{ name: "قشطة", price: 5 }], spice: false, available: true, rating: 4.8 },
  { id: "i10", category_id: "c5", name: "عصير برتقال طازج", description: "برتقال يعصر عند الطلب بدون سكر مضاف", price: 14, discount_percent: 0, image_url: img("photo-1600271886742-f049cd451bba"), addons: [], spice: false, available: true, rating: 4.6 },
];
export const seedZones: DeliveryZone[] = [
  { id: "z1", name: "حي الياسمين", fee: 10, min_order: 30, eta_minutes: 30 },
  { id: "z2", name: "حي النرجس", fee: 12, min_order: 30, eta_minutes: 35 },
  { id: "z3", name: "حي الملقا", fee: 15, min_order: 40, eta_minutes: 45 },
];
