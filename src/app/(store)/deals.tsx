"use client";
/* eslint-disable @next/next/no-img-element */
// «عروض اليوم»: every offer and every discounted product as a coupon, in one row (person 2026-12-22).
import { useEffect, useState } from "react";
import { openProduct, orderNow, type CatalogItem } from "./catalog";
import { openCheckout } from "./checkout";
import { t } from "./lang";
import { chooseOffer } from "./offers";
import { chooseItem } from "./shop";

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
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  if (now === null || to <= now) return null;
  const d = Math.floor((to - now) / 86_400_000);
  const h = Math.floor(((to - now) / 3_600_000) % 24);
  return <small className="tk-ends">{d > 0 ? t("ينتهي خلال {0} يوم و {1} ساعة", d, h) : t("ينتهي خلال {0} ساعة", h)}</small>;
}

type Coupon = { key: string; name: string; price: string; was: string; tag: string; imgs: DealView["imgs"]; endsAt: number; cut: boolean; open: (img: Element | null) => void; order: (() => void) | null };

export function HomeDeals({ items, deals }: { items: CatalogItem[]; deals: DealView[] }) {
  // products with an old price; when none has one, the limited-time products are shown
  const off = items.filter((i) => i.was && i.price && !i.soldOut).sort((a, b) => (b.off ?? 0) - (a.off ?? 0));
  const cards = off.length ? off : items.filter((i) => i.badge && i.price && !i.soldOut);
  const list: Coupon[] = [
    ...deals.map((d) => {
      const order = () => {
        chooseItem(d.kind === "bundle" ? "bundle" : "salad");
        if (d.kind === "offer") chooseOffer(d.key);
        openCheckout();
      };
      return { key: `d-${d.key}`, name: d.title, price: d.price, was: d.was, tag: d.badge, imgs: d.imgs, endsAt: d.endsAt, cut: false, open: order, order };
    }),
    ...cards.map((i) => ({
      key: i.key,
      name: i.name,
      price: i.price,
      was: i.was ?? "",
      tag: i.off ? t("خصم {0}%", i.off) : i.badge,
      imgs: [{ src: i.img, w: i.imageSize[0], h: i.imageSize[1] }],
      endsAt: 0,
      cut: i.cut,
      open: (img: Element | null) => openProduct(i.key, img),
      order: i.open ? () => orderNow(i.key) : null,
    })),
  ];
  if (!list.length) return null;
  return (
    <section className="tk" aria-labelledby="tk-title">
      <header className="sec-head">
        <h2 id="tk-title">{t("عروض اليوم")}</h2>
        <small>{t("شامل التوصيل")}</small>
      </header>
      <ul className={list.length === 1 ? "tk-row is-one" : "tk-row"}>
        {list.map((c) => (
          <li key={c.key} className="tk-card">
            <button type="button" className={`tk-pics n${c.imgs.length}${c.cut ? " is-cut" : ""}`} onClick={(e) => c.open(e.currentTarget.querySelector("img"))} aria-label={t("تفاصيل {0}", c.name)}>
              {c.imgs.map((m) => (
                <img key={m.src} src={m.src} alt="" width={m.w} height={m.h} loading="lazy" decoding="async" />
              ))}
            </button>
            <div className="tk-body">
              {c.tag && <span className="tk-tag">{c.tag}</span>}
              <h3>{c.name}</h3>
              <p>
                <b>{c.price}</b>
                {c.was && <s>{c.was}</s>}
              </p>
              {c.endsAt > 0 && <Ends to={c.endsAt} />}
              <button type="button" className="tk-go" onClick={(e) => (c.order ? c.order() : c.open(e.currentTarget.closest("li")!.querySelector("img")))}>
                {c.order ? t("اطلب العرض") : t("التفاصيل")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
