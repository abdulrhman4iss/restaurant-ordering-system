import { handleCheck, handleLogin, logoutResponse } from "@/lib/auth";

/** Cashier dashboard login (CASHIER_PASSWORD; owner password also works).
 *  GET ok only for cashier/owner cookie. */
export async function POST(req: Request) { return handleLogin(req, "cashier"); }
export async function GET(req: Request) { return handleCheck(req, ["cashier", "owner"]); }
export async function DELETE() { return logoutResponse(); }
