"use client";
import { useCallback, useEffect, useState } from "react";
import Header from "../Header";
import { isValidPhone, sanitizePhoneInput, toLatinDigits } from "@/lib/phone";
import {
  deleteCategory, deleteItem, deleteZone, getCategories, getItems, getOrders,
  getSettings, getZones, saveCategory, saveItem, saveSettings, saveZone,
  subscribeOrders, uid, updateOrderStatus, uploadImage,
} from "@/lib/store";
import {
  STATUS_FLOW, STATUS_LABELS, type Category, type DeliveryZone, type MenuItem,
  type Order, type OrderStatus, type Settings,
} from "@/lib/types";
import { clampDiscount, discountedPrice, fmtPct } from "@/lib/price";
import { CURRENCY_PRESETS, DEFAULT_CURRENCY, isValidCurrency, sanitizeCurrency } from "@/lib/currency";

type Tab = "orders" | "kitchen" | "menu" | "zones" | "settings";
const nextStatus = (o: Order): OrderStatus | null => {
  const flow = o.type === "pickup" ? STATUS_FLOW.filter((s) => s !== "on_the_way") : STATUS_FLOW;
  const i = flow.indexOf(o.status);
  return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null;
};

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loginBusy, setLoginBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const [o, c, i, z, s] = await Promise.all([getOrders(), getCategories(), getItems(), getZones(), getSettings()]);
      setOrders(o); setCats(c); setItems(i); setZones(z); setSettings(s);
    } catch (e) { setMsg("تعذر تحميل البيانات: " + (e instanceof Error ? e.message : "")); }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetch("/api/admin/login").then((r) => r.json()).then((d) => d.ok && setAuthed(true)).catch(() => {}).finally(() => setChecking(false));
  }, []);
  useEffect(() => { if (authed) { reload(); return subscribeOrders(reload); } }, [authed, reload]);

  const login = async () => {
    if (loginBusy) return;
    setLoginError(""); setLoginBusy(true);
    try {
      const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setLoginError(d.error || "كلمة المرور غير صحيحة");
      setAuthed(true);
    } catch { setLoginError("تعذر الاتصال، حاول مرة أخرى"); }
    finally { setLoginBusy(false); }
  };
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  if (checking) return (<><Header /><main className="wrap"><div className="empty" role="status"><span className="spin" /> جاري التحقق…</div></main></>);
  if (!authed) return (
    <>
      <Header />
      <main className="wrap">
        <section className="panel" style={{ maxWidth: 440, margin: "48px auto" }}>
          <h2>لوحة صاحب المطعم</h2>
          <p style={{ color: "var(--muted)" }}>أدخل كلمة المرور للمتابعة.</p>
          <label htmlFor="admin-password">كلمة المرور</label>
          <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()} />
          {loginError && <div className="err" role="alert" style={{ marginTop: 12 }}>{loginError}</div>}
          <button className="btn" style={{ width: "100%", marginTop: 16 }} disabled={loginBusy || !password} onClick={login}>{loginBusy ? "جاري الدخول…" : "دخول"}</button>
          <p style={{ textAlign: "center", marginTop: 14 }}><a href="/cashier" style={{ color: "var(--brand)" }}>لوحة الكاشير ←</a></p>
        </section>
      </main>
    </>
  );

  const today = orders.filter((o) => new Date(o.created_at).toDateString() === new Date().toDateString() && o.status !== "cancelled");
  const revenue = today.reduce((s, o) => s + Number(o.total), 0);
  const currency = sanitizeCurrency(settings?.currency ?? DEFAULT_CURRENCY);

  return (
    <>
      <Header />
      <main className="wrap">
        <div className="row between" style={{ marginTop: 24 }}>
          <h1 style={{ margin: 0 }}>لوحة المطعم</h1>
          <span className="row"><a href="/cashier" className="btn ghost small">🧾 الكاشير</a>
          <button className="btn ghost small" onClick={async () => { await fetch("/api/admin/login", { method: "DELETE" }).catch(() => {}); setAuthed(false); }}>خروج</button></span>
        </div>
        <div className="stat-grid">
          <div className="stat"><b>{orders.filter((o) => o.status === "new").length}</b>طلبات جديدة</div>
          <div className="stat"><b>{today.length}</b>طلبات اليوم</div>
          <div className="stat"><b>{revenue} {currency}</b>مبيعات اليوم</div>
          <div className="stat"><b>{items.length}</b>صنف في المنيو</div>
        </div>
        {msg && <div className="okbox" role="status" style={{ marginTop: 16 }}>{msg}</div>}
        <nav className="tabs" aria-label="أقسام لوحة المطعم">
          {([["orders", "الطلبات"], ["kitchen", "المطبخ"], ["menu", "المنيو"], ["zones", "مناطق التوصيل"], ["settings", "الإعدادات"]] as [Tab, string][]).map(([t, label]) => (
            <button key={t} aria-pressed={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{label}</button>
          ))}
        </nav>

        {loading ? <div className="empty"><span className="spin" /> جاري تحميل بيانات المطعم…</div> : <>
        {(tab === "orders" || tab === "kitchen") && (
          <OrdersTab orders={tab === "kitchen" ? orders.filter((o) => ["new", "preparing", "ready"].includes(o.status)) : orders}
            kitchen={tab === "kitchen"} reload={reload} currency={currency} />
        )}
        {tab === "menu" && <MenuTab cats={cats} items={items} reload={reload} flash={flash} currency={currency} />}
        {tab === "zones" && <ZonesTab zones={zones} reload={reload} flash={flash} currency={currency} />}
        {tab === "settings" && (settings ? <SettingsTab settings={settings} reload={reload} flash={flash} /> : <div className="empty" role="alert">تعذّر تحميل الإعدادات، حدّث الصفحة.</div>)}
        </>}
      </main>
      <footer>© issa</footer>
    </>
  );
}

