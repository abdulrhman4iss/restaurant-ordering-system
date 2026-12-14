"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart";
import { getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export default function Header() {
  const { count } = useCart();
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { getSettings().then(setS).catch(() => {});
    const saved = localStorage.getItem("ros_theme");
    if (saved) document.documentElement.dataset.theme = saved;
    else if (window.matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.dataset.theme = "dark";
  }, []);
  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ros_theme", next);
  };
  return (
    <header className="top">
      <div className="top-in">
        <Link href="/" className="row" style={{ gap: 12 }}>
          <span className="logo">{s?.logo_url ? <img src={s.logo_url} alt="الشعار" /> : ">_ issa"}</span>
          <span>
            <span className="brand-name">{s?.restaurant_name ?? "المطعم"}</span>
            <br /><span className="brand-tag">{s?.tagline ?? ""}</span>
          </span>
        </Link>
        <div className="spacer" />
        <button className="btn ghost small" onClick={toggleTheme} aria-label="الوضع الليلي">🌙</button>
        <Link href="/track" className="btn ghost small">طلباتي</Link>
        <Link href="/checkout" className="btn small">السلة{count ? ` (${count})` : ""}</Link>
      </div>
    </header>
  );
}
