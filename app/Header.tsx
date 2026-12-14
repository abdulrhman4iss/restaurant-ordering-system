"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart";
import { getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export default function Header() {
  const { count } = useCart();
  const pathname = usePathname();
  const [s, setS] = useState<Settings | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    getSettings().then(setS).catch(() => {});
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);
  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ros_theme", next);
    setDark(next === "dark");
  };
  const announcement = s?.announcement?.trim();
  return (
    <header className="top">
      {announcement && pathname !== "/admin" && pathname !== "/cashier" && pathname !== "/dashboard" && (
        <div className="marquee" role="note" aria-label={announcement}>
          <div className="marquee-track">
            <span dir="rtl">{announcement}</span>
            <span dir="rtl" aria-hidden="true">{announcement}</span>
          </div>
        </div>
      )}
      <div className="top-in">
        <Link href="/" className="row" style={{ gap: 12 }}>
          <span className="logo">{s?.logo_url ? <img src={s.logo_url} alt="الشعار" /> : ">_ issa"}</span>
          <span className="brand">
            <span className="brand-name">{s?.restaurant_name ?? "المطعم"}</span>
            <span className="brand-tag">{s?.tagline ?? ""}</span>
          </span>
        </Link>
        <div className="spacer" />
        <button className="btn ghost small" onClick={toggleTheme}
          aria-label={dark ? "الوضع النهاري" : "الوضع الليلي"}>{dark ? "☀️" : "🌙"}</button>
        <Link href="/dashboard" className="btn ghost small" aria-label="لوحات التحكم">🔐<span className="hide-sm"> لوحات التحكم</span></Link>
        <Link href="/track" className="btn ghost small">طلباتي</Link>
        <Link href="/checkout" className="btn small">السلة{count ? ` (${count})` : ""}</Link>
      </div>
    </header>
  );
}
