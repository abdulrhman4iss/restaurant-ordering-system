"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Header from "../Header";
import { getOrder, getSettings, subscribeOrders } from "@/lib/store";
import { DEFAULT_CURRENCY, sanitizeCurrency } from "@/lib/currency";
import { STATUS_FLOW, STATUS_LABELS, type Order } from "@/lib/types";
import { clampDiscount, fmtPct } from "@/lib/price";

function TrackInner() {
  const params = useSearchParams();
  const id = params.get("id");
  const [order, setOrder] = useState<Order | null>(null);
  const [mine, setMine] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);

  useEffect(() => { getSettings().then((x) => setCurrency(sanitizeCurrency(x.currency))).catch(() => {}); }, []);
  useEffect(() => {
    const load = async () => {
      try {
        if (id) { const o = await getOrder(id); setOrder(o); setLoadError(false); }
        let ids: string[] = [];
        try { const raw = JSON.parse(localStorage.getItem("ros_my_orders") ?? "[]");
          ids = Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []; } catch { ids = []; }
        const orders = (await Promise.all(ids.slice(0, 20).map((x) => x === id ? Promise.resolve(order) : getOrder(x).catch(() => null))))
          .filter(Boolean) as Order[];
        setMine(orders);
      } catch { setLoadError(true); } finally { setLoaded(true); }
    };
    load();
    return subscribeOrders(load);
  }, [id]);

  const flow = order?.type === "pickup" ? STATUS_FLOW.filter((s) => s !== "on_the_way") : STATUS_FLOW;
  const step = order ? flow.indexOf(order.status) : -1;

  return (
    <>
      <Header />
      <main className="wrap">
        <h1 style={{ marginTop: 26 }}>تتبع الطلب</h1>
        {!loaded && <div className="empty"><span className="spin" /> جاري تحميل طلبك…</div>}
        {id && loaded && loadError && !order && <div className="empty" role="alert">تعذّر تحميل طلبك، تحقق من الاتصال وحدّث الصفحة.</div>}
        {id && loaded && !loadError && !order && <div className="empty">لم نجد هذا الطلب، تأكد من الرابط أو اطلب من جديد.<br /><br /><Link href="/" className="btn">تصفح المنيو</Link></div>}
        {order && (
          <section className="panel">
            <div className="row between">
              <h2>{order.code}</h2>
              <span className={"status " + order.status}>{STATUS_LABELS[order.status]}</span>
            </div>
            <p style={{ color: "var(--muted)" }}>
              {order.type === "delivery" ? "🛵 توصيل إلى: " + order.address : "🏪 استلام من الفرع"} · {order.customer_name} · <span dir="ltr">{order.customer_phone}</span>
            </p>
            {order.status === "cancelled" ? (
              <div className="err">تم إلغاء هذا الطلب. تواصل مع المطعم لأي استفسار.</div>
            ) : (
              <div className="timeline">
                {flow.map((s, i) => (
                  <div key={s}>
                    <div className={"tstep" + (i <= step ? " done" : "")}>
                      <span className="tdot">{i <= step ? "✓" : i + 1}</span>
                      <b style={{ paddingTop: 2 }}>{STATUS_LABELS[s]}</b>
                    </div>
                    {i < flow.length - 1 && <div className="tline" />}
                  </div>
                ))}
              </div>
            )}
            {order.lines.map((l, i) => (
              <div className="line-item" key={i}>
                <span style={{ flex: 1 }}>{l.name} × {l.qty}{clampDiscount(l.discount_percent) > 0 && <> <span className="discount-badge">خصم {fmtPct(l.discount_percent)}%</span>{l.original_price !== undefined && <span className="old-price" style={{ marginInlineStart: 6 }}>{l.original_price} {currency}</span>}</>}</span>
                <b>{Math.round((l.price + l.addons.reduce((s, a) => s + a.price, 0)) * l.qty * 100) / 100} {currency}</b>
              </div>
            ))}
            <div className="total-row"><span>رسوم التوصيل</span><span>{order.delivery_fee} {currency}</span></div>
            <div className="total-row big"><span>الإجمالي (كاش)</span><span>{order.total} {currency}</span></div>
          </section>
        )}
        <section className="panel">
          <h2>طلباتي على هذا الجهاز</h2>
          {!loaded ? <p style={{ color: "var(--muted)" }}><span className="spin" /> جاري التحميل…</p>
            : mine.length === 0 ? <p style={{ color: "var(--muted)" }}>لا توجد طلبات بعد. <Link href="/" style={{ color: "var(--brand)", fontWeight: 700 }}>اطلب الآن</Link></p>
            : mine.map((o) => (
              <Link key={o.id} href={`/track?id=${o.id}`} className="line-item" style={{ display: "flex" }}>
                <span style={{ flex: 1 }}><b>{o.code}</b> · {o.total} {currency}</span>
                <span className={"status " + o.status}>{STATUS_LABELS[o.status]}</span>
              </Link>
            ))}
        </section>
      </main>
      <footer>© issa</footer>
    </>
  );
}
export default function TrackPage() {
  return <Suspense><TrackInner /></Suspense>;
}
