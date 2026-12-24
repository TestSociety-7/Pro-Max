"use client";
/* eslint-disable @next/next/no-img-element */
// The store's home (person 2026-12-22, photo style): banner, search, offers, categories, one wide
// picture, then every product. All of it is drawn from what the admin saved.

import { useEffect, useMemo, useState } from "react";
import { Banner } from "./Banner";
import { useBarLink } from "./appbar";
import { plain } from "@/lib/plain";
import { addToCart, stepCart, useCart, useFavs } from "./cart";
import { CartIcon } from "./cartui";
import { countText, HomeCategories } from "./categories";
import { openCheckout } from "./checkout";
import { InstallCard } from "./CustomerApp";
import { HomeDeals, type DealView } from "./deals";
import { VanIcon } from "./icons";
import { InstallSection } from "./install";
import { ServiceJourney } from "./journey";
import { Perks } from "./perks";
import { SeasonCard, SeasonSky } from "./season";
import type { Season } from "@/lib/season";
import { t } from "./lang";
import { chooseItem, FAV_VIEW, openProduct, TAB_EVENT, toGrid } from "./open";
import { Photo } from "./Photo";
import { Price } from "./Price";
import { PromoTags, StateTag } from "./Tags";

export type CatalogItem = {
  key: string;
  name: string;
  /** short line under the name (search looks in it) */
  line: string;
  price: string;
  /** price as a number, for sorting (0 = not set) */
  amount: number;
  badge: string;
  /** small photo for cards, large one for the banner */
  img: string;
  full: string;
  imageSize: readonly [number, number];
  /** background-free photo (stands on a plain surface) or a normal photo (fills the card) */
  cut: boolean;
  /** delivery is in the price */
  free: boolean;
  open: boolean;
  soldOut: boolean;
  /** colour added to the cart by default (salad maker), "" for one-model products */
  color: string;
  max: number;
  /** an offer is on: the card orders the offer directly (offers are not in the cart) */
  direct?: boolean;
  /** old price, struck through ("" = none), the percent and the money saved */
  was?: string;
  off?: number;
  save?: string;
  /** when the price goes back (ms), 0 = no end */
  endsAt?: number;
  /** the product with the most real orders this week («الأكثر مبيعاً») */
  hot?: boolean;
  /** its price now is the holiday's («عروض الأعياد») */
  holiday?: boolean;
  /** added in the last three weeks */
  isNew?: boolean;
  /** category id chosen in the admin ("" = none) */
  cat: string;
  /** shown in the big banner, and the words it gets there */
  banner: boolean;
  bannerAt: number;
  /** the admin's own photo for the banner; null = the product's main photo */
  bannerPic: { full: string; w: number; h: number } | null;
  phrase: string;
  /** what the search also finds it by: its Arabic name and text, whatever the language */
  find: string;
};

export type CategoryView = { id: string; name: string; icon: string };
export type PromoView = { img: string; w: number; h: number; title: string; line: string; to: string };

export function orderNow(key: string) {
  chooseItem(key);
  openCheckout();
}

