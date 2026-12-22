"use client";
/* eslint-disable @next/next/no-img-element */
// The store's home (person 2026-12-22, photo style): banner, search, offers, categories, one wide
// picture, then every product. All of it is drawn from what the admin saved.

import { useEffect, useMemo, useState } from "react";
import { Banner } from "./Banner";
import { addToCart, openCart, useFavs } from "./cart";
import { CartCount, CartIcon } from "./cartui";
import { countText, HomeCategories } from "./categories";
import { openCheckout } from "./checkout";
import { InstallCard, useOrderCount } from "./CustomerApp";
import { HomeDeals, type DealView } from "./deals";
import { FlameIcon } from "./icons";
import { InstallSection } from "./install";
import { ServiceJourney } from "./journey";
import { t } from "./lang";
import { PriceDrop } from "./PriceDrop";
import { chooseItem, VIEW_EVENT } from "./shop";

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
  open: boolean;
  soldOut: boolean;
  /** colour added to the cart by default (salad maker), "" for one-model products */
  color: string;
  max: number;
  /** an offer is on: the card orders the offer directly (offers are not in the cart) */
  direct?: boolean;
  /** old price, struck through ("" = none), and the percent saved */
  was?: string;
  off?: number;
  /** the product with the most real orders this week («الأكثر طلباً») */
  hot?: boolean;
  /** added in the last three weeks */
  isNew?: boolean;
  /** category id chosen in the admin ("" = none) */
  cat: string;
  /** shown in the big banner, and the words it gets there */
  banner: boolean;
  phrase: string;
  /** what the search also finds it by: its Arabic name and text, whatever the language */
  find: string;
};

export type CategoryView = { id: string; name: string; icon: string };
export type PromoView = { img: string; w: number; h: number; title: string; line: string; to: string };

const OPEN_EVENT = "promax:open-product";

/**
 * Open a product page (handled by ProductPages). With `from` (the tapped photo), that photo grows
 * into the product page's big picture during the page change (person 2026-12-17).
 */
export function openProduct(key: string, from?: Element | null) {
  if (from instanceof HTMLElement && from.offsetParent) {
    from.style.viewTransitionName = "pm-pic";
    document.documentElement.dataset.morph = "1";
  }
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: key }));
}
export function onOpenProduct(fn: (key: string) => void) {
  const h = (e: Event) => fn(String((e as CustomEvent).detail));
  window.addEventListener(OPEN_EVENT, h);
  return () => window.removeEventListener(OPEN_EVENT, h);
}

const FAV_VIEW = "promax:fav-view";

export function orderNow(key: string) {
  chooseItem(key);
  openCheckout();
}

