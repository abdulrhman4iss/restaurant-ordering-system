import { NextResponse } from "next/server";

/** Owner dashboard login. Password comes from ADMIN_PASSWORD env var
 *  (set it in Vercel). On success an httpOnly cookie is set; the
 *  dashboard UI checks it via GET. Data writes themselves are guarded
 *  by Supabase RLS (authenticated owner policies in the SQL migration). */
export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({ password: "" }));
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return NextResponse.json({ ok: false, error: "ADMIN_PASSWORD not configured" }, { status: 500 });
  if (password !== expected) return NextResponse.json({ ok: false }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ros_admin", "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  return res;
}
export async function GET(req: Request) {
  const cookie = req.headers.get("cookie") ?? "";
  return NextResponse.json({ ok: cookie.includes("ros_admin=1") });
}
