import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anon && !url.includes("YOUR_PROJECT"));
export const demoOtp = process.env.NEXT_PUBLIC_DEMO_OTP !== "false" || !supabaseConfigured;

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!client) client = createClient(url!, anon!);
  return client;
}