function OrdersTab({ orders, kitchen, reload, currency }: { orders: Order[]; kitchen: boolean; reload: () => void; currency: string }) {
  const [busyId, setBusyId] = useState("");
  const act = async (o: Order, s: OrderStatus) => { if (busyId) return; setBusyId(o.id);
    try { await updateOrderStatus(o.id, s); reload(); } catch (e) { alert("تعذر تحديث الطلب: " + (e instanceof Error ? e.message : "")); }
    finally { setBusyId(""); } };
  if (orders.length === 0) return <div className="empty">{kitchen ? "لا طلبات في المطبخ الآن" : "لا توجد طلبات بعد"}</div>;
  const card = (o: Order) => (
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
          {nextStatus(o) && <button className="btn small" disabled={busyId === o.id} onClick={() => act(o, nextStatus(o)!)}>
            {o.status === "new" ? "قبول وبدء التحضير" : STATUS_LABELS[nextStatus(o)!]}</button>}
          {o.status !== "cancelled" && o.status !== "delivered" &&
            <button className="btn danger small" onClick={() => confirm("إلغاء الطلب؟") && act(o, "cancelled")}>إلغاء</button>}
        </span>
      </div>
    </div></article>
  );
  return kitchen
    ? <div className="kitchen">{orders.map(card)}</div>
    : <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(min(320px,100%),1fr))" }}>{orders.map(card)}</div>;
}

