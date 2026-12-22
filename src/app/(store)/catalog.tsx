"use client";
/* eslint-disable @next/next/no-img-element */
// The store's home: every product in one place (search, featured slider, product grid),
// in the store's black / orange style. A card opens the product's own page; «اطلب» goes
// straight to the order form with that product chosen.

import { useEffect, useMemo, useRef, useState } from "react";
import { chooseItem, VIEW_EVENT } from "./shop";
import { openCheckout } from "./checkout";
import { InstallCard, useOrderCount } from "./CustomerApp";
import { HomeCategories } from "./categories";
import { InstallSection } from "./install";
import { ServiceJourney } from "./journey";
import { useTilt } from "./offers";
import { addToCart, openCart, useFavs } from "./cart";
import { CartCount, CartIcon } from "./cartui";
import { HomeHeader } from "./HomeHeader";
import { HomeDeals, type DealView } from "./deals";
import { CategoryIcon, FlameIcon } from "./icons";
import { PriceDrop } from "./PriceDrop";

export type CatalogItem = {
  key: string;
  name: string;
  /** short line under the name */
  line: string;
  price: string;
  /** price as a number, for sorting (0 = not set) */
  amount: number;
  /** "مع التوصيل" etc. */
  note: string;
  badge: string;
  img: string;
  imageSize?: readonly [number, number];
  /** cut-out photo (floats on the pedestal) or a normal photo (fills the card) */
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
  /** category id chosen in the admin ("" = none) */
  cat: string;
  /** shown in the big banner, and the short words it gets there */
  banner: boolean;
  phrase: string;
};

export type CategoryView = { id: string; name: string; icon: string };


const OPEN_EVENT = "promax:open-product";

/** Open a product's own page (handled by ProductPages). */
/**
 * Open a product page. With `from` (the tapped photo), that photo grows into the product
 * page's big picture during the page change (person 2026-12-17).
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

export const FAV_VIEW = "promax:fav-view";

function orderNow(key: string) {
  chooseItem(key);
  openCheckout();
}

function Stage({ item, big = false }: { item: CatalogItem; big?: boolean }) {
  // shimmer until the photo is in (a photo that loaded before the page woke up counts too)
  const img = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (img.current?.complete) setReady(true);
  }, []);
  return (
    <span className={`cat-stage${big ? " is-big" : ""}${item.cut ? "" : " is-photo"}${ready ? " is-ready" : ""}`} aria-hidden>
      <span className="cs-halo" />
      <span className="cs-floor" />
      <span className="cs-skel" />
      <img ref={img} src={item.img} alt="" width={item.imageSize?.[0]} height={item.imageSize?.[1]} loading={big ? "eager" : "lazy"} decoding="async" onLoad={() => setReady(true)} onError={() => setReady(true)} />
    </span>
  );
}

/** One product card: 3D tilt, floating product, heart, «أضف للسلة». */
function Card({ it, i, fav, onFav }: { it: CatalogItem; i: number; fav: boolean; onFav: () => void }) {
  const tilt = useTilt<HTMLLIElement>();
  const [added, setAdded] = useState(false);
  const canBuy = it.open && !it.soldOut;
  return (
    <li ref={tilt} className={`cat-card${fav ? " is-fav" : ""}`} style={{ "--i": i } as React.CSSProperties}>
      <span className="cc-shine" aria-hidden />
      <button type="button" className="cc-open" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={`تفاصيل ${it.name}`}>
        <Stage item={it} />
      </button>
      {/* one clear tag per card, never cut off (person 2026-12-22: tidier cards) */}
      {it.soldOut ? (
        <span className="cc-badge is-out">نفدت الكمية</span>
      ) : it.hot ? (
        <span className="cc-badge is-hot">
          <FlameIcon size={12} /> الأكثر طلباً
        </span>
      ) : it.off ? (
        <span className="cc-badge">
          خصم <bdi dir="ltr">{it.off}%</bdi>
        </span>
      ) : it.badge ? (
        <span className="cc-badge">{it.badge}</span>
      ) : null}
      <button type="button" className={`cc-heart${fav ? " on" : ""}`} onClick={onFav} aria-pressed={fav} aria-label={fav ? "إزالة من المفضلة" : "أضف إلى المفضلة"}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
      </button>
      <div className="cc-body">
        <h3>
          <button type="button" onClick={(e) => openProduct(it.key, e.currentTarget.closest("li")?.querySelector(".cc-open img"))}>
            {it.name}
          </button>
        </h3>
        <strong className="cc-price">
          {it.price ? <PriceDrop text={it.price} was={it.was} /> : "السعر يُعلن قريباً"}
          {it.was && it.price ? <s className="cc-was">{it.was}</s> : null}
        </strong>
        {it.note && it.price && <span className="cc-note">{it.note}</span>}
        {canBuy && it.direct ? (
          <button type="button" className="btn btn-primary cc-buy" onClick={() => orderNow(it.key)}>
            اطلب العرض
          </button>
        ) : canBuy ? (
          <button
            type="button"
            className={`btn btn-primary cc-buy${added ? " is-done" : ""}`}
            onClick={(e) => {
              addToCart(it.key, it.color, 1, it.max, e.currentTarget.closest("li")!.querySelector(".cc-open")!.getBoundingClientRect());
              setAdded(true);
              setTimeout(() => setAdded(false), 1400);
            }}
          >
            <CartIcon size={18} />
            {added ? "أُضيف ✓" : "أضف للسلة"}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost cc-buy" onClick={() => openProduct(it.key)}>
            التفاصيل
          </button>
        )}
      </div>
    </li>
  );
}

