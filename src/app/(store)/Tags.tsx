"use client";

import { Countdown } from "./Countdown";
import { FlameIcon } from "./icons";
import { t } from "./lang";

/** What the marks on a product's photo are made from. */
export type Marks = { soldOut: boolean; hot?: boolean; isNew?: boolean; badge: string; off?: number; save?: string; endsAt?: number };

const ClockIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path className="tg-hand" d="M12 7v5l3 2" />
  </svg>
);

/** The state of the product: sold out, how much is saved, or new. A tiny percent is said in money instead. */
export function StateTag({ m }: { m: Marks }) {
  if (m.soldOut) return <span className="tg is-out">{t("نفدت الكمية")}</span>;
  if (m.save) return <span className="tg is-off">{(m.off ?? 0) >= 10 ? t("خصم {0}%", m.off) : t("وفّر {0}", m.save)}</span>;
  return m.isNew ? <span className="tg is-new">{t("جديد")}</span> : null;
}

/** «الأكثر مبيعاً» and the admin's own words («عرض لفترة محدودة»), in full. */
export function PromoTags({ m }: { m: Marks }) {
  if (m.soldOut || (!m.hot && !m.badge && !m.endsAt)) return null;
  return (
    <>
      {m.hot && (
        <span className="tg is-hot">
          <FlameIcon size={14} />
          {t("الأكثر مبيعاً")}
        </span>
      )}
      {m.endsAt ? (
        <span className="tg is-time">
          <ClockIcon />
          <Countdown to={m.endsAt} line />
        </span>
      ) : m.badge && (
        <span className="tg is-time">
          {m.badge === t("عرض لفترة محدودة") && <ClockIcon />}
          {m.badge}
        </span>
      )}
    </>
  );
}