function MenuTab({ cats, items, reload, flash, currency }: { cats: Category[]; items: MenuItem[]; reload: () => void; flash: (m: string) => void; currency: string }) {
  const [form, setForm] = useState<MenuItem | null>(null);
  const [bulk, setBulk] = useState("");
  const [bulkCat, setBulkCat] = useState("");
  const [bulkDiscount, setBulkDiscount] = useState(0);
  const [newCat, setNewCat] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [menuQ, setMenuQ] = useState("");
  const [editCat, setEditCat] = useState<Category | null>(null);
  const blank = (): MenuItem => ({ id: uid(), category_id: filterCat !== "all" ? filterCat : cats[0]?.id ?? "", name: "", description: "", price: 0, discount_percent: 0, image_url: "", addons: [], spice: false, available: true, rating: 5 });
  const visibleItems = items.filter((i) =>
    (filterCat === "all" || i.category_id === filterCat) &&
    (!menuQ.trim() || i.name.includes(menuQ.trim())));
  const groups = (filterCat === "all" ? cats : cats.filter((c) => c.id === filterCat))
    .map((c) => ({ cat: c, list: visibleItems.filter((i) => i.category_id === c.id) }))
    .filter((g) => g.list.length > 0 || !menuQ.trim());
  const orphanItems = filterCat === "all" ? visibleItems.filter((i) => !cats.some((c) => c.id === i.category_id)) : [];

  const saveForm = async () => {
    if (!form || !form.name.trim() || !(form.price > 0)) return alert("اكتب اسم الطبق وسعرًا صحيحًا");
    if (!Number.isFinite(form.discount_percent) || form.discount_percent < 0 || form.discount_percent > 100)
      return alert("نسبة الخصم يجب أن تكون بين 0 و 100");
    if (!form.category_id) return alert("أضف قسمًا أولًا ثم اختره للطبق");
    if (form.addons.some((a) => !a.name.trim() || !(a.price >= 0))) return alert("راجع الإضافات: الاسم والسعر لكل إضافة");
    try { await saveItem({ ...form, name: form.name.trim(), discount_percent: clampDiscount(form.discount_percent), rating: Math.min(5, Math.max(0, form.rating || 5)) }); }
    catch (e) { return alert("تعذر حفظ الطبق: " + (e instanceof Error ? e.message : "")); }
    setForm(null); reload(); flash("تم حفظ الطبق ✅");
  };
  const bulkAdd = async () => {
    const catId = bulkCat || cats[0]?.id;
    if (!catId) return alert("أضف قسمًا أولًا");
    if (!Number.isFinite(bulkDiscount) || bulkDiscount < 0 || bulkDiscount > 100)
      return alert("نسبة خصم الإضافة الجماعية يجب أن تكون بين 0 و 100");
    let n = 0;
    let badLines = 0;
    const seen = new Set(items.map((i) => i.name.trim()));
    try {
      for (const line of toLatinDigits(bulk).split("\n").map((l) => l.trim()).filter(Boolean)) {
        const m = line.match(/^(.+?)[\s,،-]+(\d+(?:\.\d+)?)\s*$/);
        if (!m || !(Number(m[2]) > 0) || seen.has(m[1].trim())) { badLines++; continue; }
        seen.add(m[1].trim());
        await saveItem({ id: uid(), category_id: catId, name: m[1].trim(), description: "", price: Number(m[2]), discount_percent: clampDiscount(bulkDiscount), image_url: "", addons: [], spice: false, available: true, rating: 5 });
        n++;
      }
    } catch (e) { reload(); return alert(`توقفت الإضافة بعد ${n} صنف: ` + (e instanceof Error ? e.message : "")); }
    if (n) setBulk(""); reload(); flash(`تمت إضافة ${n} صنف ✅` + (badLines ? ` — وتجاهلنا ${badLines} سطر مكرر أو بدون سعر صحيح` : ""));
  };

  return (
    <>
      <section className="panel">
        <div className="row between"><h2>الأطباق ({items.length})</h2>
          <button className="btn small" onClick={() => setForm(blank())}>+ طبق يدوي</button></div>
        <div className="row" style={{ marginTop: 10 }}>
          <span style={{ flex: 1, minWidth: 180 }}><label>تصفية حسب القسم</label>
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="all">كل الأقسام</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({items.filter((i) => i.category_id === c.id).length})</option>)}
            </select></span>
          <span style={{ flex: 1, minWidth: 180 }}><label>بحث بالاسم</label>
            <input value={menuQ} onChange={(e) => setMenuQ(e.target.value)} placeholder="ابحث عن طبق…" /></span>
        </div>
        {items.length === 0 && <div className="empty">لا أطباق بعد — أضف أول طبق من زر «+ طبق يدوي» أو الإضافة الجماعية.</div>}
        {items.length > 0 && visibleItems.length === 0 && <div className="empty">لا أطباق مطابقة للتصفية/البحث.</div>}
        {[...groups, ...(orphanItems.length ? [{ cat: { id: "__orphan", name: "بدون قسم", sort: 9999 }, list: orphanItems }] : [])].map(({ cat, list }) => (
          <div key={cat.id} style={{ marginTop: 18 }}>
            <h3 style={{ margin: "0 0 6px" }}>{cat.name} <span style={{ color: "var(--muted)", fontSize: 13.5 }}>({list.length} طبق)</span></h3>
            <div className="table-wrap"><table><thead><tr><th>الطبق</th><th>السعر</th><th>الخصم</th><th>بعد الخصم</th><th>متاح</th><th></th></tr></thead>
              <tbody>{list.length === 0 && <tr><td colSpan={6} style={{ color: "var(--muted)" }}>لا أطباق في هذا القسم بعد.</td></tr>}{list.map((i) => (
                <tr key={i.id}>
                  <td><b>{i.name}</b>{i.description && <div style={{ color: "var(--muted)", fontSize: 13 }}>{i.description}</div>}</td>
                  <td>{clampDiscount(i.discount_percent) > 0 ? <span className="old-price">{i.price} {currency}</span> : `${i.price} ${currency}`}</td>
                  <td>{clampDiscount(i.discount_percent) > 0 ? <span className="discount-badge">خصم {fmtPct(i.discount_percent)}%</span> : "—"}</td>
                  <td><b>{discountedPrice(i.price, i.discount_percent)} {currency}</b></td>
                  <td>{i.available ? "نعم" : "لا"}</td>
                  <td><span className="row">
                    <button className="btn ghost small" onClick={() => setForm({ ...i, discount_percent: clampDiscount(i.discount_percent) })}>تعديل</button>
                    <button className="btn danger small" onClick={async () => { if (confirm(`حذف ${i.name}؟`)) { try { await deleteItem(i.id); reload(); flash("تم حذف الطبق ✅"); } catch (e) { alert("تعذر الحذف: " + (e instanceof Error ? e.message : "")); } } }}>حذف</button>
                  </span></td>
                </tr>))}</tbody></table></div>
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>إضافة جماعية سريعة</h2>
        <p style={{ color: "var(--muted)" }}>سطر لكل طبق: الاسم ثم السعر. مثال:<br />شاورما دجاج 18<br />عصير ليمون 12</p>
        <label>القسم</label>
        <select value={bulkCat} onChange={(e) => setBulkCat(e.target.value)}>
          <option value="">اختر القسم…</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label>خصم لكل الأطباق المضافة (%) — اختياري</label>
        <input type="number" min="0" max="100" step="1" value={bulkDiscount || ""} placeholder="0"
          onChange={(e) => setBulkDiscount(e.target.value === "" ? 0 : Number(toLatinDigits(e.target.value)))} />
        <label>الأطباق</label>
        <textarea rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"شاورما دجاج 18\nبطاطس مقلية 10"} />
        <button className="btn" style={{ marginTop: 14 }} onClick={bulkAdd}>إضافة الكل</button>
      </section>

      <section className="panel">
        <h2>الأقسام</h2>
        {cats.map((c) => (
          <div className="line-item" key={c.id}>
            {editCat?.id === c.id ? <>
              <input style={{ flex: 1 }} value={editCat.name} onChange={(e) => setEditCat({ ...editCat, name: e.target.value })} aria-label="اسم القسم" />
              <button className="btn small" onClick={async () => { const nm = editCat.name.trim().replace(/\s+/g, " ");
                if (!nm) return alert("اكتب اسم القسم");
                if (cats.some((x) => x.id !== c.id && x.name.trim().replace(/\s+/g, " ") === nm)) return alert("هذا القسم موجود أصلًا");
                try { await saveCategory({ ...c, name: nm }); setEditCat(null); reload(); flash("تم تعديل القسم ✅"); } catch (e) { alert("تعذر تعديل القسم: " + (e instanceof Error ? e.message : "")); } }}>حفظ</button>
              <button className="btn ghost small" onClick={() => setEditCat(null)}>إلغاء</button>
            </> : <>
            <span style={{ flex: 1 }}><b>{c.name}</b> · {items.filter((i) => i.category_id === c.id).length} طبق</span>
            <button className="btn ghost small" onClick={() => setEditCat({ ...c })}>تعديل</button>
            </>}
            <button className="btn danger small" onClick={async () => { if (confirm(`حذف قسم ${c.name} وأطباقه؟`)) { try { await deleteCategory(c.id); reload(); } catch (e) { alert("تعذر الحذف: " + (e instanceof Error ? e.message : "")); } } }}>حذف</button>
          </div>
        ))}
        <div className="row" style={{ marginTop: 14 }}>
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="اسم قسم جديد" />
          <button className="btn small" onClick={async () => { const nm = newCat.trim().replace(/\s+/g, " ");
          if (!nm) return alert("اكتب اسم القسم");
          if (cats.some((c) => c.name.trim().replace(/\s+/g, " ") === nm)) return alert("هذا القسم موجود أصلًا");
          try { await saveCategory({ id: uid(), name: nm, sort: cats.length + 1 }); setNewCat(""); reload(); flash("تمت إضافة القسم ✅"); } catch (e) { alert("تعذر إضافة القسم: " + (e instanceof Error ? e.message : "")); } }}>إضافة قسم</button>
        </div>
      </section>

      {form && (
        <div className="modal-bg" onClick={() => setForm(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="بيانات الطبق" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && setForm(null)}>
            <button className="close" autoFocus onClick={() => setForm(null)} aria-label="إغلاق">✕</button>
            <h2 style={{ marginTop: 0 }}>{items.some((i) => i.id === form.id) ? "تعديل طبق" : "طبق جديد"}</h2>
            <label>الاسم</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label>الوصف</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <label>القسم</label>
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label>السعر قبل الخصم ({currency})</label>
            <input type="number" min="0" step="0.01" value={form.price || ""} onChange={(e) => setForm({ ...form, price: Number(toLatinDigits(e.target.value)) })} />
            <label>نسبة الخصم (%) — 0 بدون خصم</label>
            <input type="number" min="0" max="100" step="1" value={form.discount_percent || ""} placeholder="0"
              onChange={(e) => setForm({ ...form, discount_percent: e.target.value === "" ? 0 : Number(toLatinDigits(e.target.value)) })} />
            {form.price > 0 && <div className="note" style={{ marginTop: 10 }}>
              {clampDiscount(form.discount_percent) > 0
                ? <>السعر للعميل: <span className="old-price">{form.price} {currency}</span> <b>{discountedPrice(form.price, form.discount_percent)} {currency}</b> <span className="discount-badge">خصم {fmtPct(form.discount_percent)}%</span></>
                : <>السعر للعميل: <b>{form.price} {currency}</b> (بدون خصم)</>}
            </div>}
            <label>صورة الطبق</label>
            {form.image_url && <img src={form.image_url} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 14 }} />}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setForm({ ...form, image_url: await uploadImage(f) }); } catch (e) { alert(e instanceof Error ? e.message : "تعذر رفع الصورة"); } } }} />
            <label>رابط صورة (بديل عن الرفع)</label>
            <input value={form.image_url.startsWith("data:") ? "" : form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" dir="ltr" />
            <label>إضافات (سطر لكل إضافة: الاسم السعر)</label>
            <textarea rows={3} defaultValue={form.addons.map((a) => `${a.name} ${a.price}`).join("\n")}
              onChange={(e) => setForm({ ...form, addons: toLatinDigits(e.target.value).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(.+?)\s+(\d+(?:\.\d+)?)$/); return m ? { name: m[1], price: Number(m[2]) } : { name: l, price: 0 }; }) })} />
            <label className="check"><input type="checkbox" checked={form.spice} onChange={(e) => setForm({ ...form, spice: e.target.checked })} /> فيه خيار مستوى حرارة</label>
            <label className="check"><input type="checkbox" checked={form.available} onChange={(e) => setForm({ ...form, available: e.target.checked })} /> متاح للطلب</label>
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn" style={{ flex: 1 }} onClick={saveForm}>حفظ</button>
              <button className="btn ghost" onClick={() => setForm(null)}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ZonesTab({ zones, reload, flash, currency }: { zones: DeliveryZone[]; reload: () => void; flash: (m: string) => void; currency: string }) {
  const [editing, setEditing] = useState<DeliveryZone | null>(null);
  const [name, setName] = useState(""); const [fee, setFee] = useState(10); const [min, setMin] = useState(30); const [eta, setEta] = useState(30);
  const startEdit = (z: DeliveryZone) => { setEditing(z); setName(z.name); setFee(z.fee); setMin(z.min_order); setEta(z.eta_minutes ?? 30); };
  const reset = () => { setEditing(null); setName(""); setFee(10); setMin(30); setEta(30); };
  const save = async () => {
    const nm = name.trim().replace(/\s+/g, " ");
    if (!nm || !Number.isFinite(fee) || !Number.isFinite(min) || fee < 0 || min < 0)
      return alert("اكتب اسم المنطقة ورسومًا وحدًا أدنى صحيحين");
    if (!Number.isInteger(eta) || eta < 5 || eta > 180)
      return alert("وقت التوصيل المتوقع يجب أن يكون بين 5 و 180 دقيقة");
    if (zones.some((z) => z.id !== editing?.id && z.name.trim() === nm)) return alert("هذه المنطقة موجودة أصلًا");
    try {
      await saveZone({ id: editing?.id ?? uid(), name: nm,
        fee: Math.round(fee * 100) / 100, min_order: Math.round(min * 100) / 100, eta_minutes: eta });
      flash(editing ? "تم تعديل المنطقة ✅" : "تمت إضافة المنطقة ✅"); reset(); reload();
    } catch (e) { alert("تعذر حفظ المنطقة: " + (e instanceof Error ? e.message : "")); }
  };
  return (
    <section className="panel">
      <h2>مناطق التوصيل ({zones.length})</h2>
      <div className="table-wrap"><table><thead><tr><th>المنطقة</th><th>الرسوم</th><th>الحد الأدنى</th><th>وقت التوصيل المتوقع</th><th></th></tr></thead>
        <tbody>{zones.length === 0 && <tr><td colSpan={5} style={{ color: "var(--muted)" }}>لا مناطق توصيل بعد — أضف أول منطقة من الأسفل.</td></tr>}{zones.map((z) => (
          <tr key={z.id}><td><b>{z.name}</b></td><td>{z.fee} {currency}</td><td>{z.min_order} {currency}</td><td>{z.eta_minutes ?? 30} دقيقة</td>
            <td><span className="row">
              <button className="btn ghost small" onClick={() => startEdit(z)}>تعديل</button>
              <button className="btn danger small" onClick={async () => { if (confirm(`حذف ${z.name}؟`)) { try { await deleteZone(z.id); if (editing?.id === z.id) reset(); reload(); flash("تم حذف المنطقة ✅"); } catch (e) { alert("تعذر الحذف: " + (e instanceof Error ? e.message : "")); } } }}>حذف</button>
            </span></td></tr>
        ))}</tbody></table></div>
      <label>{editing ? `تعديل منطقة: ${editing.name}` : "منطقة جديدة"}</label>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الحي أو المنطقة" />
      <div className="row">
        <span style={{ flex: 1 }}><label>الرسوم</label><input type="number" min="0" step="0.01" value={fee} onChange={(e) => setFee(Number(toLatinDigits(e.target.value)))} /></span>
        <span style={{ flex: 1 }}><label>الحد الأدنى</label><input type="number" min="0" step="0.01" value={min} onChange={(e) => setMin(Number(toLatinDigits(e.target.value)))} /></span>
        <span style={{ flex: 1 }}><label>وقت التوصيل المتوقع (دقيقة)</label><input type="number" min="5" max="180" step="1" value={eta} onChange={(e) => setEta(Number(toLatinDigits(e.target.value)))} /></span>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" onClick={save}>{editing ? "حفظ التعديل" : "إضافة منطقة"}</button>
        {editing && <button className="btn ghost" onClick={reset}>إلغاء التعديل</button>}
      </div>
    </section>
  );
}