export function Catalog({ items, deals = [], cats = [] }: { items: CatalogItem[]; deals?: DealView[]; cats?: CategoryView[] }) {
  const [sort, setSort] = useState<"default" | "low" | "high">("default");
  const [favs, toggleFav] = useFavs();
  // "all", "fav" or a category id
  const [pick, setPick] = useState("all");
  const toGrid = () => setTimeout(() => document.querySelector(".cat-head")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  useEffect(() => {
    const on = () => {
      setPick("fav");
      toGrid();
    };
    window.addEventListener(FAV_VIEW, on);
    return () => window.removeEventListener(FAV_VIEW, on);
  }, []);
  // categories without a visible product are not shown
  const used = useMemo(() => cats.filter((c) => items.some((i) => i.cat === c.id)), [cats, items]);
  const shown = useMemo(() => {
    const list = items.filter((it) => (pick === "all" ? true : pick === "fav" ? favs.includes(it.key) : it.cat === pick));
    if (sort === "default") return list;
    return [...list].sort((a, b) => {
      // products without a price go last
      if (!a.amount !== !b.amount) return a.amount ? -1 : 1;
      return sort === "low" ? a.amount - b.amount : b.amount - a.amount;
    });
  }, [items, sort, pick, favs]);
  const title = pick === "all" ? "كل المنتجات" : pick === "fav" ? "المفضلة" : (used.find((c) => c.id === pick)?.name ?? "كل المنتجات");
  const chip = (id: string, label: React.ReactNode) => (
    <button key={id} type="button" role="tab" aria-selected={pick === id} onClick={() => setPick(id)}>
      {label}
    </button>
  );

  return (
    <div className="catalog">
      {/* the home header (person 2026-12-07); it shows the «أهلاً» line itself */}
      <HomeHeader items={items} />
      {/* offers right under the header (person 2026-12-17), then the categories (2026-12-22) */}
      <HomeDeals items={items} deals={deals} />
      <HomeCategories
        cats={used}
        items={items}
        onPick={(id) => {
          setPick(id);
          toGrid();
        }}
      />

      <div className="cat-head">
        <div>
          <h2>{title}</h2>
          <small>
            {shown.length} {shown.length === 1 ? "منتج" : shown.length === 2 ? "منتجان" : shown.length <= 10 ? "منتجات" : "منتجاً"}
          </small>
        </div>
        <label className="cat-sort">
          <span className="sr-only">الترتيب</span>
          <select name="catalog-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="default">الترتيب الافتراضي</option>
            <option value="low">السعر: الأقل أولاً</option>
            <option value="high">السعر: الأعلى أولاً</option>
          </select>
        </label>
      </div>
      <div className="cat-pills" role="tablist" aria-label="تصفية المنتجات">
        {chip("all", "الكل")}
        {used.map((c) =>
          chip(
            c.id,
            <>
              <CategoryIcon name={c.icon} size={17} /> {c.name}
            </>,
          ),
        )}
        {chip("fav", <>♥ المفضلة{favs.length ? ` ${favs.length}` : ""}</>)}
      </div>

      {shown.length ? (
        <ul className="cat-grid" key={pick}>
          {shown.map((it, i) => (
            <Card key={it.key} it={it} i={i} fav={favs.includes(it.key)} onFav={() => toggleFav(it.key)} />
          ))}
        </ul>
      ) : (
        <p className="cat-empty">{pick === "fav" ? "لم تضف أي منتج إلى المفضلة بعد. اضغط ♡ على أي منتج." : "لا توجد منتجات في هذا القسم الآن."}</p>
      )}

      <ServiceJourney />
      <InstallSection />
      <InstallCard prompt />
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
    <nav className="app-bar" aria-label="التنقل">
      <button type="button" className={view === "home" ? "on" : ""} onClick={home} aria-current={view === "home" ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z" />
        </svg>
        <span>الرئيسية</span>
      </button>
      <button type="button" onClick={favs}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
        <span>المفضلة</span>
      </button>
      <button type="button" className="ab-order" onClick={openCart}>
        <span className="ab-fab" data-cart-target>
          <CartIcon size={25} />
          <CartCount className="ab-cart-count" />
        </span>
        <span>سلتي</span>
      </button>
      <a href="/track">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5z" />
          <path d="M3 8.5 12 14l9-5.5M12 14v7" />
        </svg>
        <span>{n ? "طلباتي" : "تتبّع"}</span>
        {n > 0 && <span className="mo-count ab-count">{n}</span>}
      </a>
      <button type="button" className={view !== "home" ? "on" : ""} onClick={() => {
        openProduct("home");
        setTimeout(() => document.querySelector(".cat-head")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
        <span>المنتجات</span>
      </button>
    </nav>
  );
}
