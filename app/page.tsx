"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Header from "./Header";
import { useCart } from "@/lib/cart";
import { getCategories, getItems, getSettings } from "@/lib/store";
import type { Addon, Category, MenuItem, Settings } from "@/lib/types";
import { clampDiscount, discountedPrice, fmtPct } from "@/lib/price";
import { DEFAULT_CURRENCY, sanitizeCurrency } from "@/lib/currency";

function Price({ item, currency }: { item: MenuItem; currency: string }) {
  const pct = clampDiscount(item.discount_percent);
  if (!pct) return <span className="price">{item.price} {currency}</span>;
  return (<span className="price-wrap"><span className="old-price">{item.price} {currency}</span>
    <span className="price">{discountedPrice(item.price, pct)} {currency}</span>
    <span className="discount-badge">خصم {fmtPct(pct)}%</span></span>);
}

const norm = (s: string) => s
  .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ک/g, "ك").replace(/ی/g, "ي")
  .replace(/\s+/g, " ").trim().toLowerCase();

export default function MenuPage() {
  const cart = useCart();
  const [cats, setCats] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<MenuItem | null>(null);
  const [qty, setQty] = useState(1);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [spice, setSpice] = useState("بدون");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = () => {
    setLoading(true); setLoadError(false);
    Promise.all([getCategories(), getItems(), getSettings()])
      .then(([c, i, s]) => { setCats(c); setItems(i); setSettings(s); })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => {
    if (!sel) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSel(null);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [sel]);

  const currency = sanitizeCurrency(settings?.currency ?? DEFAULT_CURRENCY);
  const shown = useMemo(() => items.filter((i) => {
    if (!i.available) return false;
    if (!q.trim()) return cat === "all" || i.category_id === cat;
    const hay = norm(i.name + " " + i.description + " " + (cats.find((c) => c.id === i.category_id)?.name ?? ""));
    return norm(q).split(" ").filter(Boolean).every((w) => hay.includes(w));
  }), [items, cats, cat, q]);

  const openItem = (i: MenuItem) => { setSel(i); setQty(1); setAddons([]); setSpice("بدون"); setNote(""); };
  const addToCart = () => {
    if (!sel) return;
    cart.add({ item_id: sel.id, name: sel.name, price: discountedPrice(sel.price, sel.discount_percent), original_price: sel.price, discount_percent: clampDiscount(sel.discount_percent), qty, addons, spice: sel.spice ? spice : undefined, note: note || undefined });
    setSel(null);
  };

  return (
    <>
      <Header />
      <main className="wrap">
        <section className="hero">
          <h1>{settings?.restaurant_name ?? "المطعم"}</h1>
          <p>{settings?.tagline ? settings.tagline + " — " : ""}اطلب توصيلًا أو استلامًا من الفرع، بدون تسجيل، والتحقق برقم الجوال أول مرة فقط.</p>
          {settings && !settings.is_open && <div className="err" style={{ maxWidth: 520, margin: "0 auto 14px" }}>المطعم مغلق حاليًا، نستقبل طلباتكم وقت الدوام.</div>}
          <div className="search">
            <input type="search" aria-label="ابحث عن طبق" placeholder="ابحث عن طبق…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="chips">
            <button aria-pressed={cat === "all" && !q} className={"chip" + (cat === "all" && !q ? " on" : "")} onClick={() => { setCat("all"); setQ(""); }}>الكل</button>
            {cats.map((c) => (
              <button key={c.id} aria-pressed={cat === c.id && !q} className={"chip" + (cat === c.id && !q ? " on" : "")} onClick={() => { setCat(c.id); setQ(""); }}>{c.name}</button>
            ))}
          </div>
        </section>

        {loading ? (
            <div className="grid" role="status" aria-label="جاري تحميل المنيو">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <div className="skel" key={n}><div className="ph" /><div className="ln" /><div className="ln" style={{ width: "55%" }} /></div>
              ))}
            </div>
          ) : loadError ? (
            <div className="empty" role="alert">تعذّر تحميل المنيو، تحقق من الاتصال.<br /><br />
              <button className="btn" onClick={load}>إعادة المحاولة</button></div>
          ) : shown.length === 0 ? <div className="empty">{q ? `لا توجد أطباق مطابقة لـ «${q}»` : "لا توجد أطباق في هذا القسم بعد"}</div>
          : (
            <div className="grid">
              {shown.map((i, idx) => (
                <article className="card" key={i.id} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}>
                  {i.image_url && <img className="ph" src={i.image_url} alt={i.name} loading="lazy" decoding="async" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />}
                  <div className="bd">
                    <div className="row between"><h3>{i.name}</h3><span className="badge">★ {Number(i.rating).toFixed(1)}</span></div>
                    <p className="desc">{i.description}</p>
                    <div className="row between">
                      <Price item={i} currency={currency} />
                      <button className="btn small" onClick={() => openItem(i)} disabled={settings ? !settings.is_open : false}>أضف للسلة</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
      </main>
      <footer>© issa — نظام طلبات المطاعم</footer>

      {cart.count > 0 && (
        <div className="cartbar">
          <Link href="/checkout" className="btn">إتمام الطلب · {cart.count} صنف · {cart.subtotal} {currency}</Link>
        </div>
      )}

      {sel && (
        <div className="modal-bg" onClick={() => setSel(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={sel.name} onClick={(e) => e.stopPropagation()}>
            <button className="close" autoFocus onClick={() => setSel(null)} aria-label="إغلاق">✕</button>
            {sel.image_url && <img src={sel.image_url} alt={sel.name} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} style={{ width: "100%", height: 200, objectFit: "cover", borderRadius: 16 }} />}
            <h2 style={{ marginBottom: 4 }}>{sel.name}</h2>
            <p style={{ color: "var(--muted)", marginTop: 0 }}>{sel.description}</p>
            <div><Price item={sel} currency={currency} /></div>
            {sel.addons.length > 0 && <>
              <label>إضافات</label>
              {sel.addons.map((a) => (
                <label className="check" key={a.name} style={{ margin: 0, fontWeight: 500 }}>
                  <input type="checkbox" checked={addons.some((x) => x.name === a.name)}
                    onChange={(e) => setAddons(e.target.checked ? [...addons, a] : addons.filter((x) => x.name !== a.name))} />
                  {a.name} <span style={{ color: "var(--muted)" }}>+{a.price} {currency}</span>
                </label>
              ))}
            </>}
            {sel.spice && <>
              <label>مستوى الحرارة</label>
              <div className="seg">
                {["بدون", "خفيف", "وسط", "حار"].map((s) => (
                  <button key={s} aria-pressed={spice === s} className={spice === s ? "on" : ""} onClick={() => setSpice(s)}>{s}</button>
                ))}
              </div>
            </>}
            <label htmlFor="item-note">ملاحظة (اختياري)</label>
            <input id="item-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="مثال: بدون بصل" />
            <div className="row between" style={{ marginTop: 18 }}>
              <span className="qty">
                <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="إنقاص الكمية">−</button>
                <b>{qty}</b>
                <button onClick={() => setQty(Math.min(99, qty + 1))} aria-label="زيادة الكمية">+</button>
              </span>
              <button className="btn" onClick={addToCart} disabled={settings ? !settings.is_open : false}>
                أضف · {Math.round((discountedPrice(sel.price, sel.discount_percent) + addons.reduce((s, a) => s + a.price, 0)) * qty * 100) / 100} {currency}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
