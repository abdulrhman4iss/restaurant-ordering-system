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
    try { const v = JSON.parse(localStorage.getItem("ros_cart") ?? "[]");
      if (Array.isArray(v)) setLines(v.filter((l) => l && l.name && Number(l.price) >= 0 && Number(l.qty) > 0)
        .map((l) => ({ ...l, price: Number(l.price), qty: Math.min(99, Math.floor(l.qty)), addons: Array.isArray(l.addons) ? l.addons : [] })));
    } catch { /* ignore */ }
  }, []);
  const persist = (fn: (prev: OrderLine[]) => OrderLine[]) =>
    setLines((prev) => { const next = fn(prev); try { localStorage.setItem("ros_cart", JSON.stringify(next)); } catch {} return next; });
  const value: CartCtx = {
    lines,
    add: (l) => persist((prev) => [...prev, { ...l, qty: Math.min(99, Math.max(1, l.qty)) }]),
    remove: (i) => persist((prev) => prev.filter((_, x) => x !== i)),
    setQty: (i, q) => persist((prev) => prev.map((l, x) => (x === i ? { ...l, qty: Math.min(99, Math.max(1, q)) } : l))),
    clear: () => persist(() => []),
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
