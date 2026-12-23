"use client";
/* eslint-disable @next/next/no-img-element */
// «عروض اليوم»: every offer and every discounted product as a coupon, in one row (person 2026-12-22).
import { orderNow, type CatalogItem } from "./catalog";
import { openCheckout } from "./checkout";
import { Countdown } from "./Countdown";
import { t } from "./lang";
import { chooseOffer } from "./offers";
import { chooseItem, openProduct } from "./open";
import { Price } from "./Price";
import { Photo } from "./Photo";

/** An offer or the bundle, shown next to the discounted products. */
export type DealView = {
  key: string;
  kind: "offer" | "bundle";
  title: string;
  price: string;
  was: string;
  save: string;
  badge: string;
  imgs: { src: string; w: number; h: number }[];
  endsAt: number;
};

type Coupon = { key: string; name: string; price: string; was: string; save: string; tag: string; imgs: DealView["imgs"]; endsAt: number; cut: boolean; open: (img: Element | null) => void; order: (() => void) | null };

export function HomeDeals({ items, deals, onAll }: { items: CatalogItem[]; deals: DealView[]; onAll?: () => void }) {
  // products with an old price; when none has one, the limited-time products are shown
  const off = items.filter((i) => i.was && i.price && !i.soldOut && !i.direct).sort((a, b) => Number(!!b.endsAt) - Number(!!a.endsAt) || (b.off ?? 0) - (a.off ?? 0));
  const cards = off.length ? off : items.filter((i) => i.badge && i.price && !i.soldOut);
  const list: Coupon[] = [
    ...deals.map((d) => {
      const order = () => {
        chooseItem(d.kind === "bundle" ? "bundle" : "salad");
        if (d.kind === "offer") chooseOffer(d.key);
        openCheckout();
      };
      return { key: `d-${d.key}`, name: d.title, price: d.price, was: d.was, save: d.save, tag: d.badge, imgs: d.imgs, endsAt: d.endsAt, cut: false, open: order, order };
    }),
    ...cards.map((i) => ({
      key: i.key,
      name: i.name,
      price: i.price,
      was: i.was ?? "",
      save: "",
      tag: !i.off || !i.save ? i.badge : i.off >= 10 ? t("خصم {0}%", i.off) : t("وفّر {0}", i.save),
      imgs: [{ src: i.img, w: i.imageSize[0], h: i.imageSize[1] }],
      endsAt: i.endsAt ?? 0,
      cut: i.cut,
      open: (img: Element | null) => openProduct(i.key, img),
      order: i.open ? () => orderNow(i.key) : null,
    })),
  ];
  if (!list.length) return null;
  return (
    <section className="tk" data-reveal aria-labelledby="tk-title">
      <header className="sec-head">
        <h2 id="tk-title">{t("عروض اليوم")}</h2>
        <small>{t("شامل التوصيل")}</small>
        {onAll && list.length > 1 && (
          <button type="button" onClick={onAll}>
            {t("عرض الكل")}
          </button>
        )}
      </header>
      <ul className={list.length === 1 ? "tk-row is-one" : "tk-row"}>
        {list.map((c) => (
          <li key={c.key} className="tk-card">
            <button type="button" className={`tk-pics n${c.imgs.length}${c.cut ? " is-cut" : ""}`} onClick={(e) => c.open(e.currentTarget.querySelector("img"))} aria-label={t("تفاصيل {0}", c.name)}>
              {c.imgs.map((m) => (
                <Photo key={m.src} src={m.src} w={m.w} h={m.h} frame={c.imgs.length > 1 ? 0.95 : 0.48} cut={c.cut} />
              ))}
            </button>
            <div className="tk-body">
              {c.tag && <span className="tk-tag">{c.tag}</span>}
              <h3>{c.name}</h3>
              <p>
                <Price text={c.price} was={c.was} />
                {c.save && <em>{t("وفّر {0}", c.save)}</em>}
              </p>
              {c.endsAt > 0 && <Countdown to={c.endsAt} />}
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
