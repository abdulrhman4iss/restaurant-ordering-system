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
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("966")) return "+" + d;
  if (d.startsWith("0")) return "+966" + d.slice(1);
  return "+" + d;
}

let demoCode = "";
export async function sendOtp(phone: string): Promise<{ demoCode?: string }> {
  if (demoOtp || !supabaseConfigured) {
    demoCode = String(1000 + Math.floor(Math.random() * 9000));
    return { demoCode };
  }
  const { error } = await supabase().auth.signInWithOtp({ phone: toE164(phone) });
  if (error) throw error;
  return {};
}
export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  if (demoOtp || !supabaseConfigured) {
    if (code === demoCode && code.length === 4) { markVerified(phone); return true; }
    return false;
  }
  const { error } = await supabase().auth.verifyOtp({ phone: toE164(phone), token: code, type: "sms" });
  if (error) return false;
  markVerified(phone);
  return true;
}
