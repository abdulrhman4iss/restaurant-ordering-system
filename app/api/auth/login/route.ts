import { handleCheck, handleLogin, logoutResponse, type Role } from "@/lib/auth";

/** Unified role login: POST { role: "owner"|"cashier", password }.
 *  GET -> { ok, role } for current cookie. DELETE -> logout. */
export async function POST(req: Request) {
  const body = await req.clone().json().catch(() => ({}));
  const requested: Role = body.role === "cashier" ? "cashier" : "owner";
  return handleLogin(req, requested);
}
export async function GET(req: Request) { return handleCheck(req, ["owner", "cashier"]); }
export async function DELETE() { return logoutResponse(); }
