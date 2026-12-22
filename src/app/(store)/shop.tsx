"use client";

import { copyText } from "@/lib/copy";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { onOpenProduct } from "./catalog";
import { closeCheckout, openCheckout } from "./checkout";
import { StickyOrder } from "./client";
import { t, flow } from "./lang";
import { ProductPage, type ProductView } from "./product";

/** Tells the app bar which page is on screen ("home" or a product). */
export const VIEW_EVENT = "promax:view";

/** Tells the order form which product the customer wants. */
export const ITEM_EVENT = "promax:item";
/** "salad", "rack", "bundle", or the id of a product added from the admin. */
export function chooseItem(item: string) {
  // on the home page the order form stays hidden until the customer starts an order
  document.documentElement.dataset.checkout = "1";
  window.dispatchEvent(new CustomEvent(ITEM_EVENT, { detail: item }));
}

/** Pages change by hand here: the browser must not jump to an old scroll position first. */
const manualScroll = () => {
  history.scrollRestoration = "manual";
};

/**
 * Every product in the same simple page (person 2026-12-22), opened from the home page, the round
 * tabs, or by swiping the screen right / left to the next or previous product.
 */
export function ProductPages({ initial, products, home, currency, anyOpen }: { initial: string; products: ProductView[]; home?: ReactNode; currency: string; anyOpen: boolean }) {
  const [view, setView] = useState<string>(initial);
  const [startVideo, setStartVideo] = useState(0);
  const valid = (k: string) => (k === "home" && !!home) || products.some((t) => t.key === k);
  const viewRef = useRef(view);
  viewRef.current = view;
  const homeY = useRef(0);

  // remember the choice in the address (?p=salad) so a reload or a shared link keeps it
  useEffect(() => {
    const u = new URLSearchParams(location.search);
    const q = u.get("p");
    const start = q && valid(q) ? q : home ? "home" : initial;
    setView(start);
    // a shared video link (?v=2) opens that video on the product page
    const v = u.get("v");
    if (start !== "home" && v && /^\d{1,2}$/.test(v)) setStartVideo(Number(v));
    // let the order form mount first, then pick the same product there
    const t = setTimeout(() => {
      if (start === "home") return;
      chooseItem(start);
      // opening a product page is not starting an order
      delete document.documentElement.dataset.checkout;
    }, 0);
    // a reload keeps the browser's own behaviour
    const auto = () => {
      history.scrollRestoration = "auto";
    };
    addEventListener("pagehide", auto);
    return () => {
      clearTimeout(t);
      removeEventListener("pagehide", auto);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the switch scrolls sideways: keep the chosen one in view
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = tabsRef.current;
    const b = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !b || bar.scrollWidth <= bar.clientWidth) return;
    const bl = b.getBoundingClientRect();
    const r = bar.getBoundingClientRect();
    bar.scrollTo({ left: bar.scrollLeft + bl.left + bl.width / 2 - (r.left + r.width / 2), behavior: "smooth" });
  }, [view]);

  /** Address and order form follow the page. `silent` = the address already changed (Back button). */
  const settle = (k: string, from: string, silent: boolean) => {
    if (k !== "home") {
      chooseItem(k);
      delete document.documentElement.dataset.checkout;
    }
    if (silent) return;
    const u = new URL(location.href);
    u.searchParams.delete("v");
    u.hash = "";
    if (k === "home") {
      u.searchParams.delete("p");
      // opened from the home page: step back to it, so Back does not reopen the product
      if (history.state?.pmHome) history.back();
      else history.replaceState(history.state, "", u);
    } else {
      u.searchParams.set("p", k);
      if (from === "home") {
        manualScroll();
        history.pushState({ pmHome: 1 }, "", u);
      } else history.replaceState(history.state, "", u);
    }
  };

  const pick = (k: string, silent = false) => {
    const from = viewRef.current;
    if (k === from) {
      if (!silent) window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (from === "home") homeY.current = window.scrollY;
    setStartVideo(0);
    const y = k === "home" ? homeY.current : 0;
    const toTop = () => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    // slide like an app: into a product one way, back to all products the other way
    const d = document.documentElement;
    const order = products.map((p) => p.key);
    d.dataset.nav = k === "home" || (from !== "home" && order.indexOf(k) < order.indexOf(from)) ? "back" : "fwd";
    const unname = () => document.querySelectorAll<HTMLElement>("[style*='pm-pic']").forEach((el) => (el.style.viewTransitionName = ""));
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      d.classList.add("vt-page");
      // a tapped product photo (openProduct with `from`) grows into the product's big picture
      const morph = d.dataset.morph === "1" && k !== "home";
      const vt = doc.startViewTransition(() => {
        flushSync(() => setView(k));
        toTop();
        if (morph) {
          unname();
          const to = document.querySelector<HTMLElement>(".page-view .pd-slide.is-on .pd-pic");
          if (to) to.style.viewTransitionName = "pm-pic";
        }
      }) as { finished: Promise<void> };
      vt.finished
        .catch(() => {})
        .finally(() => {
          d.classList.remove("vt-page");
          delete d.dataset.morph;
          unname();
        });
    } else {
      flushSync(() => setView(k));
      toTop();
      delete d.dataset.morph;
      unname();
    }
    settle(k, from, silent);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  // cards on the home page and the app bar open pages through an event
  useEffect(() => onOpenProduct((k) => valid(k) && pickRef.current(k)), []); // eslint-disable-line react-hooks/exhaustive-deps
  // a link to #order (top bar, shared links) always shows the order form
  useEffect(() => {
    const d = document.documentElement;
    // the order form now opens as a sheet over the page
    d.dataset.sheetReady = "1";
    const on = () => {
      if (location.hash === "#order") openCheckout();
      else if (d.dataset.sheet) {
        delete d.dataset.sheet;
      }
      // the phone's Back button: from a product to the home page, where the customer left it
      const q = new URLSearchParams(location.search).get("p");
      const want = q && valid(q) ? q : home ? "home" : initial;
      if (want !== viewRef.current) pickRef.current(want, true);
    };
    on();
    addEventListener("hashchange", on);
    addEventListener("popstate", on);
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href="#order"]');
      if (a) {
        e.preventDefault();
        openCheckout();
      }
      if ((e.target as HTMLElement).closest?.("[data-close-sheet]")) closeCheckout();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && d.dataset.sheet && !document.querySelector(".cart-sheet")) closeCheckout();
    };
    document.addEventListener("click", click);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("hashchange", on);
      removeEventListener("popstate", on);
      document.removeEventListener("click", click);
      removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(VIEW_EVENT, { detail: view }));
    document.documentElement.dataset.view = view;
    if (view === "home" && location.hash !== "#order") delete document.documentElement.dataset.checkout;
  }, [view]);

  /* ---------------- swipe right / left between the products ---------------- */
  const n = products.length;
  const at = products.findIndex((p) => p.key === view);
  const cur = at >= 0 ? products[at] : null;
  const next = n > 1 && at >= 0 ? products[(at + 1) % n] : null;
  const prev = n > 1 && at >= 0 ? products[(at - 1 + n) % n] : null;
  // the neighbour being dragged in: 1 = next (comes from the left in Arabic and Hebrew, from the right in English), -1 = previous
  const [peek, setPeek] = useState<0 | 1 | -1>(0);
  const swipe = useRef<HTMLDivElement>(null);
  const live = useRef({ next, prev });
  live.current = { next, prev };

  const land = useCallback((dir: 1 | -1) => {
    const target = dir === 1 ? live.current.next : live.current.prev;
    const box = swipe.current;
    if (!target || !box) return;
    const from = viewRef.current;
    // the page that slid in is already in place: no second entrance
    document.documentElement.dataset.swiped = "1";
    setTimeout(() => delete document.documentElement.dataset.swiped, 700);
    flushSync(() => {
      setStartVideo(0);
      setView(target.key);
      setPeek(0);
    });
    box.style.transition = "none";
    box.style.transform = "";
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    settle(target.key, from, false);
    try {
      localStorage.setItem("pm_swiped", "1");
      navigator.vibrate?.(8);
    } catch {}
  }, []);

  /** Slide the whole page over by one product (arrows, keyboard and the end of a swipe). */
  const slide = useCallback(
    (dir: 1 | -1, fromX = 0) => {
      const box = swipe.current;
      if (!box) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return land(dir);
      flushSync(() => setPeek(dir));
      box.style.setProperty("--py", `${window.scrollY}px`);
      box.dataset.busy = "1";
      const w = box.clientWidth;
      box.style.transition = "none";
      box.style.transform = `translate3d(${fromX}px,0,0)`;
      void box.offsetWidth;
      const ms = Math.round(200 + 220 * (1 - Math.min(1, Math.abs(fromX) / w)));
      box.style.transition = `transform ${ms}ms cubic-bezier(0.22, 0.8, 0.24, 1)`;
      box.style.transform = `translate3d(${dir * flow() * w}px,0,0)`;
      setTimeout(() => {
        delete box.dataset.busy;
        land(dir);
      }, ms + 20);
    },
    [land],
  );

  useEffect(() => {
    const box = swipe.current;
    if (!box || !cur || !next) return;
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let dx = 0;
    let dir: 0 | 1 | -1 = 0;
    let locked = false;
    let raf = 0;
    const paint = () => {
      raf = 0;
      box.style.transform = `translate3d(${dx}px,0,0)`;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || !e.isPrimary || box.dataset.busy) return;
      // the phone's own Back gesture starts at the very edge
      if (e.clientX < 24 || e.clientX > innerWidth - 24) return;
      // rows that scroll sideways, the video's own controls and fields keep their gestures
      if ((e.target as HTMLElement).closest("video, input, select, textarea, [data-noswipe]")) return;
      id = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      t0 = e.timeStamp;
      dx = 0;
      dir = 0;
      locked = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const mx = e.clientX - x0;
      const my = e.clientY - y0;
      if (!locked) {
        if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) return void (id = -1);
        if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my) * 1.3) return;
        locked = true;
        box.setPointerCapture?.(id);
        box.style.transition = "none";
        box.style.setProperty("--py", `${window.scrollY}px`);
      }
      dx = mx > 0 ? mx - 10 : mx + 10;
      const d = dx * flow() > 0 ? 1 : -1;
      if (d !== dir) {
        dir = d;
        setPeek(d);
      }
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!locked) return;
      cancelAnimationFrame(raf);
      raf = 0;
      const fast = Math.abs(dx) / Math.max(1, e.timeStamp - t0) > 0.45 && Math.abs(dx) > 24;
      if (e.type !== "pointercancel" && dir && (fast || Math.abs(dx) > box.clientWidth * 0.28)) return slide(dir, dx);
      // not far enough: the page returns to its place
      box.dataset.busy = "1";
      box.style.transition = "transform 260ms cubic-bezier(0.22, 0.8, 0.24, 1)";
      box.style.transform = "translate3d(0,0,0)";
      setTimeout(() => {
        delete box.dataset.busy;
        box.style.transition = "";
        box.style.transform = "";
        setPeek(0);
      }, 280);
    };
    // the tap that ends a swipe must not press a button
    const eat = (e: MouseEvent) => {
      if (locked) {
        e.preventDefault();
        e.stopPropagation();
        locked = false;
      }
    };
    const key = (e: KeyboardEvent) => {
      if (box.dataset.busy || document.documentElement.dataset.sheet || document.querySelector(".cart-sheet, .pd-zoom, .track-sheet")) return;
      if ((e.target as HTMLElement).closest?.("input, select, textarea, video")) return;
      if (e.key === "ArrowLeft") slide(flow() as 1 | -1);
      if (e.key === "ArrowRight") slide(-flow() as 1 | -1);
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    box.addEventListener("click", eat, true);
    addEventListener("keydown", key);
    // the neighbours' pictures are ready before the finger moves
    const warm = setTimeout(() => [next, prev].forEach((p) => p?.pic.full && (new Image().src = p.pic.full)), 600);
    return () => {
      clearTimeout(warm);
      cancelAnimationFrame(raf);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("click", eat, true);
      removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, n]);

  if (view === "home" && home) return <div className="page-view">{home}</div>;
  if (!cur) return null;
  const side = peek === 1 ? next : peek === -1 ? prev : null;
  return (
    <>
      {(n > 1 || home) && (
        <div ref={tabsRef} className="page-tabs pt-bubbles" role="tablist" aria-label={t("منتجاتنا")}>
          {home && (
            <button type="button" role="tab" aria-selected={false} className="tab-home" onClick={() => pick("home")}>
              <span className="tab-pic">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
                  <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
                  <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
                  <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
                </svg>
              </span>
              <span className="tab-name">{t("كل المنتجات")}</span>
            </button>
          )}
          {products.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={view === x.key} onClick={() => pick(x.key)}>
              <span className={`tab-pic${x.pic.cut ? "" : " is-photo"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.pic.src} alt="" width={64} height={64} loading="lazy" decoding="async" />
              </span>
              <span className="tab-name">{x.tab}</span>
            </button>
          ))}
        </div>
      )}
      <div className="px-clip">
        <div ref={swipe} className="px-swipe">
          <div key={view} className="page-view">
            <ProductPage p={cur} currency={currency} startVideo={startVideo} onNext={next ? () => slide(1) : undefined} onPrev={prev ? () => slide(-1) : undefined} next={next} prev={prev} at={at} total={n} />
          </div>
          {side && (
            <div className={`px-peek ${peek === 1 ? "is-next" : "is-prev"}`} aria-hidden inert>
              <ProductPage key={side.key} p={side} currency={currency} at={products.indexOf(side)} total={n} />
            </div>
          )}
        </div>
      </div>
      <StickyOrder key={`s-${view}`} was={cur.was} price={cur.price || t("اطلب الآن")} open={anyOpen} name={cur.name} img={cur.pic.src} />
    </>
  );
}

/** Opens the share sheet with ONLY the link, so it always opens on tap or paste
 * (a name before the link turned the whole text into a Google search). Falls back to copying. */
async function shareLink(url: string, name: string): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share({ title: name, url });
      return false;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return false;
    }
  }
  if (await copyText(url)) return true;
  window.prompt(t("انسخ الرابط"), url);
  return false;
}

/** Shares a link that opens this exact product page (?p=rack / ?p=salad). */
export function ShareButton({ item, name }: { item: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (!(await shareLink(`${location.origin}/?p=${encodeURIComponent(item)}`, name))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };
  return (
    <button type="button" className="btn btn-ghost share-btn" onClick={share} aria-label={t("مشاركة {0}", name)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {copied ? t("تم نسخ الرابط") : t("مشاركة")}
    </button>
  );
}

/** Shares a link that opens this product page and scrolls to this video (?p=salad&v=2). */
export function VideoShareButton({ item, n, name }: { item: string; n: number; name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (!(await shareLink(`${location.origin}/?p=${encodeURIComponent(item)}&v=${n}`, name))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };
  return (
    <button type="button" className="sv-share" onClick={share} aria-label={t("مشاركة {0}", name)}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {copied ? t("تم نسخ الرابط") : t("مشاركة الفيديو")}
    </button>
  );
}
