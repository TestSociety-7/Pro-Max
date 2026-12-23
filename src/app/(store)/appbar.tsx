"use client";

import { useEffect, useRef, useState } from "react";
import { openCart } from "./cart";
import { CartCount, CartIcon } from "./cartui";
import { useOrderCount } from "./CustomerApp";
import { flow, t } from "./lang";
import { FAV_VIEW, openProduct, TAB_EVENT, toGrid, VIEW_EVENT } from "./open";

/**
 * App-style bar at the bottom of the phone screen: home, favourites, cart, my orders, products.
 * On the pages outside the store (`away`: tracking, policies) its buttons go back to the store and
 * open the same thing there (see useBarLink).
 */
export function AppBar({ away = "" }: { away?: "" | "track" | "page" }) {
  const [view, setView] = useState(away || "home");
  // on the home page: "home" at its top, or the part that was picked
  const [part, setPart] = useState("home");
  const n = useOrderCount();
  useEffect(() => {
    const h = (e: Event) => setView(String((e as CustomEvent).detail));
    const tab = (e: Event) => setPart(String((e as CustomEvent).detail ?? "fav"));
    window.addEventListener(VIEW_EVENT, h);
    window.addEventListener(TAB_EVENT, tab);
    window.addEventListener(FAV_VIEW, tab);
    return () => {
      window.removeEventListener(VIEW_EVENT, h);
      window.removeEventListener(TAB_EVENT, tab);
      window.removeEventListener(FAV_VIEW, tab);
    };
  }, []);
  // back at the top of the home page, «الرئيسية» is the one
  useEffect(() => {
    if (away || part === "home") return;
    let deep = scrollY > 300;
    const on = () => {
      if (scrollY > 300) deep = true;
      else if (deep && scrollY < 120) setPart("home");
    };
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, [away, part]);

  const now = view === "track" ? "track" : view === "page" ? "" : view === "home" ? part : "all";
  const at = ["home", "fav", "cart", "track", "all"].indexOf(now);
  // the orange line also slides over from the page before (orders and the store are two pages)
  const ink = useRef<HTMLElement>(null);
  useEffect(() => {
    if (at < 0) return;
    try {
      const was = Number(sessionStorage.getItem("pm_tab") ?? at);
      sessionStorage.setItem("pm_tab", String(at));
      if (ink.current?.dataset.ready || was === at || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      ink.current?.animate([{ transform: `translateX(${-flow() * was * 100}%)` }, { transform: `translateX(${-flow() * at * 100}%)` }], { duration: 520, delay: 160, easing: "cubic-bezier(.3,1.25,.4,1)", fill: "backwards" });
    } catch {
    } finally {
      if (ink.current) ink.current.dataset.ready = "1";
    }
  }, [at]);

  /** The pressed icon plays its own small movement. */
  const play = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".app-bar > :is(a, button)");
    if (!b) return;
    delete b.dataset.tap;
    void b.offsetWidth;
    b.dataset.tap = "1";
  };
  const go = (hash: string, here: () => void) => () => (away ? location.assign(hash ? `/#${hash}` : "/") : here());
  const home = go("", () => {
    openProduct("home");
    // the list below shows every product again, not the last part opened
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent(FAV_VIEW, { detail: "home" }));
      setPart("home");
    }, 30);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  const favs = go("favs", () => {
    openProduct("home");
    setTimeout(() => window.dispatchEvent(new Event(FAV_VIEW)), 30);
  });
  const all = go("all", () => {
    openProduct("home");
    setTimeout(() => window.dispatchEvent(new CustomEvent(FAV_VIEW, { detail: "all" })), 30);
  });
  const on = (v: string) => (now === v ? { className: "on", "aria-current": "page" as const } : {});
  return (
    <nav className="app-bar" aria-label={t("التنقل")} onClickCapture={play}>
      {at >= 0 && <i className="ab-ink" ref={ink} style={{ "--at": at } as React.CSSProperties} aria-hidden />}
      <button type="button" data-ic="home" {...on("home")} onClick={home}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z" />
        </svg>
        <span>{t("الرئيسية")}</span>
      </button>
      <button type="button" data-ic="fav" {...on("fav")} onClick={favs}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
        <span>{t("المفضلة")}</span>
      </button>
      <button type="button" className="ab-order" data-ic="cart" onClick={go("cart", openCart)}>
        <span className="ab-fab" data-cart-target>
          <CartIcon size={25} />
          <CartCount className="ab-cart-count" />
        </span>
        <span>{t("سلتي")}</span>
      </button>
      <a href="/track" data-ic="track" {...on("track")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5z" />
          <path d="M3 8.5 12 14l9-5.5M12 14v7" />
        </svg>
        <span>{n ? t("طلباتي") : t("تتبّع")}</span>
        {n > 0 && <span className="mo-count ab-count">{n}</span>}
      </a>
      <button type="button" data-ic="all" {...on("all")} onClick={all}>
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

/** On the home page: does what a bar button on another page asked for (/#favs, /#cart, /#all), once. */
export function useBarLink() {
  useEffect(() => {
    const ask = location.hash.slice(1);
    const run = { favs: () => window.dispatchEvent(new Event(FAV_VIEW)), cart: openCart, all: () => toGrid(false) }[ask];
    if (!run) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    const timer = setTimeout(run, 120);
    return () => clearTimeout(timer);
  }, []);
}
