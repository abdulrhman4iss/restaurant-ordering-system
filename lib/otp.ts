import { normalizePhone, toLatinDigits } from "./phone";
import { demoOtp, supabase, supabaseConfigured } from "./supabase";

/**
 * Phone verification, first time only.
 * Production: Supabase Auth phone OTP — configure an SMS provider
 * (Twilio / MessageBird / Vonage) in Supabase Dashboard ->
 * Authentication -> Providers -> Phone, set NEXT_PUBLIC_DEMO_OTP=false,
 * and codes arrive by real SMS. The verified phone is remembered on
 * the device, so later orders skip verification.
 * Demo mode (no SMS provider yet): a code is generated and returned so
 * the UI can show it on screen for testing. Never enable in production.
 */
const KEY = "ros_verified_phone";
export function verifiedPhone(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function markVerified(phone: string) { localStorage.setItem(KEY, phone); }

function toE164(phone: string): string {
  // Any country: international numbers already carry their country code.
  // A purely local number has no country code to add, so it is passed
  // as-is (demo mode works; a real SMS provider needs the +country form).
  return normalizePhone(phone);
}

let demoCode = ""; let demoPhone = ""; let demoExp = 0; let demoTries = 0;
export async function sendOtp(phone: string): Promise<{ demoCode?: string }> {
  if (demoOtp || !supabaseConfigured) {
    const buf = new Uint32Array(1); crypto.getRandomValues(buf);
    demoCode = String(1000 + (buf[0] % 9000)); demoPhone = normalizePhone(phone); demoExp = Date.now() + 5 * 60 * 1000; demoTries = 0;
    return { demoCode };
  }
  const { error } = await supabase().auth.signInWithOtp({ phone: toE164(phone) });
  if (error) throw error;
  return {};
}
export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  if (demoOtp || !supabaseConfigured) {
    const c = toLatinDigits(code).replace(/\D/g, "");
    if (!demoCode || Date.now() >= demoExp) { demoCode = ""; return false; }
    if (normalizePhone(phone) !== demoPhone) return false;
    if (c === demoCode && c.length === 4) { demoCode = ""; demoTries = 0; markVerified(normalizePhone(phone)); return true; }
    if (++demoTries >= 5) demoCode = ""; // brute-force guard: must resend
    return false;
  }
  const { error } = await supabase().auth.verifyOtp({ phone: toE164(phone), token: code, type: "sms" });
  if (error) return false;
  markVerified(normalizePhone(phone));
  return true;
}
