"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Header from "../Header";
import { lineTotal, useCart } from "@/lib/cart";
import { sendOtp, verifiedPhone, verifyOtp } from "@/lib/otp";
import { isValidPhone, normalizePhone, sanitizePhoneInput, toLatinDigits } from "@/lib/phone";
import { createOrder, getSettings, getZones, uid } from "@/lib/store";
import type { DeliveryZone, OrderType } from "@/lib/types";
import { clampDiscount, fmtPct } from "@/lib/price";
import { DEFAULT_CURRENCY, sanitizeCurrency } from "@/lib/currency";

export default function CheckoutPage() {
  const cart = useCart();
  const router = useRouter();
  const [type, setType] = useState<OrderType>("delivery");
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [zoneId, setZoneId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [otpStep, setOtpStep] = useState(false);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [alreadyVerified, setAlreadyVerified] = useState(false);
  const [isOpen, setIsOpen] = useState<boolean | null>(null);
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const busyRef = useRef(false);
  const orderMeta = useRef<{ id: string; code: string } | null>(null);

  const [zonesLoading, setZonesLoading] = useState(true);
  useEffect(() => {
    getSettings().then((x) => { setIsOpen(x.is_open); setCurrency(sanitizeCurrency(x.currency)); }).catch(() => setError("تعذّر التحقق من حالة المطعم، حدّث الصفحة"));
    getZones().then((z) => { setZones(z); if (z[0]) setZoneId(z[0].id); })
      .catch(() => setError("تعذّر تحميل مناطق التوصيل"))
      .finally(() => setZonesLoading(false));
    const v = verifiedPhone();
    if (v) { setPhone(v); setAlreadyVerified(true); }
  }, []);

  const zone = zones.find((z) => z.id === zoneId);
  const fee = type === "delivery" ? zone?.fee ?? 0 : 0;
  const total = cart.subtotal + fee;

  const validate = (): string => {
    if (isOpen === null) return "لحظة، نتحقق من حالة المطعم…";
    if (!isOpen) return "المطعم مغلق حاليًا، نستقبل طلباتكم وقت الدوام";
    if (cart.lines.length === 0) return "السلة فارغة";
    if (!name.trim()) return "اكتب الاسم";
    if (!isValidPhone(phone)) return "اكتب رقم جوال صحيح بصيغة دولية (+رمز الدولة) أو رقمك المحلي";
    if (type === "delivery") {
      if (!zone) return "اختر منطقة التوصيل";
      if (!address.trim()) return "اكتب عنوان التوصيل";
      if (cart.subtotal < zone.min_order) return `الحد الأدنى للطلب في ${zone.name} هو ${zone.min_order} {currency}`;
    }
    return "";
  };

  const placeOrder = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError("");
    if (!orderMeta.current) orderMeta.current = {
      id: uid(),
      code: "طلب-" + Date.now().toString(36).toUpperCase().slice(-6) };
    try {
      const order = await createOrder({
        type, customer_name: name.trim(), customer_phone: normalizePhone(phone),
        address: type === "delivery" ? address.trim() : "",
        zone_id: type === "delivery" ? zoneId : null,
        lines: cart.lines, subtotal: cart.subtotal, delivery_fee: fee, total,
        payment: "cash",
      }, orderMeta.current);
      try {
        const raw = JSON.parse(localStorage.getItem("ros_my_orders") ?? "[]");
        const mine: string[] = Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
        localStorage.setItem("ros_my_orders", JSON.stringify([order.id, ...mine.filter((x) => x !== order.id)].slice(0, 50)));
      } catch { /* order already placed; tracking link still works */ }
      orderMeta.current = null;
      cart.clear();
      router.push(`/track?id=${order.id}`);
    } catch (e) {
      setError("تعذر إرسال الطلب، حاول مرة أخرى. " + (e instanceof Error ? e.message : ""));
    } finally { busyRef.current = false; setBusy(false); }
  };

  const submit = async () => {
    if (busy || busyRef.current) return;
    const v = validate();
    if (v) return setError(v);
    setError("");
    if (verifiedPhone() === normalizePhone(phone)) return placeOrder();
    setBusy(true);
    try {
      const r = await sendOtp(normalizePhone(phone));
      setDemoCode(r.demoCode ?? "");
      setOtpStep(true);
    } catch { setError("تعذر إرسال كود التحقق، تأكد من الرقم وحاول مرة أخرى"); }
    finally { setBusy(false); }
  };

  const confirmCode = async () => {
    if (busy || busyRef.current) return;
    if (!code.trim()) return setError("اكتب كود التحقق");
    setBusy(true); setError("");
    const ok = await verifyOtp(normalizePhone(phone), code.trim());
    if (!ok) { setBusy(false); return setError("الكود غير صحيح أو انتهت صلاحيته، تأكد وحاول مرة أخرى"); }
    setOtpStep(false); setBusy(false);
    placeOrder();
  };

  return (
    <>
      <Header />
      <main className="wrap">
        <h1 style={{ marginTop: 26 }}>إتمام الطلب</h1>
        {isOpen === false && <div className="err" style={{ marginBottom: 14 }}>المطعم مغلق حاليًا، نستقبل طلباتكم وقت الدوام.</div>}
        {cart.lines.length === 0 ? (
          <div className="empty">سلتك فارغة<br /><br /><Link href="/" className="btn">تصفح المنيو</Link></div>
        ) : (
          <>
            <section className="panel">
              <h2>طلبك</h2>
              {cart.lines.map((l, i) => (
                <div className="line-item" key={i}>
                  <div style={{ flex: 1 }}>
                    <b>{l.name}</b>{clampDiscount(l.discount_percent) > 0 && <> <span className="discount-badge">خصم {fmtPct(l.discount_percent)}%</span>
                      {l.original_price !== undefined && <span className="old-price" style={{ marginInlineStart: 6 }}>{l.original_price} {currency}</span>}</>}
                    {l.addons.length > 0 && <div style={{ color: "var(--muted)", fontSize: 13.5 }}>{l.addons.map((a) => a.name).join("، ")}</div>}
                    {l.spice && <div style={{ color: "var(--muted)", fontSize: 13.5 }}>الحرارة: {l.spice}</div>}
                    {l.note && <div style={{ color: "var(--muted)", fontSize: 13.5 }}>{l.note}</div>}
                  </div>
                  <span className="qty">
                    <button onClick={() => cart.setQty(i, l.qty - 1)} aria-label="إنقاص الكمية">−</button><b>{l.qty}</b>
                    <button onClick={() => cart.setQty(i, l.qty + 1)} aria-label="زيادة الكمية">+</button>
                  </span>
                  <b style={{ minWidth: 70, textAlign: "left" }}>{lineTotal(l)} {currency}</b>
                  <button className="btn ghost small" onClick={() => cart.remove(i)}>حذف</button>
                </div>
              ))}
            </section>

            <section className="panel">
              <h2>طريقة الاستلام</h2>
              <div className="seg" style={{ marginTop: 12 }}>
                <button aria-pressed={type === "delivery"} className={type === "delivery" ? "on" : ""} onClick={() => setType("delivery")}>🛵 توصيل</button>
                <button aria-pressed={type === "pickup"} className={type === "pickup" ? "on" : ""} onClick={() => setType("pickup")}>🏪 استلام من الفرع</button>
              </div>
              <label htmlFor="co-name">الاسم</label>
              <input id="co-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك الكريم" autoComplete="name" maxLength={80} />
              <label htmlFor="co-phone">رقم الجوال</label>
              <input id="co-phone" value={phone} onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))} placeholder="+966 5x xxx xxxx أو رقم بلدك" inputMode="tel" autoComplete="tel" maxLength={20} dir="ltr" style={{ textAlign: "right" }} />
              {alreadyVerified && verifiedPhone() === normalizePhone(phone)
                ? <div className="okbox" style={{ marginTop: 10 }}>رقمك موثّق من قبل، اطلب مباشرة بدون كود ✅</div>
                : <div className="note" style={{ marginTop: 10 }}>أول مرة فقط: سيصلك كود تحقق على جوالك، وبعدها تطلب مباشرة.</div>}
              {type === "delivery" && <>
                <label htmlFor="co-zone">منطقة التوصيل</label>
                {zonesLoading ? <div className="note"><span className="spin" /> جاري تحميل مناطق التوصيل…</div>
                : zones.length === 0 ? <div className="err">لا توجد مناطق توصيل متاحة حاليًا، جرّب الاستلام من الفرع.</div>
                : <select id="co-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                  {zones.map((z) => <option key={z.id} value={z.id}>{z.name} — رسوم {z.fee} {currency} · حد أدنى {z.min_order} {currency} · وقت التوصيل المتوقع {z.eta_minutes} دقيقة</option>)}
                </select>}
                {zone && <div className="note" style={{ marginTop: 10 }}>🛵 وقت التوصيل المتوقع {zone.eta_minutes} دقيقة</div>}
                <label htmlFor="co-address">العنوان بالتفصيل</label>
                <textarea id="co-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="الحي، الشارع، رقم المبنى، علامة مميزة" rows={2} maxLength={300} />
              </>}
              <label>الدفع</label>
              <div className="note">💵 الدفع كاش {type === "delivery" ? "عند استلام الطلب" : "عند الاستلام من الفرع"}</div>
            </section>

            <section className="panel">
              <div className="total-row"><span>المجموع الفرعي</span><span>{cart.subtotal} {currency}</span></div>
              <div className="total-row"><span>رسوم التوصيل</span><span>{fee} {currency}</span></div>
              <div className="total-row big"><span>الإجمالي</span><span>{total} {currency}</span></div>
              {error && <div className="err" role="alert" style={{ marginTop: 12 }}>{error}</div>}
              <button className="btn" style={{ width: "100%", marginTop: 16, fontSize: 17 }} disabled={busy} onClick={submit}>
                {busy ? <><span className="spin" /> جاري الإرسال…</> : "تأكيد الطلب"}
              </button>
            </section>
          </>
        )}
      </main>
      <footer>© issa</footer>

      {otpStep && (
        <div className="modal-bg">
          <div className="modal" role="dialog" aria-modal="true" aria-label="كود التحقق" onKeyDown={(e) => e.key === "Escape" && setOtpStep(false)}>
            <h2 style={{ marginTop: 0 }}>كود التحقق</h2>
            <p style={{ color: "var(--muted)" }}>أرسلنا كودًا إلى {phone}. أدخله لتأكيد رقمك أول مرة فقط.</p>
            {demoCode && <div className="note">وضع التجربة: كودك هو <b dir="ltr">{demoCode}</b> (في النسخة الحقيقية يوصل SMS)</div>}
            <label htmlFor="co-code">الكود</label>
            <input id="co-code" autoFocus value={code} onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, ""))} autoComplete="one-time-code" maxLength={6} inputMode="numeric" dir="ltr" style={{ textAlign: "center", fontSize: 22, letterSpacing: 6 }} placeholder="••••" />
            {error && <div className="err" role="alert" style={{ marginTop: 12 }}>{error}</div>}
            <button className="btn" style={{ width: "100%", marginTop: 16 }} disabled={busy} onClick={confirmCode}>تحقق وأكمل الطلب</button>
            <button className="btn ghost" style={{ width: "100%", marginTop: 10 }} disabled={busy} onClick={async () => { setBusy(true); try { const r = await sendOtp(normalizePhone(phone)); setDemoCode(r.demoCode ?? ""); setCode(""); setError(""); } catch { setError("تعذر إعادة إرسال الكود"); } finally { setBusy(false); } }}>إعادة إرسال الكود</button>
            <button className="btn ghost" style={{ width: "100%", marginTop: 10 }} onClick={() => setOtpStep(false)}>رجوع</button>
          </div>
        </div>
      )}
    </>
  );
}
