"use client";
/* eslint-disable @next/next/no-img-element */
// The store's home: every product in one place (search, featured slider, product grid),
// in the store's black / orange style. A card opens the product's own page; «اطلب» goes
// straight to the order form with that product chosen.

import { useEffect, useMemo, useRef, useState } from "react";
import { chooseItem, VIEW_EVENT } from "./rack";
import { openCheckout } from "./checkout";
import { InstallCard, useOrderCount } from "./CustomerApp";
import { useTilt } from "./offers";
import { addToCart, openCart, useFavs } from "./cart";
import { CartCount, CartIcon } from "./cartui";
import { HomeHeader } from "./HomeHeader";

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
};


const OPEN_EVENT = "promax:open-product";

/** Open a product's own page (handled by ProductPages). */
export function openProduct(key: string) {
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

/** Home hero: the products stand on a 3D turntable carousel; swipe or tap to turn it (person 2026-12-07). */
function Showcase({ items }: { items: CatalogItem[] }) {
  const [at, setAt] = useState(0);
  const [added, setAdded] = useState(false);
  const hold = useRef(0);
  const start = useRef<number | null>(null);
  const n = items.length;
  const go = (d: number) => {
    hold.current = Date.now();
    setAt((a) => (a + d + n) % n);
  };
  useEffect(() => {
    if (n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => {
      if (document.hidden || Date.now() - hold.current < 6000) return;
      setAt((a) => (a + 1) % n);
    }, 4200);
    return () => clearInterval(t);
  }, [n]);
  if (!n) return null;
  const it = items[at];
  const canBuy = it.open && !it.soldOut;
  return (
    <section className="hx" aria-label="منتجاتنا">
      <div className="hx-bg" aria-hidden />
      <div
        className="hx-ring"
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current === null) return;
          const dx = e.clientX - start.current;
          start.current = null;
          // RTL: swiping right brings the next product
          if (Math.abs(dx) > 36) go(dx > 0 ? 1 : -1);
        }}
      >
        <span className="hx-platform" aria-hidden>
          <i />
          <i />
        </span>
        {items.map((x, i) => {
          let o = i - at;
          if (o > n / 2) o -= n;
          if (o < -n / 2) o += n;
          return (
            <button
              key={x.key}
              type="button"
              className={`hx-item${o === 0 ? " is-on" : ""}${x.cut ? "" : " is-photo"}`}
              style={{ "--o": o, "--a": Math.abs(o) } as React.CSSProperties}
              tabIndex={o === 0 ? 0 : -1}
              aria-label={o === 0 ? `تفاصيل ${x.name}` : x.name}
              onClick={() => (o === 0 ? openProduct(x.key) : go(o))}
            >
              <img src={x.img} alt="" width={x.imageSize?.[0]} height={x.imageSize?.[1]} loading={Math.abs(o) < 2 ? "eager" : "lazy"} decoding="async" />
            </button>
          );
        })}
      </div>
      <div className="hx-info" key={it.key}>
        {(it.badge || it.soldOut) && <span className="hx-badge">{it.soldOut ? "نفدت الكمية" : it.badge}</span>}
        <h2>{it.name}</h2>
        <div className="hx-price">
          <strong>{it.price || "السعر يُعلن قريباً"}</strong>
          {it.note && it.price && <small>{it.note}</small>}
          <small className="hx-cod">الدفع عند الاستلام</small>
        </div>
        <div className="hx-actions">
          {canBuy ? (
            <button type="button" className="btn btn-primary hx-order" onClick={() => orderNow(it.key)}>
              {it.direct ? "اطلب العرض" : "اطلب الآن"}
            </button>
          ) : null}
          {canBuy && !it.direct && (
            <button
              type="button"
              className={`btn btn-ghost hx-cart add-cart${added ? " is-done" : ""}`}
              aria-label="أضف للسلة"
              onClick={() => {
                const r = document.querySelector(".hx-item.is-on")!.getBoundingClientRect();
                addToCart(it.key, it.color, 1, it.max, r);
                setAdded(true);
                setTimeout(() => setAdded(false), 1400);
              }}
            >
              <CartIcon size={20} />
              {added ? "✓" : ""}
            </button>
          )}
          <button type="button" className="btn btn-ghost hx-more" onClick={() => openProduct(it.key)}>
            التفاصيل
          </button>
        </div>
      </div>
      {n > 1 && (
        <div className="hx-dots" role="tablist" aria-label="اختر المنتج">
          {items.map((x, i) => (
            <button key={x.key} type="button" role="tab" aria-selected={i === at} aria-label={x.name} className={i === at ? "on" : ""} onClick={() => { hold.current = Date.now(); setAt(i); }} />
          ))}
        </div>
      )}
    </section>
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
      <button type="button" className="cc-open" onClick={() => openProduct(it.key)} aria-label={`تفاصيل ${it.name}`}>
        <Stage item={it} />
      </button>
      {(it.badge || it.soldOut) && <span className={`cc-badge${it.soldOut ? " is-out" : ""}`}>{it.soldOut ? "نفدت الكمية" : it.badge}</span>}
      <button type="button" className={`cc-heart${fav ? " on" : ""}`} onClick={onFav} aria-pressed={fav} aria-label={fav ? "إزالة من المفضلة" : "أضف إلى المفضلة"}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
      </button>
      <div className="cc-body">
        {it.note && it.price && <span className="cc-note">{it.note}</span>}
        <h3>
          <button type="button" onClick={() => openProduct(it.key)}>
            {it.name}
          </button>
        </h3>
        <strong className="cc-price">{it.price || "السعر يُعلن قريباً"}</strong>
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

