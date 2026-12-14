/**
 * Phone numbers from any country.
 * Accepted: international format (+<country code><number>, or 00…)
 * and local numbers of 7–15 digits. Arabic-Indic (٠-٩) and Eastern
 * Arabic (۰-۹) digits are converted to Latin digits.
 */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/** Canonical form: "+<digits>" for international, "<digits>" for local. */
export function normalizePhone(value: string): string {
  const cleaned = toLatinDigits(value).replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+")) return "+" + cleaned.slice(1).replace(/\D/g, "");
  if (cleaned.startsWith("00")) return "+" + cleaned.slice(2).replace(/\D/g, "");
  return cleaned.replace(/\D/g, "");
}

export function isValidPhone(value: string): boolean {
  const phone = normalizePhone(value);
  if (phone.startsWith("+")) return /^\+[1-9]\d{6,14}$/.test(phone); // 7–15 digits total
  return /^\d{7,15}$/.test(phone) && !/^0+$/.test(phone); // local, any country
}

/** Keep only characters that can appear in a phone number while typing. */
export function sanitizePhoneInput(value: string): string {
  const latin = toLatinDigits(value).replace(/[^\d+\s\-()]/g, "");
  // "+" is only meaningful at the start (international format).
  return latin.replace(/(?!^)\+/g, "");
}
