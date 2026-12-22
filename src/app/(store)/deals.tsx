"use client";
/* eslint-disable @next/next/no-img-element */
// «عروض اليوم» on the home page, right under the pinned header (person 2026-12-17).
// A light swipe row (no 3D, no tilt) so the home page stays smooth on phones.
import { useEffect, useState } from "react";
import { chooseItem } from "./shop";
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
  // the best one leads in a wide card; the rest follow in the swipe row (person 2026-12-22)
  const lead = deals[0] ?? null;
  const top = lead ? null : [...cards].sort((a, b) => (b.off ?? 0) - (a.off ?? 0))[0];
  const rest = cards.filter((c) => c !== top);
  const orderDeal = (d: DealView) => {
    if (d.kind === "bundle") chooseItem("bundle");
    else {
      chooseItem("salad");
      chooseOffer(d.key);
    }
    openCheckout();
  };
  const orderItem = (it: CatalogItem) => {
    chooseItem(it.key);
    openCheckout();
  };
  return (
    <section className="deals" aria-labelledby="deals-title">
      <div className="deals-head">
        <h2 id="deals-title">عروض اليوم</h2>
        <small>الدفع عند الاستلام · شامل التوصيل</small>
      </div>

      <article className="deal-lead" data-reveal>
        <span className="dd-ray" aria-hidden />
        <span className={`dd-pics${lead && lead.imgs.length > 1 ? " is-duo" : ""}${top && !top.cut ? " is-photo" : ""}`} aria-hidden>
          {lead
            ? lead.imgs.map((m, i) => <img key={i} src={m.src} alt="" width={m.w} height={m.h} loading="lazy" decoding="async" />)
            : top && <img src={top.img} alt="" width={top.imageSize?.[0]} height={top.imageSize?.[1]} loading="lazy" decoding="async" />}
        </span>
        <div className="dd-copy">
          {(lead?.badge || top) && <span className="dd-badge">{lead ? lead.badge : top!.off ? <>خصم <bdi dir="ltr">{top!.off}%</bdi></> : top!.badge}</span>}
          <h3>{lead ? lead.title : top!.name}</h3>
          <p className="dd-price">
            <b>{lead ? lead.price : top!.price}</b>
            {(lead?.was || top?.was) && <s>{lead?.was || top?.was}</s>}
          </p>
          {lead && lead.endsAt > 0 && <Ends to={lead.endsAt} />}
          <button type="button" className="btn btn-primary" onClick={() => (lead ? orderDeal(lead) : top!.open ? orderItem(top!) : openProduct(top!.key))}>
            اطلب العرض
          </button>
        </div>
      </article>

      {(deals.length > 1 || rest.length > 0) && (
        <ul className="deals-row">
          {deals.slice(1).map((d) => (
            <li key={d.key} className="deal">
              <button type="button" className="dl-tap" onClick={() => orderDeal(d)}>
                <span className="dl-pic dl-pack has-skel" aria-hidden>
                  {d.imgs.map((m, i) => (
                    <SkelImg key={i} src={m.src} alt="" width={m.w} height={m.h} loading="lazy" decoding="async" style={{ "--n": i } as React.CSSProperties} />
                  ))}
                </span>
                {d.badge && <span className="dl-badge">{d.badge}</span>}
                <span className="dl-body">
                  <strong className="dl-name">{d.title}</strong>
                  <span className="dl-price">
                    <b>{d.price}</b>
                    {d.was && <s>{d.was}</s>}
                  </span>
                  {d.endsAt > 0 && <Ends to={d.endsAt} />}
                </span>
              </button>
            </li>
          ))}
          {rest.map((it) => (
            <li key={it.key} className="deal">
              <button type="button" className="dl-tap" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={`تفاصيل ${it.name}`}>
                <span className={`dl-pic has-skel${it.cut ? "" : " is-photo"}`} aria-hidden>
                  <SkelImg src={it.img} alt="" width={it.imageSize?.[0]} height={it.imageSize?.[1]} loading="lazy" decoding="async" />
                </span>
                {it.off ? (
                  <span className="dl-badge">
                    خصم <bdi dir="ltr">{it.off}%</bdi>
                  </span>
                ) : null}
                <span className="dl-body">
                  <strong className="dl-name">{it.name}</strong>
                  <span className="dl-price">
                    <b>{it.price}</b>
                    {it.was && <s>{it.was}</s>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
