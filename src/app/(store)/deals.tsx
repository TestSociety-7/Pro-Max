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
  /** the holiday picture: the offer gets a wide card of its own above the row */
  scene: { src: string; w: number; h: number } | null;
  endsAt: number;
};

type Coupon = { key: string; name: string; price: string; was: string; save: string; tag: string; imgs: DealView["imgs"]; endsAt: number; cut: boolean; open: (img: Element | null) => void; order: (() => void) | null };

export function HomeDeals({ holiday, items, deals, onAll }: { /** the running holiday's title, "" = none */ holiday: string; items: CatalogItem[]; deals: DealView[]; onAll?: () => void }) {
  // products with an old price; when none has one, the limited-time products are shown
  const off = items.filter((i) => i.was && i.price && !i.soldOut && !i.direct).sort((a, b) => Number(!!b.endsAt) - Number(!!a.endsAt) || (b.off ?? 0) - (a.off ?? 0));
  // during a holiday the row is the holiday's own products
  const festive = off.filter((i) => i.holiday);
  const cards = festive.length ? festive : off.length ? off : items.filter((i) => i.badge && i.price && !i.soldOut);
  const coupon = (d: DealView): Coupon => {
      const order = () => {
        chooseItem(d.kind === "bundle" ? "bundle" : "salad");
        if (d.kind === "offer") chooseOffer(d.key);
        openCheckout();
      };
      return { key: `d-${d.key}`, name: d.title, price: d.price, was: d.was, save: d.save, tag: d.badge, imgs: d.imgs, endsAt: d.endsAt, cut: false, open: order, order };
  };
  const scenes = deals.flatMap((d) => (d.scene ? [{ ...coupon(d), scene: d.scene }] : []));
  const list: Coupon[] = [
    ...deals.filter((d) => !d.scene).map(coupon),
    ...cards.map((i) => ({
      key: i.key,
      name: i.name,
      price: i.price,
      was: i.was ?? "",
      save: i.holiday ? (i.save ?? "") : "",
      tag: i.holiday || !i.off || !i.save ? i.badge : i.off >= 10 ? t("خصم {0}%", i.off) : t("وفّر {0}", i.save),
      imgs: [{ src: i.img, w: i.imageSize[0], h: i.imageSize[1] }],
      endsAt: i.endsAt ?? 0,
      cut: i.cut,
      open: (img: Element | null) => openProduct(i.key, img),
      order: i.open ? () => orderNow(i.key) : null,
    })),
  ];
  if (!list.length && !scenes.length) return null;
  return (
    <section className="tk" data-reveal aria-labelledby="tk-title">
      <header className="sec-head">
        <h2 id="tk-title">{festive.length ? holiday : t("عروض اليوم")}</h2>
        {!festive.length && <small>{t("شامل التوصيل")}</small>}
        {onAll && list.length > 1 && (
          <button type="button" onClick={onAll}>
            {t("عرض الكل")}
          </button>
        )}
      </header>
      {scenes.map((c) => (
        <article key={c.key} className="tk-scene">
          <button type="button" className="tk-view" onClick={() => c.open(null)} aria-label={t("اطلب العرض")}>
            <img src={c.scene.src} alt="" width={c.scene.w} height={c.scene.h} loading="lazy" decoding="async" />
          </button>
          <div className="tk-body">
            {c.tag && <span className="tk-tag">{c.tag}</span>}
            <h3>{c.name}</h3>
            <p>
              <Price text={c.price} was={c.was} />
              <small>{t("شامل التوصيل")}</small>
              {c.save && <em>{t("وفّر {0}", c.save)}</em>}
            </p>
            {c.endsAt > 0 && <Countdown to={c.endsAt} />}
            <button type="button" className="tk-go" onClick={() => c.open(null)}>
              {t("اطلب العرض")}
            </button>
          </div>
        </article>
      ))}
      {list.length > 0 && <ul className={list.length === 1 ? "tk-row is-one" : "tk-row"}>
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
      </ul>}
    </section>
  );
}
