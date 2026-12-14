import { createHash, createHmac, timingSafeEqual } from "crypto";
import { clientIp, rateLimited } from "./ratelimit";
import { NextResponse } from "next/server";

/** Role-based dashboard auth (server only).
 *  owner   -> /admin (full) + /cashier, password ADMIN_PASSWORD
 *  cashier -> /cashier only, password CASHIER_PASSWORD
 *  Fallbacks are for demo/first run only — set strong env vars in Vercel. */
export type Role = "owner" | "cashier";
export const COOKIE = "ros_role";
const MAX_AGE = 60 * 60 * 12;

const ownerPassword = () => process.env.ADMIN_PASSWORD || "1234";
const cashierPassword = () => process.env.CASHIER_PASSWORD || "cashier2026";
const secret = () => process.env.AUTH_SECRET || ownerPassword() + "|" + cashierPassword();

function eq(a: string, b: string) {
  // Hash both sides: constant-time and no length leak.
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}
function sign(role: Role, exp: number) {
  return createHmac("sha256", secret()).update(`${role}.${exp}`).digest("base64url");
}
export function roleFromRequest(req: Request): Role | null {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [role, exp, sig] = decodeURIComponent(m[1]).split(".");
  if ((role !== "owner" && role !== "cashier") || !exp || !sig) return null;
  const expN = Number(exp);
  if (!Number.isFinite(expN) || expN < Date.now() || expN > Date.now() + MAX_AGE * 1000 + 60000) return null;
  return eq(sig, sign(role, expN)) ? role : null;
}
/** requested "owner": only owner password. "cashier": cashier OR owner password. */
export function checkPassword(requested: Role, password: string): Role | null {
  if (!password) return null;
  if (eq(password, ownerPassword())) return "owner";
  if (requested === "cashier" && eq(password, cashierPassword())) return "cashier";
  return null;
}
export function loginResponse(role: Role) {
  const exp = Date.now() + MAX_AGE * 1000;
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(COOKIE, `${role}.${exp}.${sign(role, exp)}`,
    { httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: process.env.NODE_ENV === "production" });
  return res;
}
export function logoutResponse() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0, secure: process.env.NODE_ENV === "production" });
  return res;
}
export async function handleLogin(req: Request, requested: Role) {
  if (rateLimited(`login:${requested}:${clientIp(req)}`, 10, 10 * 60 * 1000))
    return NextResponse.json({ ok: false, error: "محاولات كثيرة، انتظر قليلًا ثم حاول مرة أخرى" }, { status: 429 });
  const { password } = await req.json().catch(() => ({ password: "" }));
  const role = checkPassword(requested, String(password ?? "").slice(0, 200));
  if (!role) return NextResponse.json({ ok: false, error: "كلمة المرور غير صحيحة" }, { status: 401 });
  return loginResponse(role);
}
export function handleCheck(req: Request, allowed: Role[]) {
  const role = roleFromRequest(req);
  return NextResponse.json({ ok: !!role && allowed.includes(role), role });
}