export function Catalog({ items }: { items: CatalogItem[] }) {
  const q = "";
  const [sort, setSort] = useState<"default" | "low" | "high">("default");
  const [favs, toggleFav] = useFavs();
  const [onlyFav, setOnlyFav] = useState(false);
  useEffect(() => {
    const on = () => {
      setOnlyFav(true);
      setTimeout(() => document.querySelector(".cat-head")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    };
    window.addEventListener(FAV_VIEW, on);
    return () => window.removeEventListener(FAV_VIEW, on);
  }, []);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = items.filter((it) => (!onlyFav || favs.includes(it.key)) && words.every((w) => `${it.name} ${it.line} ${it.badge}`.toLowerCase().includes(w)));
    if (sort === "default") return list;
    return [...list].sort((a, b) => {
      // products without a price go last
      if (!a.amount !== !b.amount) return a.amount ? -1 : 1;
      return sort === "low" ? a.amount - b.amount : b.amount - a.amount;
    });
  }, [items, q, sort, onlyFav, favs]);

  return (
    <div className="catalog">
      {/* the home header (person 2026-12-07); it shows the «أهلاً» line itself */}
      {!q && <HomeHeader items={items} />}

      <div className="cat-head">
        <div>
          <h2>{q ? "نتائج البحث" : onlyFav ? "المفضلة" : "كل المنتجات"}</h2>
          <small>
            {shown.length} {shown.length === 1 ? "منتج" : shown.length === 2 ? "منتجان" : shown.length <= 10 ? "منتجات" : "منتجاً"}
          </small>
        </div>
        <div className="cat-tools">
          <div className="cat-filter" role="tablist" aria-label="عرض">
            <button type="button" role="tab" aria-selected={!onlyFav} onClick={() => setOnlyFav(false)}>
              الكل
            </button>
            <button type="button" role="tab" aria-selected={onlyFav} onClick={() => setOnlyFav(true)}>
              ♥ المفضلة{favs.length ? ` ${favs.length}` : ""}
            </button>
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
      </div>

      {shown.length ? (
        <ul className="cat-grid">
          {shown.map((it, i) => (
            <Card key={it.key} it={it} i={i} fav={favs.includes(it.key)} onFav={() => toggleFav(it.key)} />
          ))}
        </ul>
      ) : (
        <p className="cat-empty">{onlyFav ? "لم تضف أي منتج إلى المفضلة بعد. اضغط ♡ على أي منتج." : "لا يوجد منتج بهذا الاسم. جرّب كلمة أخرى."}</p>
      )}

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
