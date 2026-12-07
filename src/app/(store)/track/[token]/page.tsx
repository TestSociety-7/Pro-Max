import type { Metadata } from "next";
import { ensureShortLink, listOrderEvents, orderByToken, trackVersion } from "@/lib/ops";
import { ShortLink } from "../../OrderForm";
import { STATUS_FLOW, STATUS_LABEL, flowStep, formatMoney } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { TrackLive } from "./TrackLive";
import { InstallCard, NotifyConsent } from "../../CustomerApp";
import { OrderStage } from "../../OrderStage";
import { orderPics } from "@/lib/stock";

export const metadata: Metadata = { title: "حالة طلبك", robots: { index: false, follow: false }, referrer: "no-referrer" };

const TZ = "Asia/Jerusalem";
const when = (iso: string) =>
  new Date(iso).toLocaleString("ar-u-nu-latn", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = await orderByToken(token).catch(() => null);
  if (!o) {
    return (
      <main className="track-page">
        <a href="/" className="track-brand">
          <span className="track-logo">PRO MAX</span>
        </a>
        <section className="track-card">
          <h1>لم نجد هذا الطلب</h1>
          <p className="track-muted">الرابط غير صحيح أو انتهت صلاحيته. يمكنك البحث برقم الهاتف الذي طلبت به.</p>
          <a href="/track" className="btn btn-primary btn-block">
            البحث عن طلبي
          </a>
        </section>
      </main>
    );
  }
  const [events, version, key, short, pics] = await Promise.all([
    listOrderEvents(o.id, true).catch(() => []),
    trackVersion(o.id).catch(() => ""),
    vapidPublicKey().catch(() => ""),
    ensureShortLink(o).catch(() => ""),
    orderPics([o]).then((m) => m.get(o.id) ?? []).catch(() => []),
  ]);
  const step = flowStep(o.status);
  const side = o.status === "delayed" || o.status === "failed";
  const updates = [...events].reverse();

  return (
    <main className="track-page">
      <a href="/" className="track-brand" aria-label="العودة للمتجر">
        <span className="track-logo">PRO MAX</span>
      </a>

      <section className={`track-card track-hero st-${o.status}`}>
        <OrderStage pics={pics} size="lg" live={!["delivered", "cancelled", "failed"].includes(o.status)} />
        <p className="track-eyebrow">
          طلب <bdi dir="ltr">{o.ref}</bdi>
        </p>
        <h1>{STATUS_LABEL[o.status]}</h1>
        <span className={`track-status st-${o.status}`}>{updates[0]?.publicText.split("\n")[0] || STATUS_LABEL[o.status]}</span>

        {o.status !== "cancelled" && (
          <ol className="track-steps" aria-label="مراحل الطلب">
            {STATUS_FLOW.map((s, i) => (
              <li key={s} className={`${i < step ? "done" : ""}${i === step ? " now" : ""}${side && i === step ? ` side-${o.status}` : ""}`}>
                <span className="ts-dot" aria-hidden />
                <span>{side && i === step ? STATUS_LABEL[o.status] : STATUS_LABEL[s]}</span>
              </li>
            ))}
          </ol>
        )}

        <TrackLive token={token} version={version} vapidKey={key} orderRef={o.ref} />
        {short && <ShortLink code={short} />}
      </section>

      <InstallCard />
      {key && <NotifyConsent vapidKey={key} token={token} />}

      <section className="track-card">
        <h2>تفاصيل الطلب</h2>
        <dl className="track-dl">
          <dt>المنتج</dt>
          <dd dir="auto">{o.productName}</dd>
          {o.color && o.color !== "—" && (
            <>
              <dt>اللون</dt>
              <dd dir="auto">{o.color}</dd>
            </>
          )}
          <dt>الكمية</dt>
          <dd>{o.quantity}</dd>
          <dt>العنوان</dt>
          <dd dir="auto">{[o.area, o.address].filter(Boolean).join(" · ")}</dd>
          <dt>الدفع</dt>
          <dd>نقداً عند الاستلام</dd>
          <dt>المبلغ</dt>
          <dd className="track-total">{formatMoney(o.totalCents, o.currency)}</dd>
        </dl>
      </section>

      <section className="track-card">
        <h2>الإشعارات</h2>
        {updates.length === 0 ? (
          <p className="track-muted">ستظهر هنا كل التحديثات على طلبك.</p>
        ) : (
          <ol className="track-feed">
            {updates.map((e) => (
              <li key={e.id} className={`tf-${e.kind}`}>
                <time dateTime={e.at}>{when(e.at)}</time>
                <p dir="auto">{e.publicText}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <a href="/" className="btn btn-ghost track-back">
        العودة للمتجر
      </a>
    </main>
  );
}
