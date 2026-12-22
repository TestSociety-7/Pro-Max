import { SHOP_TZ } from "@/lib/shoptime";
import type { Metadata } from "next";
import { ensureShortLink, listOrderEvents, orderByToken, trackVersion } from "@/lib/ops";
import { ShortLink } from "../../OrderForm";
import { STATUS_FLOW, STATUS_LABEL, flowStep, formatMoney } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { TrackLive } from "./TrackLive";
import { InstallCard, NotifyConsent } from "../../CustomerApp";
import { OrderStage } from "../../OrderStage";
import { LangSwitch } from "../../lang";
import { getI18n } from "@/lib/i18n/server";
import { orderPics } from "@/lib/stock";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t("حالة طلبك"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

const when = (iso: string, locale: string) =>
  new Date(iso).toLocaleString(locale, { timeZone: SHOP_TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, { t, locale }] = await Promise.all([params, getI18n()]);
  const o = await orderByToken(token).catch(() => null);
  if (!o) {
    return (
      <main className="track-page">
        <div className="track-top">
        <a href="/" className="track-brand">
          <span className="track-logo">PRO MAX</span>
        </a>
        <LangSwitch />
        </div>
        <section className="track-card">
          <h1>{t("لم نجد هذا الطلب")}</h1>
          <p className="track-muted">{t("الرابط غير صحيح أو انتهت صلاحيته. يمكنك البحث برقم الهاتف الذي طلبت به.")}</p>
          <a href="/track" className="btn btn-primary btn-block">
            {t("البحث عن طلبي")}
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
      <div className="track-top">
      <a href="/" className="track-brand" aria-label={t("العودة للمتجر")}>
        <span className="track-logo">PRO MAX</span>
      </a>
      <LangSwitch />
      </div>

      <section className={`track-card track-hero st-${o.status}`}>
        <OrderStage pics={pics} size="lg" live={!["delivered", "cancelled", "failed"].includes(o.status)} />
        <p className="track-eyebrow">
          {t("طلب")}{" "}<bdi dir="ltr">{o.ref}</bdi>
        </p>
        <h1>{t(STATUS_LABEL[o.status])}</h1>
        <span className={`track-status st-${o.status}`}>{t(updates[0]?.publicText.split("\n")[0] || STATUS_LABEL[o.status])}</span>

        {o.status !== "cancelled" && (
          <div
            className={`road road-${o.status}`}
            style={{ ["--p" as string]: String(step / (STATUS_FLOW.length - 1)), ["--steps" as string]: String(step) }}
            role="group"
            aria-label={t("مراحل الطلب")}
          >
            <div className="road-line" aria-hidden>
              <span className="road-fill" />
            </div>
            <span className="road-truck" aria-hidden>
              <span className="rt-puff" />
              <span className="rt-puff p2" />
              <svg viewBox="0 0 64 40" width="54" height="34">
                <rect x="23" y="5" width="38" height="23" rx="4" className="tk-box" />
                <rect x="27" y="11" width="30" height="3" rx="1.5" className="tk-stripe" />
                <path d="M23 11H13.5c-1 0-1.9.5-2.4 1.3L5.6 20c-.4.5-.6 1.2-.6 1.9V28h18z" className="tk-cab" />
                <path d="M21 14h-6.4c-.6 0-1.1.3-1.4.8l-3.6 5.4H21z" className="tk-glass" />
                <rect x="3" y="26" width="59" height="3" rx="1.5" className="tk-base" />
                <g className="tk-wheel" style={{ transformOrigin: "15px 31px" }}>
                  <circle cx="15" cy="31" r="5.5" />
                  <path d="M15 26.5v9M10.5 31h9" />
                </g>
                <g className="tk-wheel" style={{ transformOrigin: "49px 31px" }}>
                  <circle cx="49" cy="31" r="5.5" />
                  <path d="M49 26.5v9M44.5 31h9" />
                </g>
              </svg>
              {o.status === "delivered" && <span className="rt-flag">✓</span>}
              {side && <span className="rt-flag rt-warn">!</span>}
            </span>
            <ol className="track-steps road-stops">
              {STATUS_FLOW.map((s, i) => (
                <li
                  key={s}
                  style={{ ["--i" as string]: String(i) }}
                  className={`${i < step ? "done" : ""}${i === step ? " now" : ""}${side && i === step ? ` side-${o.status}` : ""}`}
                  aria-current={i === step ? "step" : undefined}
                >
                  <span className="ts-dot" aria-hidden />
                  <span>{side && i === step ? t(STATUS_LABEL[o.status]) : t(STATUS_LABEL[s])}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <TrackLive token={token} version={version} vapidKey={key} orderRef={o.ref} />
        {short && <ShortLink code={short} />}
      </section>

      <InstallCard />
      {key && <NotifyConsent vapidKey={key} token={token} />}

      <section className="track-card">
        <h2>{t("تفاصيل الطلب")}</h2>
        <dl className="track-dl">
          <dt>{t("المنتج")}</dt>
          <dd dir="auto">{t(o.productName)}</dd>
          {o.color && o.color !== "—" && (
            <>
              <dt>{t("اللون")}</dt>
              <dd dir="auto">{t(o.color)}</dd>
            </>
          )}
          <dt>{t("الكمية")}</dt>
          <dd>{o.quantity}</dd>
          <dt>{t("العنوان")}</dt>
          <dd dir="auto">{[o.area, o.address].filter(Boolean).join(" · ")}</dd>
          <dt>{t("الدفع")}</dt>
          <dd>{t("نقداً عند الاستلام")}</dd>
          <dt>{t("المبلغ")}</dt>
          <dd className="track-total">{formatMoney(o.totalCents, o.currency, locale)}</dd>
        </dl>
      </section>

      <section className="track-card">
        <h2>{t("الإشعارات")}</h2>
        {updates.length === 0 ? (
          <p className="track-muted">{t("ستظهر هنا كل التحديثات على طلبك.")}</p>
        ) : (
          <ol className="track-feed">
            {updates.map((e) => (
              <li key={e.id} className={`tf-${e.kind}`}>
                <time dateTime={e.at}>{when(e.at, locale)}</time>
                <p dir="auto">{t(e.publicText)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <a href="/" className="btn btn-ghost track-back">
        {t("العودة للمتجر")}
      </a>
    </main>
  );
}
