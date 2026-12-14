"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "../Header";
import { getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export default function DashboardPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [logoBad, setLogoBad] = useState(false);
  useEffect(() => { getSettings().then(setS).catch(() => {}); }, []);

  return (
    <>
      <Header />
      <main className="wrap dash-wrap">
        <section className="hero dash-hero">
          <div className="dash-logo">
            {s?.logo_url && !logoBad ? <img src={s.logo_url} alt="شعار المطعم" onError={() => setLogoBad(true)} /> : <span dir="ltr">&gt;_ issa</span>}
          </div>
          <h1>{s?.restaurant_name ?? "المطعم"}</h1>
          <p>اختر لوحة التحكم، وبعدها أدخل كلمة المرور الخاصة بها.</p>
        </section>

        <nav className="dash-grid" aria-label="لوحات التحكم">
          <Link href="/admin" className="dash-card">
            <span className="dash-icon" aria-hidden="true">👑</span>
            <span className="dash-title">لوحة تحكم المدير</span>
            <span className="dash-desc">الطلبات والمطبخ والمنيو والصور والإعدادات والشعار والإعلانات — تحكم كامل بصاحب المطعم.</span>
            <span className="btn dash-btn">دخول المدير 🔐</span>
          </Link>

          <Link href="/cashier" className="dash-card">
            <span className="dash-icon" aria-hidden="true">🧾</span>
            <span className="dash-title">لوحة تحكم الكاشير</span>
            <span className="dash-desc">مشاهدة الطلبات الجديدة وقبولها وتغيير حالتها حتى التسليم، مع تنبيه عند وصول طلب.</span>
            <span className="btn dash-btn">دخول الكاشير 🔐</span>
          </Link>
        </nav>

        <div className="dash-customer">
          <Link href="/" className="btn ghost">🍽️ موقع طلبات العميل</Link>
        </div>
      </main>
      <footer>© issa — نظام طلبات المطاعم</footer>
    </>
  );
}
