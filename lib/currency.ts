export const DEFAULT_CURRENCY = "ر.س";

export interface CurrencyPreset { code: string; symbol: string; label: string }

export const CURRENCY_PRESETS: CurrencyPreset[] = [
  { code: "SAR", symbol: "ر.س", label: "ريال سعودي" },
  { code: "YER", symbol: "ر.ي", label: "ريال يمني" },
  { code: "AED", symbol: "د.إ", label: "درهم إماراتي" },
  { code: "KWD", symbol: "د.ك", label: "دينار كويتي" },
  { code: "EGP", symbol: "ج.م", label: "جنيه مصري" },
  { code: "USD", symbol: "$", label: "دولار أمريكي" },
  { code: "EUR", symbol: "€", label: "يورو" },
];

/** A currency is a short display symbol/text chosen by the manager
 *  (preset or custom). Reject markup/control characters and cap length. */
export function isValidCurrency(v: unknown): boolean {
  if (typeof v !== "string") return false;
  const s = v.trim().replace(/\s+/g, " ");
  return s.length >= 1 && s.length <= 12 && !/[<>&"'\\/\u0000-\u001F\u007F]/.test(s);
}

export function sanitizeCurrency(v: unknown): string {
  return isValidCurrency(v) ? String(v).trim().replace(/\s+/g, " ") : DEFAULT_CURRENCY;
}
