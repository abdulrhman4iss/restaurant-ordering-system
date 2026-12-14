import { handleCheck, handleLogin, logoutResponse } from "@/lib/auth";

/** Owner dashboard login (ADMIN_PASSWORD). Cashier password/cookie is
 *  rejected here — cashier has no admin access. */
export async function POST(req: Request) { return handleLogin(req, "owner"); }
export async function GET(req: Request) { return handleCheck(req, ["owner"]); }
export async function DELETE() { return logoutResponse(); }
