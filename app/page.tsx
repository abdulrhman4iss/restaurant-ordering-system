"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Header from "./Header";
import { useCart } from "@/lib/cart";
import { getCategories, getItems, getSettings } from "@/lib/store";
import type { Addon, Category, MenuItem, Settings } from "@/lib/types";

const norm = (s: string) => s.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();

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

  useEffect(() => {
    Promise.all([getCategories(), getItems(), getSettings()])
      .then(([c, i, s]) => { setCats(c); setItems(i); setSettings(s); })
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => items.filter((i) =>
    i.available &&
    (q ? norm(i.name + " " + i.description).includes(norm(q)) : cat === "all" || i.category_id === cat)
  ), [items, cat, q]);

  const openItem = (i: MenuItem) => { setSel(i); setQty(1); setAddons([]); setSpice("بدون"); setNote(""); };
  const addToCart = () => {
    if (!sel) return;
    cart.add({ item_id: sel.id, name: sel.name, price: sel.price, qty, addons, spice: sel.spice ? spice : undefined, note: note || undefined });
    setSel(null);
  };

  return (
    <>
      <Header />
      <main className="wrap">
        <section className="hero">
          <h1>{settings?.restaurant_name ?? "المطعم"}</h1>
          <p>{settings?.tagline} — اطلب توصيل أو استلام من الفرع، بدون تسجيل، والتحقق برقم الجوال أول مرة فقط.</p>
          {settings && !settings.is_open && <div className="err" style={{ maxWidth: 520, margin: "0 auto 14px" }}>المطعم مغلق حاليًا، نستقبل طلباتكم وقت الدوام.</div>}
          <div className="search">
            <input placeholder="ابحث عن طبق…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="chips">
            <button className={"chip" + (cat === "all" && !q ? " on" : "")} onClick={() => { setCat("all"); setQ(""); }}>الكل</button>
            {cats.map((c) => (
              <button key={c.id} className={"chip" + (cat === c.id && !q ? " on" : "")} onClick={() => { setCat(c.id); setQ(""); }}>{c.name}</button>
            ))}
          </div>
        </section>

        {loading ? <div className="empty">جاري تحميل المنيو…</div>
          : shown.length === 0 ? <div className="empty">لا توجد أطباق مطابقة</div>
          : (
            <div className="grid">
              {shown.map((i) => (
                <article className="card" key={i.id}>
                  {i.image_url && <img className="ph" src={i.image_url} alt={i.name} loading="lazy" />}
                  <div className="bd">
                    <div className="row between"><h3>{i.name}</h3><span className="badge">★ {i.rating}</span></div>
                    <p className="desc">{i.description}</p>
                    <div className="row between">
                      <span className="price">{i.price} ر.س</span>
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
          <Link href="/checkout" className="btn">إتمام الطلب · {cart.count} صنف · {cart.subtotal} ر.س</Link>
        </div>
      )}

      {sel && (
        <div className="modal-bg" onClick={() => setSel(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {sel.image_url && <img src={sel.image_url} alt={sel.name} style={{ width: "100%", height: 200, objectFit: "cover", borderRadius: 16 }} />}
            <h2 style={{ marginBottom: 4 }}>{sel.name}</h2>
            <p style={{ color: "var(--muted)", marginTop: 0 }}>{sel.description}</p>
            <div className="price">{sel.price} ر.س</div>
            {sel.addons.length > 0 && <>
              <label>إضافات</label>
              {sel.addons.map((a) => (
                <label className="check" key={a.name} style={{ margin: 0, fontWeight: 500 }}>
                  <input type="checkbox" checked={addons.some((x) => x.name === a.name)}
                    onChange={(e) => setAddons(e.target.checked ? [...addons, a] : addons.filter((x) => x.name !== a.name))} />
                  {a.name} <span style={{ color: "var(--muted)" }}>+{a.price} ر.س</span>
                </label>
              ))}
            </>}
            {sel.spice && <>
              <label>مستوى الحرارة</label>
              <div className="seg">
                {["بدون", "خفيف", "وسط", "حار"].map((s) => (
                  <button key={s} className={spice === s ? "on" : ""} onClick={() => setSpice(s)}>{s}</button>
                ))}
              </div>
            </>}
            <label>ملاحظة (اختياري)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: بدون بصل" />
            <div className="row between" style={{ marginTop: 18 }}>
              <span className="qty">
                <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
                <b>{qty}</b>
                <button onClick={() => setQty(qty + 1)}>+</button>
              </span>
              <button className="btn" onClick={addToCart}>
                أضف · {(sel.price + addons.reduce((s, a) => s + a.price, 0)) * qty} ر.س
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
