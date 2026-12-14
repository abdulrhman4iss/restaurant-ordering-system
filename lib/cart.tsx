"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { OrderLine } from "./types";

interface CartCtx {
  lines: OrderLine[]; add: (l: OrderLine) => void; remove: (i: number) => void;
  setQty: (i: number, q: number) => void; clear: () => void; subtotal: number; count: number;
}
const Ctx = createContext<CartCtx | null>(null);
export const lineTotal = (l: OrderLine) =>
  (l.price + l.addons.reduce((s, a) => s + a.price, 0)) * l.qty;

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<OrderLine[]>([]);
  useEffect(() => {
    try { setLines(JSON.parse(localStorage.getItem("ros_cart") ?? "[]")); } catch { /* ignore */ }
  }, []);
  const persist = (next: OrderLine[]) => { setLines(next); localStorage.setItem("ros_cart", JSON.stringify(next)); };
  const value: CartCtx = {
    lines,
    add: (l) => persist([...lines, l]),
    remove: (i) => persist(lines.filter((_, x) => x !== i)),
    setQty: (i, q) => persist(lines.map((l, x) => (x === i ? { ...l, qty: Math.max(1, q) } : l))),
    clear: () => persist([]),
    subtotal: lines.reduce((s, l) => s + lineTotal(l), 0),
    count: lines.reduce((s, l) => s + l.qty, 0),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
