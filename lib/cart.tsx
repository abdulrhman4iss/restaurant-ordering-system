"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { OrderLine } from "./types";
import { clampDiscount } from "./price";

interface CartCtx {
  lines: OrderLine[]; add: (l: OrderLine) => void; remove: (i: number) => void;
  setQty: (i: number, q: number) => void; clear: () => void; subtotal: number; count: number;
}
const Ctx = createContext<CartCtx | null>(null);
const money = (v: number) => Math.round(v * 100) / 100;
export const lineTotal = (l: OrderLine) =>
  money((l.price + (l.addons ?? []).reduce((s, a) => s + (Number(a?.price) || 0), 0)) * l.qty);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<OrderLine[]>([]);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem("ros_cart") ?? "[]");
      if (Array.isArray(v)) setLines(v
        .filter((l) => l && typeof l.name === "string" && l.name.trim() && Number.isFinite(Number(l.price)) && Number(l.price) >= 0 && Number(l.qty) > 0)
        .slice(0, 50)
        .map((l) => ({ item_id: String(l.item_id ?? ""), name: String(l.name).slice(0, 120),
          price: money(Number(l.price)), qty: Math.min(99, Math.floor(Number(l.qty))),
          addons: (Array.isArray(l.addons) ? l.addons : [])
            .filter((a: any) => a && typeof a.name === "string" && Number.isFinite(Number(a.price)) && Number(a.price) >= 0)
            .slice(0, 20).map((a: any) => ({ name: String(a.name).slice(0, 80), price: money(Number(a.price)) })),
          original_price: Number.isFinite(Number(l.original_price)) && Number(l.original_price) >= 0 ? money(Number(l.original_price)) : undefined,
          discount_percent: clampDiscount(l.discount_percent),
          spice: typeof l.spice === "string" ? l.spice.slice(0, 30) : undefined,
          note: typeof l.note === "string" ? l.note.slice(0, 200) : undefined })));
    } catch { /* ignore */ }
  }, []);
  const persist = (fn: (prev: OrderLine[]) => OrderLine[]) =>
    setLines((prev) => { const next = fn(prev); try { localStorage.setItem("ros_cart", JSON.stringify(next)); } catch {} return next; });
  const value: CartCtx = {
    lines,
    add: (l) => persist((prev) => prev.length >= 50 ? prev : [...prev, { ...l, qty: Math.min(99, Math.max(1, Math.floor(l.qty) || 1)) }]),
    remove: (i) => persist((prev) => prev.filter((_, x) => x !== i)),
    setQty: (i, q) => persist((prev) => q <= 0 ? prev.filter((_, x) => x !== i) : prev.map((l, x) => (x === i ? { ...l, qty: Math.min(99, Math.floor(q)) } : l))),
    clear: () => persist(() => []),
    subtotal: money(lines.reduce((s, l) => s + lineTotal(l), 0)),
    count: lines.reduce((s, l) => s + l.qty, 0),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
