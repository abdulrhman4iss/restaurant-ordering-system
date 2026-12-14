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
  const [logoBad, setLogoBad] = useState(false);
  useEffect(() => {
    getSettings().then((x) => { setS(x); setLogoBad(false); }).catch(() => {});
    setDark(document.documentElement.dataset.theme === "dark");
  }, [pathname]);
  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ros_theme", next);
    setDark(next === "dark");
  };
  const announcement = s?.announcement?.trim();
  return (
    <header className="top">
      {announcement && (pathname === "/" || pathname === "/checkout" || pathname === "/track") && (
        <div className="marquee" role="note" aria-label={announcement}>
          <div className="marquee-track" style={{ animationDuration: `${Math.min(70, Math.max(20, announcement.length / 4))}s` }}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <span key={n} dir="rtl" aria-hidden={n > 0 || undefined}>{announcement}</span>
            ))}
          </div>
        </div>
      )}
      <div className="top-in">
        <Link href="/" className="row" style={{ gap: 12 }}>
          <span className="logo">{s?.logo_url && !logoBad ? <img src={s.logo_url} alt="الشعار" onError={() => setLogoBad(true)} /> : ">_ issa"}</span>
          <span className="brand">
            <span className="brand-name">{s?.restaurant_name ?? "المطعم"}</span>
            <span className="brand-tag">{s?.tagline ?? ""}</span>
          </span>
        </Link>
        <div className="spacer" />
        <button className="btn ghost small" onClick={toggleTheme}
          aria-label={dark ? "الوضع النهاري" : "الوضع الليلي"}>{dark ? "☀️" : "🌙"}</button>
        <Link href="/track" className="btn ghost small">طلباتي</Link>
        <Link href="/checkout" className="btn small">السلة{count ? ` (${count})` : ""}</Link>
      </div>
    </header>
  );
}
