"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "../Header";
import { getOrders, getSettings, subscribeOrders, updateOrderStatus } from "@/lib/store";
import { DEFAULT_CURRENCY, sanitizeCurrency } from "@/lib/currency";
import { STATUS_LABELS, type Order, type OrderStatus } from "@/lib/types";
import { clampDiscount, fmtPct } from "@/lib/price";

/** Cashier dashboard: live orders only — accept/prepare/ready/on-the-way/
 *  delivered/cancel + today stats. No menu/settings access. */
const ACTIONS: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: "preparing", label: "✅ قبول وبدء التحضير" },
  preparing: { to: "ready", label: "🍽️ جاهز" },
  ready: { to: "on_the_way", label: "🛵 خرج للتوصيل" },
  on_the_way: { to: "delivered", label: "✔️ تم التسليم" },
};

export default function CashierPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState("");
  const [sound, setSound] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const knownNew = useRef<Set<string> | null>(null);
  const soundRef = useRef(true);
  soundRef.current = sound;

  const beep = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      [880, 1174].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.16);
        o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.17);
      });
    } catch { /* audio not allowed yet */ }
  };

  const reload = useCallback(async () => {
    let o: Order[] = [];
    try { o = await getOrders(); setLoadError(false); getSettings().then((x) => setCurrency(sanitizeCurrency(x.currency))).catch(() => {}); } catch { setLoadError(true); setLoading(false); return; }
    const fresh = o.filter((x) => x.status === "new");
    if (knownNew.current && fresh.some((x) => !knownNew.current!.has(x.id))) {
      setAlert("🔔 طلب جديد وصل!");
      if (soundRef.current) beep();
      setTimeout(() => setAlert(""), 6000);
    }
    knownNew.current = new Set(fresh.map((x) => x.id));
    setOrders(o); setLoading(false);
  }, []);

  useEffect(() => {
    fetch("/api/cashier/login").then((r) => r.json())
      .then((d) => { if (d.ok) { setAuthed(true); setRole(d.role); } }).catch(() => {}).finally(() => setChecking(false));
  }, []);
  useEffect(() => { if (authed) { reload(); return subscribeOrders(reload); } }, [authed, reload]);

  const login = async () => {
    if (loginBusy) return;
    setLoginError(""); setLoginBusy(true);
    try {
      const r = await fetch("/api/cashier/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setLoginError(d.error || "كلمة المرور غير صحيحة");
      setRole(d.role); setAuthed(true);
    } catch { setLoginError("تعذر الاتصال، حاول مرة أخرى"); }
    finally { setLoginBusy(false); }
  };
  const logout = async () => {
    await fetch("/api/cashier/login", { method: "DELETE" }).catch(() => {});
    knownNew.current = null; setAuthed(false); setRole(null);
  };
  const act = async (o: Order, s: OrderStatus) => { if (busyId) return; setBusyId(o.id); try { await updateOrderStatus(o.id, s); await reload(); } catch (e) { window.alert("تعذر تحديث الطلب: " + (e instanceof Error ? e.message : "")); } finally { setBusyId(""); } };

  if (checking) return (<><Header /><main className="wrap"><div className="empty" role="status"><span className="spin" /> جاري التحقق…</div></main></>);
  if (!authed) return (
    <>
      <Header />
      <main className="wrap">
        <section className="panel" style={{ maxWidth: 440, margin: "48px auto" }}>
          <h2>🧾 لوحة الكاشير</h2>
          <p style={{ color: "var(--muted)" }}>أدخل كلمة مرور الكاشير لمتابعة الطلبات وقبولها.</p>
          <label htmlFor="cashier-password">كلمة المرور</label>
          <input id="cashier-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()} autoComplete="current-password" />
          {loginError && <div className="err" role="alert" style={{ marginTop: 12 }}>{loginError}</div>}
          <button className="btn" style={{ width: "100%", marginTop: 16 }} disabled={loginBusy || !password} onClick={login}>{loginBusy ? "جاري الدخول…" : "دخول"}</button>
          <p style={{ textAlign: "center", marginTop: 14 }}>
            <Link href="/admin" style={{ color: "var(--brand)" }}>لوحة صاحب المطعم ←</Link>
          </p>
        </section>
      </main>
    </>
  );

  const today = orders.filter((o) =>
    new Date(o.created_at).toDateString() === new Date().toDateString() && o.status !== "cancelled");
  const total = today.reduce((s, o) => s + Number(o.total), 0);
  const active = orders.filter((o) => !["delivered", "cancelled"].includes(o.status));
  const done = orders.filter((o) => ["delivered", "cancelled"].includes(o.status)).slice(0, 20);

  const card = (o: Order) => {
    const next = o.status === "ready" && o.type === "pickup"
      ? { to: "delivered" as OrderStatus, label: "✔️ تم التسليم" } : ACTIONS[o.status];
    return (
      <article className="card" key={o.id}><div className="bd">
        <div className="row between"><h3>{o.code}</h3><span className={"status " + o.status}>{STATUS_LABELS[o.status]}</span></div>
        <div style={{ color: "var(--muted)", fontSize: 14 }}>
          {o.type === "delivery" ? "🛵 توصيل" : "🏪 استلام"} · {o.customer_name} · <span dir="ltr">{o.customer_phone}</span>
          {o.address && <><br />{o.address}</>}
          <br />{new Date(o.created_at).toLocaleString("ar-SA")}
        </div>
        {o.lines.map((l, i) => (
          <div key={i} style={{ fontSize: 15 }}>
            • {l.name} × {l.qty}{clampDiscount(l.discount_percent) > 0 && <span className="discount-badge" style={{ marginInlineStart: 6 }}>خصم {fmtPct(l.discount_percent)}%</span>}
            {l.addons.length > 0 && <span style={{ color: "var(--muted)" }}> ({l.addons.map((a) => a.name).join("، ")})</span>}
            {l.spice && <span style={{ color: "var(--muted)" }}> · {l.spice}</span>}
            {l.note && <span style={{ color: "var(--brand)" }}> · {l.note}</span>}
          </div>
        ))}
        <div className="row between" style={{ marginTop: 8 }}>
          <b>{o.total} {currency} كاش</b>
          <span className="row">
            {next && <button className="btn small" disabled={busyId === o.id} onClick={() => act(o, next.to)}>{next.label}</button>}
            {!["delivered", "cancelled"].includes(o.status) &&
              <button className="btn danger small" disabled={busyId === o.id}
                onClick={() => confirm(`إلغاء الطلب ${o.code}؟`) && act(o, "cancelled")}>إلغاء</button>}
          </span>
        </div>
      </div></article>
    );
  };

  return (
    <>
      <Header />
      <main className="wrap">
        <div className="row between" style={{ marginTop: 24 }}>
          <h1 style={{ margin: 0 }}>🧾 الكاشير</h1>
          <span className="row">
            <button className="btn ghost small" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? "🔔 الصوت يعمل" : "🔕 الصوت صامت"}</button>
            {role === "owner" && <Link href="/admin" className="btn ghost small">لوحة المدير</Link>}
            <button className="btn ghost small" onClick={logout}>خروج</button>
          </span>
        </div>
        {alert && <div className="okbox" role="alert" style={{ marginTop: 16, fontSize: 18, textAlign: "center" }}>{alert}</div>}
        <div className="stat-grid">
          <div className="stat"><b>{orders.filter((o) => o.status === "new").length}</b>طلبات جديدة</div>
          <div className="stat"><b>{active.length}</b>قيد التنفيذ</div>
          <div className="stat"><b>{today.length}</b>طلبات اليوم</div>
          <div className="stat"><b>{total} {currency}</b>مبيعات اليوم</div>
        </div>
        {loading ? <div className="empty" role="status"><span className="spin" /> جاري تحميل الطلبات…</div> : loadError && orders.length === 0 ? <div className="empty" role="alert">تعذّر تحميل الطلبات، تحقق من الاتصال.<br /><br /><button className="btn" onClick={reload}>إعادة المحاولة</button></div> : <>
          <h2>الطلبات الحالية</h2>
          {active.length === 0
            ? <div className="empty">لا طلبات حالية — الطلب الجديد بيظهر هنا فورًا مع تنبيه 🔔</div>
            : <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))" }}>{active.map(card)}</div>}
          {done.length > 0 && <>
            <h2 style={{ marginTop: 28 }}>المنتهية</h2>
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))" }}>{done.map(card)}</div>
          </>}
        </>}
      </main>
      <footer>© issa</footer>
    </>
  );
}
