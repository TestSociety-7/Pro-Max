"use client";
/* eslint-disable @next/next/no-img-element */
// «عروض اليوم» on the home page, right under the pinned header (person 2026-12-17).
// A light swipe row (no 3D, no tilt) so the home page stays smooth on phones.
import { useEffect, useState } from "react";
import { chooseItem } from "./rack";
import { chooseOffer } from "./offers";
import { openCheckout } from "./checkout";
import { openProduct, type CatalogItem } from "./catalog";
import { SkelImg } from "./SkelImg";

/** An offer or the bundle, shown next to the discounted products. */
export type DealView = {
  key: string;
  kind: "offer" | "bundle";
  title: string;
  price: string;
  was: string;
  badge: string;
  imgs: { src: string; w: number; h: number }[];
  endsAt: number;
};

function Ends({ to }: { to: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (now === null || to <= now) return null;
  const left = to - now;
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left / 3_600_000) % 24);
  return <span className="dl-ends">{d > 0 ? `ينتهي خلال ${d} يوم و ${h} ساعة` : `ينتهي خلال ${h} ساعة`}</span>;
}

export function HomeDeals({ items, deals }: { items: CatalogItem[]; deals: DealView[] }) {
  // products with an old price come first; when none has one, the limited-time products are shown
  const discounted = items.filter((i) => i.was && i.price && !i.soldOut);
  const cards = discounted.length ? discounted : items.filter((i) => i.badge && i.price && !i.soldOut);
  if (!cards.length && !deals.length) return null;
  return (
    <section className="deals" aria-labelledby="deals-title">
      <div className="deals-head">
        <h2 id="deals-title">
          <span className="dl-flame" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M12 3c1 3.5 5 5.6 5 10a5 5 0 0 1-10 0c0-2 1-3.4 2-4.4.2 1.6 1 2.6 2 2.9C10.4 9 11 6 12 3z" />
            </svg>
          </span>
          عروض اليوم
        </h2>
        <small>الدفع عند الاستلام · شامل التوصيل</small>
      </div>
      <ul className="deals-row">
        {deals.map((d) => (
          <li key={d.key} className="deal deal-pack">
            <button
              type="button"
              className="dl-tap"
              onClick={() => {
                if (d.kind === "bundle") chooseItem("bundle");
                else {
                  chooseItem("salad");
                  chooseOffer(d.key);
                }
                openCheckout();
              }}
            >
              <span className="dl-pic dl-pack has-skel" aria-hidden>
                {d.imgs.map((m, i) => (
                  <SkelImg key={i} src={m.src} alt="" width={m.w} height={m.h} loading="lazy" decoding="async" style={{ "--n": i } as React.CSSProperties} />
                ))}
              </span>
              {d.badge && <span className="dl-badge">{d.badge}</span>}
              <span className="dl-body">
                <strong className="dl-name">{d.title}</strong>
                <span className="dl-price">
                  {d.was && <s>{d.was}</s>}
                  <b>{d.price}</b>
                </span>
                {d.endsAt > 0 && <Ends to={d.endsAt} />}
                <span className="btn btn-primary dl-go">اطلب العرض</span>
              </span>
            </button>
          </li>
        ))}
        {cards.map((it) => (
          <li key={it.key} className="deal">
            <button type="button" className="dl-tap" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={`تفاصيل ${it.name}`}>
              <span className={`dl-pic has-skel${it.cut ? "" : " is-photo"}`} aria-hidden>
                <SkelImg src={it.img} alt="" width={it.imageSize?.[0]} height={it.imageSize?.[1]} loading="lazy" decoding="async" />
              </span>
              {it.off ? <span className="dl-badge dl-off">-{it.off}%</span> : it.badge ? <span className="dl-badge">{it.badge}</span> : null}
              <span className="dl-body">
                <strong className="dl-name">{it.name}</strong>
                <span className="dl-price">
                  {it.was && <s>{it.was}</s>}
                  <b>{it.price}</b>
                </span>
              </span>
            </button>
            {it.open && (
              <button
                type="button"
                className="btn btn-primary dl-go dl-order"
                onClick={() => {
                  chooseItem(it.direct ? "salad" : it.key);
                  openCheckout();
                }}
              >
                اطلب الآن
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