/** Arabic is typed in many ways (أ/ا, ة/ه, ى/ي, with or without marks): all of them find the product. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u064b-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function Tag({ it }: { it: CatalogItem }) {
  // one tag per card, the most important one
  if (it.soldOut) return <span className="pc-tag is-out">{t("نفدت الكمية")}</span>;
  if (it.hot)
    return (
      <span className="pc-tag is-hot">
        <FlameIcon size={12} /> {t("الأكثر طلباً")}
      </span>
    );
  if (it.off) return <span className="pc-tag">{t("خصم {0}%", it.off)}</span>;
  if (it.isNew) return <span className="pc-tag is-new">{t("جديد")}</span>;
  return it.badge ? <span className="pc-tag is-soft">{it.badge}</span> : null;
}

/** One product: its photo, name and price, and one round button that puts it in the cart. */
function Card({ it, i, fav, onFav }: { it: CatalogItem; i: number; fav: boolean; onFav: () => void }) {
  const [added, setAdded] = useState(false);
  return (
    <li className={`pc${it.soldOut ? " is-out" : ""}`} style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
      <button type="button" className={`pc-pic${it.cut ? " is-cut" : ""}`} onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={t("تفاصيل {0}", it.name)}>
        <img src={it.img} alt="" width={it.imageSize[0]} height={it.imageSize[1]} loading="lazy" decoding="async" />
      </button>
      <Tag it={it} />
      <button type="button" className={`pc-heart${fav ? " on" : ""}`} onClick={onFav} aria-pressed={fav} aria-label={fav ? t("إزالة من المفضلة") : t("أضف إلى المفضلة")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
      </button>
      <h3>
        <button type="button" onClick={(e) => openProduct(it.key, e.currentTarget.closest("li")?.querySelector(".pc-pic img"))}>
          {it.name}
        </button>
      </h3>
      <div className="pc-foot">
        <p>
          {it.price ? <b><PriceDrop text={it.price} was={it.was} /></b> : <small>{t("السعر يُعلن قريباً")}</small>}
          {it.was && it.price ? <s>{it.was}</s> : null}
        </p>
        {it.open && !it.soldOut && (
          <button
            type="button"
            className={`pc-add${added ? " is-done" : ""}`}
            aria-label={it.direct ? t("اطلب العرض") : t("أضف {0} إلى السلة", it.name)}
            onClick={(e) => {
              if (it.direct) return orderNow(it.key);
              addToCart(it.key, it.color, 1, it.max, e.currentTarget.closest("li")!.querySelector(".pc-pic")!.getBoundingClientRect());
              setAdded(true);
              setTimeout(() => setAdded(false), 1400);
            }}
          >
            {added ? (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            )}
          </button>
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
    <section className="rs" aria-labelledby="rs-title">
      <header className="sec-head">
        <h2 id="rs-title">{t("شوهد مؤخراً")}</h2>
      </header>
      <ul>
        {list.map((it) => (
          <li key={it.key}>
            <button type="button" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))}>
              <span className={`rs-pic${it.cut ? " is-cut" : ""}`}>
                <img src={it.img} alt="" width={it.imageSize[0]} height={it.imageSize[1]} loading="lazy" decoding="async" />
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

export function Catalog({ items, deals = [], cats = [], promo, cat = "" }: { items: CatalogItem[]; deals?: DealView[]; cats?: CategoryView[]; promo?: PromoView | null; /** the category a link opened (?cat=) */ cat?: string }) {
  const [sort, setSort] = useState<"default" | "low" | "high">("default");
  const [favs, toggleFav] = useFavs();
  // "all", "offers", "fav" or a category id
  const [pick, setPick] = useState(cat || "all");
  const [q, setQ] = useState("");
  // the most a customer wants to pay; 0 = any price
  const [max, setMax] = useState(0);
  const amounts = items.map((i) => i.amount).filter(Boolean);
  const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
  const toGrid = (smooth = true) => setTimeout(() => document.querySelector(".pl-head")?.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" }), 60);
  /** The address follows the category, so it can be copied and sent. */
  const choose = (id: string) => {
    setPick(id);
    const u = new URL(location.href);
    if (cats.some((c) => c.id === id)) u.searchParams.set("cat", id);
    else u.searchParams.delete("cat");
    history.replaceState(history.state, "", u);
  };
  useEffect(() => {
    if (cat) toGrid(false);
    const on = () => {
      setQ("");
      setPick("fav");
      toGrid();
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
    if (sort === "default") return list;
    return [...list].sort((a, b) => {
      // products without a price go last
      if (!a.amount !== !b.amount) return a.amount ? -1 : 1;
      return sort === "low" ? a.amount - b.amount : b.amount - a.amount;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, sort, pick, favs, q, max]);
  const searching = words.length > 0;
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
      <Banner items={items} />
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
            <HomeDeals items={items} deals={deals} />
            <HomeCategories cats={used} items={items} onPick={(id) => (choose(id), toGrid())} />
            {promo && (
              <button type="button" className="pb" onClick={(e) => openPromo(promo.to, e.currentTarget.querySelector("img"))}>
                <img src={promo.img} alt="" width={promo.w} height={promo.h} loading="lazy" decoding="async" />
                <span>
                  {promo.title && <b>{promo.title}</b>}
                  {promo.line && <small>{promo.line}</small>}
                </span>
              </button>
            )}
          </>
        )}

        <section className="pl" aria-labelledby="pl-title">
          <div className="pl-head">
            <h2 id="pl-title">{title}</h2>
            <small role="status">{shown.length ? countText(shown.length) : ""}</small>
            <label className="pl-sort">
              <span className="sr-only">{t("الترتيب")}</span>
              <select name="catalog-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="default">{t("الترتيب")}</option>
                <option value="low">{t("السعر: الأقل أولاً")}</option>
                <option value="high">{t("السعر: الأعلى أولاً")}</option>
              </select>
            </label>
          </div>
          {!searching && (
            <div className="pl-chips" role="group" aria-label={t("تصفية المنتجات")}>
              {chip("all", t("الكل"))}
              {items.some(onOffer) && chip("offers", t("العروض"))}
              {used.map((c) => chip(c.id, c.name))}
              {chip("fav", <>{t("المفضلة")}{favs.length ? <i>{favs.length}</i> : null}</>)}
            </div>
          )}
          {amounts.length > 4 && high > low && (
            <label className="pl-max">
              <span>{max ? <>{t("السعر حتى")} <b dir="ltr">{max} ₪</b></> : t("كل الأسعار")}</span>
              <input type="range" min={Math.ceil(low / 10) * 10} max={Math.ceil(high / 10) * 10} step={10} value={max || Math.ceil(high / 10) * 10} onChange={(e) => setMax(Number(e.target.value) >= high ? 0 : Number(e.target.value))} aria-label={t("أعلى سعر")} />
            </label>
          )}
          {shown.length ? (
            <ul className="pl-grid" key={searching ? "q" : pick}>
              {shown.map((it, i) => (
                <Card key={it.key} it={it} i={i} fav={favs.includes(it.key)} onFav={() => toggleFav(it.key)} />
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

/** App-style bar at the bottom of the phone screen: home, favourites, cart, my orders, delivery. */
export function AppBar() {
  const [view, setView] = useState("home");
  const n = useOrderCount();
  useEffect(() => {
    const h = (e: Event) => setView(String((e as CustomEvent).detail));
    window.addEventListener(VIEW_EVENT, h);
    return () => window.removeEventListener(VIEW_EVENT, h);
  }, []);
  const home = () => {
    openProduct("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const favs = () => {
    openProduct("home");
    setTimeout(() => window.dispatchEvent(new Event(FAV_VIEW)), 30);
  };
  return (
    <nav className="app-bar" aria-label={t("التنقل")}>
      <button type="button" className={view === "home" ? "on" : ""} onClick={home} aria-current={view === "home" ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z" />
        </svg>
        <span>{t("الرئيسية")}</span>
      </button>
      <button type="button" onClick={favs}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
        <span>{t("المفضلة")}</span>
      </button>
      <button type="button" className="ab-order" onClick={openCart}>
        <span className="ab-fab" data-cart-target>
          <CartIcon size={25} />
          <CartCount className="ab-cart-count" />
        </span>
        <span>{t("سلتي")}</span>
      </button>
      <a href="/track">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5z" />
          <path d="M3 8.5 12 14l9-5.5M12 14v7" />
        </svg>
        <span>{n ? t("طلباتي") : t("تتبّع")}</span>
        {n > 0 && <span className="mo-count ab-count">{n}</span>}
      </a>
      <button type="button" className={view !== "home" ? "on" : ""} onClick={() => {
        openProduct("home");
        setTimeout(() => document.querySelector(".pl-head")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
        <span>{t("المنتجات")}</span>
      </button>
    </nav>
  );
}