/** One product: photo, name, price, then «اطلب» at once or + into the cart, which becomes − n + on the card. */
function Card({ it, i, fav, qty, onFav }: { it: CatalogItem; i: number; fav: boolean; /** how many are in the cart */ qty: number; onFav: () => void }) {
  return (
    <li className={`pc${it.soldOut ? " is-out" : ""}`} data-reveal style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
      <div className="pc-top">
        <button type="button" className={`pc-pic${it.cut ? " is-cut" : ""}`} onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={t("تفاصيل {0}", it.name)}>
          <Photo src={it.img} w={it.imageSize[0]} h={it.imageSize[1]} frame={0.8} cut={it.cut} />
        </button>
        <span className="pc-state"><StateTag m={it} /></span>
        <span className="pc-promo"><PromoTags m={it} /></span>
        <button type="button" className={`pc-heart${fav ? " on" : ""}`} onClick={onFav} aria-pressed={fav} aria-label={fav ? t("إزالة من المفضلة") : t("أضف إلى المفضلة")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
          </svg>
        </button>
      </div>
      <h3>
        <button type="button" onClick={(e) => openProduct(it.key, e.currentTarget.closest("li")?.querySelector(".pc-pic img"))}>
          {it.name}
        </button>
      </h3>
      <p className="pc-price">{it.price ? <Price text={it.price} was={it.was} /> : <small>{t("السعر يُعلن قريباً")}</small>}</p>
      {it.price && it.free && (
        <p className="pc-free">
          <VanIcon />
          {t("شامل التوصيل")}
        </p>
      )}
      <div className="pc-act">
        {!it.open || it.soldOut ? (
          <button type="button" className="pc-buy is-quiet" onClick={(e) => openProduct(it.key, e.currentTarget.closest("li")?.querySelector(".pc-pic img"))}>
            {t("التفاصيل")}
          </button>
        ) : qty > 0 && !it.direct ? (
          <div className="pc-qty" role="group" aria-label={t("الكمية")}>
            <button type="button" onClick={() => stepCart(it.key, -1, it.max)} aria-label={t("أقل")}>−</button>
            <b aria-live="polite" key={qty}>{qty}</b>
            <button type="button" onClick={() => stepCart(it.key, 1, it.max)} disabled={qty >= it.max} aria-label={t("أكثر")}>+</button>
          </div>
        ) : (
          <>
            <button type="button" className="pc-buy" onClick={() => orderNow(it.key)}>
              {t("اطلب")}
            </button>
            {!it.direct && (
              <button
                type="button"
                className="pc-add"
                aria-label={t("أضف {0} إلى السلة", it.name)}
                onClick={(e) => addToCart(it.key, it.color, 1, it.max, e.currentTarget.closest("li")!.querySelector(".pc-pic")!.getBoundingClientRect())}
              >
                <CartIcon size={20} />
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

/** «شوهد مؤخراً»: the products this phone opened, newest first (kept on the phone only). */
function Seen({ items }: { items: CatalogItem[] }) {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("pm_seen") ?? "[]");
      if (Array.isArray(v)) setKeys(v.filter((x) => typeof x === "string"));
    } catch {}
  }, []);
  const list = keys.map((k) => items.find((i) => i.key === k)).filter((x): x is CatalogItem => !!x);
  if (list.length < 2) return null;
  return (
    <section className="rs" data-reveal aria-labelledby="rs-title">
      <header className="sec-head">
        <h2 id="rs-title">{t("شوهد مؤخراً")}</h2>
      </header>
      <ul>
        {list.map((it) => (
          <li key={it.key}>
            <button type="button" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))}>
              <span className={`rs-pic${it.cut ? " is-cut" : ""}`}>
                <Photo src={it.img} w={it.imageSize[0]} h={it.imageSize[1]} frame={0.8} cut={it.cut} />
              </span>
              <b>{it.name}</b>
              <small>{it.price}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Catalog({ items, deals = [], cats = [], promo, season = null, holiday = "", cat = "" }: { items: CatalogItem[]; deals?: DealView[]; cats?: CategoryView[]; promo?: PromoView | null; season?: Season | null; /** title of the running holiday offers, "" = none */ holiday?: string; /** the category a link opened (?cat=) */ cat?: string }) {
  const [sort, setSort] = useState<"default" | "low" | "high">("default");
  const [favs, toggleFav] = useFavs();
  const cart = useCart();
  useBarLink();
  // "all", "offers", "fav" or a category id
  const [pick, setPick] = useState(cat || "all");
  const [q, setQ] = useState("");
  // the most a customer wants to pay; 0 = any price
  const [max, setMax] = useState(0);
  // the one «تصفية» button opens the order and the price
  const [tools, setTools] = useState(false);
  const amounts = items.map((i) => i.amount).filter(Boolean);
  const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
  /** The address follows the category, so it can be copied and sent. */
  const choose = (id: string) => {
    setPick(id);
    window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: id === "fav" ? "fav" : "all" }));
    const u = new URL(location.href);
    if (cats.some((c) => c.id === id)) u.searchParams.set("cat", id);
    else u.searchParams.delete("cat");
    history.replaceState(history.state, "", u);
  };
  useEffect(() => {
    if (cat) toGrid(false);
    const on = (e: Event) => {
      setQ("");
      const part = (e as CustomEvent).detail ?? "fav";
      choose(part === "home" ? "all" : part);
      if (part !== "home") toGrid();
    };
    window.addEventListener(FAV_VIEW, on);
    return () => window.removeEventListener(FAV_VIEW, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // categories without a visible product are not shown
  const used = useMemo(() => cats.filter((c) => items.some((i) => i.cat === c.id)), [cats, items]);
  const onOffer = (i: CatalogItem) => !i.soldOut && !!(i.off || i.direct);
  const words = plain(q).split(" ").filter(Boolean);
  const shown = useMemo(() => {
    const list = (words.length
      ? items.filter((it) => {
          const text = plain(`${it.name} ${it.line} ${it.find} ${cats.find((c) => c.id === it.cat)?.name ?? ""}`);
          return words.every((w) => text.includes(w) || (w.startsWith("ال") && w.length > 4 && text.includes(w.slice(2))));
        })
      : items.filter((it) => (pick === "all" ? true : pick === "fav" ? favs.includes(it.key) : pick === "offers" ? onOffer(it) : it.cat === pick)))
      .filter((it) => !max || (it.amount > 0 && it.amount <= max));
    // what can be ordered now comes first
    if (sort === "default") return [...list].sort((a, b) => Number(a.soldOut) - Number(b.soldOut));
    return [...list].sort((a, b) => {
      // products without a price go last
      if (!a.amount !== !b.amount) return a.amount ? -1 : 1;
      return sort === "low" ? a.amount - b.amount : b.amount - a.amount;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, sort, pick, favs, q, max]);
  const searching = words.length > 0;
  const filtered = sort !== "default" || max > 0;
  const title = searching ? t("نتائج البحث") : pick === "fav" ? t("المفضلة") : pick === "offers" ? t("العروض") : (used.find((c) => c.id === pick)?.name ?? t("كل المنتجات"));
  const chip = (id: string, label: React.ReactNode) => (
    <button key={id} type="button" aria-pressed={pick === id} onClick={() => choose(id)}>
      {label}
    </button>
  );
  const openPromo = (to: string, img: Element | null) => {
    if (to.startsWith("cat:")) {
      choose(to.slice(4));
      toGrid();
    } else if (to) openProduct(to, img);
    else toGrid();
  };

  return (
    <div className={`hm${searching ? " is-search" : ""}`}>
      <h1 className="sr-only">
        {t("برو ماكس")}: {t("أجهزة المطبخ والبيت")}
      </h1>
      <Banner items={items} />
      {season?.motion && !searching && <SeasonSky kind={season.kind} />}
      <div className="hm-body">
        <form className="fs" role="search" onSubmit={(e) => (e.preventDefault(), (document.activeElement as HTMLElement | null)?.blur())}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ابحث عن منتج")} aria-label={t("ابحث عن منتج")} enterKeyHint="search" autoComplete="off" maxLength={60} />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label={t("مسح البحث")}>
              ×
            </button>
          )}
        </form>
        {!searching && (
          <>
            <HomeCategories cats={used} items={items} onPick={(id) => (choose(id), toGrid())} />
            <Perks />
            {season && <SeasonCard season={season} />}
            <HomeDeals holiday={holiday} items={items} deals={deals} onAll={items.some(onOffer) ? () => (choose("offers"), toGrid()) : undefined} />
            {promo && (
              <button type="button" className={`pb${promo.w < promo.h * 1.6 ? " is-side" : ""}`} data-reveal onClick={(e) => openPromo(promo.to, e.currentTarget.querySelector("img"))}>
                <Photo src={promo.img} w={promo.w} h={promo.h} frame={promo.w < promo.h * 1.6 ? 2 : promo.w / promo.h} />
                <span>
                  {promo.title && <b>{promo.title}</b>}
                  {promo.line && <small>{promo.line}</small>}
                </span>
              </button>
            )}
          </>
        )}

        <section className="pl" aria-labelledby="pl-title">
          <div className="pl-head" data-reveal>
            <h2 id="pl-title">{title}</h2>
            <small role="status">{shown.length ? countText(shown.length) : ""}</small>
            <button type="button" className="pl-tools" aria-expanded={tools} aria-controls="pl-panel" onClick={() => setTools(!tools)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
              {t("تصفية")}
              {filtered && <i aria-hidden />}
            </button>
          </div>
          {!searching && (
            <div className="pl-chips" role="group" aria-label={t("تصفية المنتجات")}>
              {chip("all", t("الكل"))}
              {items.some(onOffer) && chip("offers", t("العروض"))}
              {used.map((c) => chip(c.id, c.name))}
              {chip("fav", <>{t("المفضلة")}{favs.length ? <i>{favs.length}</i> : null}</>)}
            </div>
          )}
          <div className="pl-panel" id="pl-panel" hidden={!tools}>
            <div className="pl-order" role="group" aria-label={t("الترتيب")}>
              {([["default", t("المقترح")], ["low", t("الأقل سعراً")], ["high", t("الأعلى سعراً")]] as const).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>
                  {label}
                </button>
              ))}
            </div>
            {amounts.length > 1 && high > low && (
              <label className="pl-max">
                <span>{max ? <>{t("السعر حتى")} <b dir="ltr">{max} ₪</b></> : t("كل الأسعار")}</span>
                <input type="range" min={Math.ceil(low / 10) * 10} max={Math.ceil(high / 10) * 10} step={10} value={max || Math.ceil(high / 10) * 10} onChange={(e) => setMax(Number(e.target.value) >= high ? 0 : Number(e.target.value))} aria-label={t("أعلى سعر")} />
              </label>
            )}
            {filtered && (
              <button type="button" className="pl-reset" onClick={() => (setSort("default"), setMax(0))}>
                {t("مسح التصفية")}
              </button>
            )}
          </div>
          {shown.length ? (
            <ul className="pl-grid" key={searching ? "q" : pick}>
              {shown.map((it, i) => (
                <Card key={it.key} it={it} i={i} qty={cart.reduce((n, e) => (e.k === it.key ? n + e.q : n), 0)} fav={favs.includes(it.key)} onFav={() => toggleFav(it.key)} />
              ))}
            </ul>
          ) : searching ? (
            <div className="pl-none">
              <p>{t("لا يوجد منتج بهذا الاسم. جرّب كلمة أقصر.")}</p>
              <button type="button" className="btn btn-ghost" onClick={() => (setQ(""), setMax(0))}>
                {t("عرض كل المنتجات")}
              </button>
            </div>
          ) : (
            <p className="pl-none">{pick === "fav" ? t("اضغط القلب على أي منتج ليبقى هنا.") : max ? t("لا يوجد منتج بهذا السعر هنا.") : t("لا توجد منتجات في هذا القسم الآن.")}</p>
          )}
        </section>

        {!searching && (
          <>
            <Seen items={items} />
            <ServiceJourney />
            <InstallSection />
            <InstallCard prompt />
          </>
        )}
      </div>
    </div>
  );
}