function SettingsTab({ settings, reload, flash }: { settings: Settings; reload: () => void; flash: (m: string) => void }) {
  const [s, setS] = useState({ ...settings, currency: sanitizeCurrency(settings.currency) });
  const isPreset = CURRENCY_PRESETS.some((c) => c.symbol === s.currency);
  const [customCurrency, setCustomCurrency] = useState(!isPreset);
    return (
    <section className="panel">
      <h2>إعدادات المطعم</h2>
      <label>شعار المطعم</label>
      {s.logo_url ? <img src={s.logo_url} alt="الشعار" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} style={{ height: 70, borderRadius: 14 }} />
        : <div className="note">الشعار الافتراضي: <b>&gt;_ issa</b> — ارفع شعار مطعمك ليحل محله.</div>}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ marginTop: 10 }}
        onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setS({ ...s, logo_url: await uploadImage(f) }); } catch (e) { alert(e instanceof Error ? e.message : "تعذر رفع الشعار"); } } }} />
      {s.logo_url && <button className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setS({ ...s, logo_url: "" })}>إرجاع الشعار الافتراضي</button>}
      <label>اسم المطعم</label>
      <input value={s.restaurant_name} onChange={(e) => setS({ ...s, restaurant_name: e.target.value })} />
      <label>عبارة تعريفية</label>
      <input value={s.tagline} onChange={(e) => setS({ ...s, tagline: e.target.value })} />
      <label>شريط الإعلانات المتحرك (أعلى الموقع)</label>
      <textarea rows={2} maxLength={300} value={s.announcement ?? ""} onChange={(e) => setS({ ...s, announcement: e.target.value })}
        placeholder="مثال: 🔥 عرض اليوم: توصيل مجاني للطلبات فوق ١٠٠ ريال • اطلب الآن" />
      <div className="note" style={{ marginTop: 6 }}>يظهر متحركًا أعلى موقع العميل. اتركه فارغًا لإخفائه.</div>
      <label htmlFor="currency-select">العملة</label>
      <select id="currency-select" value={customCurrency ? "custom" : s.currency}
        onChange={(e) => { if (e.target.value === "custom") { setCustomCurrency(true); }
          else { setCustomCurrency(false); setS({ ...s, currency: e.target.value }); } }}>
        {CURRENCY_PRESETS.map((c) => <option key={c.code} value={c.symbol}>{c.label} ({c.symbol} · {c.code})</option>)}
        <option value="custom">عملة مخصصة…</option>
      </select>
      {customCurrency && <>
        <label htmlFor="currency-custom">رمز العملة المخصص</label>
        <input id="currency-custom" value={s.currency} maxLength={12}
          onChange={(e) => setS({ ...s, currency: e.target.value })}
          placeholder="مثال: ر.ع أو دينار" />
      </>}
      <div className="note" style={{ marginTop: 6 }}>تظهر العملة في أسعار المنيو والسلة والطلبات ولوحتي المدير والكاشير.</div>
      <label>جوال المطعم</label>
      <input value={s.phone} onChange={(e) => setS({ ...s, phone: sanitizePhoneInput(e.target.value) })} placeholder="+966 5x xxx xxxx أو رقم بلدك" inputMode="tel" autoComplete="tel" maxLength={20} dir="ltr" style={{ textAlign: "right" }} />
      <label>العنوان</label>
      <input value={s.address} onChange={(e) => setS({ ...s, address: e.target.value })} />
      <label className="check"><input type="checkbox" checked={s.is_open} onChange={(e) => setS({ ...s, is_open: e.target.checked })} /> المطعم يستقبل طلبات الآن</label>
      <button className="btn" style={{ marginTop: 14 }} onClick={async () => { if (!s.restaurant_name.trim()) return alert("اكتب اسم المطعم");
        if (!isValidCurrency(s.currency)) return alert("اكتب رمز عملة صحيحًا (حتى 12 حرفًا)");
        if (s.phone.trim() && !isValidPhone(s.phone)) return alert("رقم جوال المطعم غير صحيح"); try { await saveSettings({ ...s, restaurant_name: s.restaurant_name.trim(), currency: sanitizeCurrency(s.currency) }); reload(); flash("تم حفظ الإعدادات ✅"); } catch (e) { alert("تعذر حفظ الإعدادات: " + (e instanceof Error ? e.message : "")); } }}>حفظ الإعدادات</button>
      <div className="note" style={{ marginTop: 18 }}>كلمات مرور المدير والكاشير تُضبط من متغيرات بيئة Vercel (ADMIN_PASSWORD و CASHIER_PASSWORD).</div>
    </section>
  );
}
