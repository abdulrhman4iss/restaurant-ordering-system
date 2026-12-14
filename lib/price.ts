/** Per-item percentage discount helpers (shared client + server logic). */
export const clampDiscount = (v: unknown): number => {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
};
export const money2 = (v: number) => Math.round(v * 100) / 100;
/** Discounted unit price; addons are NOT discounted. */
export const discountedPrice = (price: number, discountPercent: unknown): number =>
  money2(Math.max(0, Number(price) || 0) * (1 - clampDiscount(discountPercent) / 100));
export const fmtPct = (v: unknown): string => {
  const n = clampDiscount(v);
  return Number.isInteger(n) ? String(n) : String(n).replace(/\.?0+$/, "");
};
