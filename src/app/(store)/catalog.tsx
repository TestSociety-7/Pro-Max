"use client";
/* eslint-disable @next/next/no-img-element */
// The store's home: every product in one place (search, featured slider, product grid),
// in the store's black / orange style. A card opens the product's own page; «اطلب» goes
// straight to the order form with that product chosen.

import { useEffect, useMemo, useRef, useState } from "react";
import { chooseItem, VIEW_EVENT } from "./rack";
import { useOrderCount } from "./CustomerApp";
import { useTilt } from "./offers";
import { addToCart, openCart, useFavs } from "./cart";
import { CartCount, CartIcon } from "./cartui";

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

export type CatalogDeal = { title: string; price: string; note: string; item: string; imgs: string[] };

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
  document.getElementById("order")?.scrollIntoView({ behavior: "smooth" });
}

function Stage({ item, big = false }: { item: CatalogItem; big?: boolean }) {
  return (
    <span className={`cat-stage${big ? " is-big" : ""}${item.cut ? "" : " is-photo"}`} aria-hidden>
      <span className="cs-halo" />
      <span className="cs-floor" />
      <img src={item.img} alt="" loading={big ? "eager" : "lazy"} decoding="async" />
    </span>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/** Featured products, sliding by themselves (stops while the customer touches it). */
function Featured({ items }: { items: CatalogItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const hold = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || items.length < 2) return;
    const onScroll = () => setAt(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = reduce
      ? 0
      : window.setInterval(() => {
          if (hold.current || document.hidden) return;
          const next = (Math.round(Math.abs(el.scrollLeft) / el.clientWidth) + 1) % items.length;
          // RTL: slides go to the left (negative scrollLeft)
          el.scrollTo({ left: -next * el.clientWidth, behavior: "smooth" });
        }, 4800);
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (t) clearInterval(t);
    };
  }, [items.length]);
  if (!items.length) return null;
  return (
    <section className="cat-featured" aria-label="منتجات مميزة">
      <div
        ref={ref}
        className="cf-track"
        onPointerDown={() => (hold.current = true)}
        onPointerUp={() => setTimeout(() => (hold.current = false), 3000)}
        onTouchStart={() => (hold.current = true)}
        onTouchEnd={() => setTimeout(() => (hold.current = false), 3000)}
      >
        {items.map((it, i) => (
          <article key={it.key} className={`cf-slide${at === i ? " is-on" : ""}`}>
            <div className="cf-copy">
              {it.badge && <span className="cf-badge">{it.badge}</span>}
              <h2>{it.name}</h2>
              {it.line && <p>{it.line}</p>}
              <div className="cf-price">
                <strong>{it.price || "السعر يُعلن قريباً"}</strong>
                {it.note && it.price && <small>{it.note}</small>}
              </div>
              <button type="button" className="btn btn-primary cf-btn" onClick={() => openProduct(it.key)}>
                اكتشف المنتج
                <span aria-hidden>‹</span>
              </button>
            </div>
            <Stage item={it} big />
          </article>
        ))}
      </div>
      {items.length > 1 && (
        <div className="cf-dots" aria-hidden>
          {items.map((it, i) => (
            <span key={it.key} className={at === i ? "on" : ""} />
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

export function Catalog({ items, deal, zones }: { items: CatalogItem[]; deal: CatalogDeal | null; zones: string }) {
  const [q, setQ] = useState("");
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
      <label className="cat-search">
        <SearchIcon />
        <span className="sr-only">ابحث عن منتج</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن منتج…" enterKeyHint="search" autoComplete="off" />
        {q && (
          <button type="button" className="cat-clear" onClick={() => setQ("")} aria-label="مسح البحث">
            ×
          </button>
        )}
      </label>

      {!q && <Featured items={items.filter((it) => it.price && !it.soldOut).slice(0, 5)} />}

      {!q && items.length > 1 && (
        <nav className="cat-chips" aria-label="المنتجات">
          {items.map((it) => (
            <button key={it.key} type="button" className="cat-chip" onClick={() => openProduct(it.key)}>
              <span className={`cc-pic${it.cut ? "" : " is-photo"}`}>
                <img src={it.img} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="cc-name">{it.name}</span>
            </button>
          ))}
        </nav>
      )}

      {!q && deal && (
        <button type="button" className="cat-deal" onClick={() => orderNow(deal.item)}>
          <span className="cd-glow" aria-hidden />
          <span className="cd-copy">
            <span className="cd-tag">عرض مميز</span>
            <strong>{deal.title}</strong>
            <span className="cd-price">
              {deal.price}
              {deal.note && <small> {deal.note}</small>}
            </span>
            <span className="cd-go">اطلب العرض ‹</span>
          </span>
          <span className="cd-pics" aria-hidden>
            {deal.imgs.slice(0, 2).map((src, i) => (
              <img key={src} src={src} alt="" loading="lazy" className={`cd-pic cd-pic-${i}`} />
            ))}
            {deal.imgs.length > 1 && <span className="cd-plus">+</span>}
          </span>
        </button>
      )}

      {!q && (
        <ul className="cat-trust" aria-label="مزايا الطلب">
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="6" width="19" height="12" rx="2" />
              <circle cx="12" cy="12" r="2.6" />
            </svg>
            الدفع عند الاستلام
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 7h11v9h-11zM13.5 10h4l3 3v3h-7" />
              <circle cx="6.5" cy="17.5" r="1.6" />
              <circle cx="17" cy="17.5" r="1.6" />
            </svg>
            {zones}
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5z" />
              <path d="M3 8.5 12 14l9-5.5M12 14v7" />
            </svg>
            تتبّع طلبك لحظة بلحظة
          </li>
        </ul>
      )}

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
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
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
