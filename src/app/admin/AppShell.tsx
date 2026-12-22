"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

const NOT_TEXT = ["checkbox", "radio", "button", "submit", "range", "color", "file"];
const typing = (el: Element | null) =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type)) || (el instanceof HTMLElement && el.isContentEditable);

const IOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const saved = new Map<string, number>();
const here = () => window.location.pathname + window.location.search;

/**
 * On phones the page itself never scrolls: only .panel-body does, and the bottom bar sits outside it
 * (admin.css «app shell»). iOS moves position:fixed bars while scrolling, bouncing and after the keyboard
 * (WebKit 300523); a bar that is not fixed over a scrolling page has nothing to move it (person 2026-12-22).
 *
 * This keeps what the browser did for a scrolling page: a new page starts at the top, going back returns to
 * the same place. The bar is never hidden and never moved (person 2026-12-22, replaces hiding it while typing).
 */
export function AppShell() {
  const path = usePathname();
  const back = useRef(false);

  useLayoutEffect(() => {
    if (back.current) back.current = false;
    else document.querySelector(".panel-body")?.scrollTo(0, 0);
  }, [path]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.querySelector<HTMLElement>(".panel-body");
    const vv = window.visualViewport;
    if (!body) return;
    let restoring = 0;
    let at = here();

    const stop = () => {
      clearInterval(restoring);
      restoring = 0;
    };
    const onScroll = () => {
      if (!restoring && here() === at) saved.set(at, body.scrollTop);
    };
    // the address changes just before the new content is drawn: keep the old page's place until then
    const watch = window.setInterval(() => (at = here()), 250);
    const onPop = () => {
      stop();
      back.current = at.split("?")[0] !== window.location.pathname;
      at = here();
      const y = saved.get(at) ?? 0;
      const until = Date.now() + 1500;
      restoring = window.setInterval(() => {
        if (Math.abs(body.scrollTop - y) > 1) body.scrollTop = y;
        if (Date.now() > until) stop();
      }, 40);
    };

    /* ---- the keyboard: the shell and the bar stay exactly where they are, the keyboard only covers them ---- */
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    const phone = window.matchMedia("(max-width: 959.98px)");
    const tallest = new Map<number, number>();
    let settleTimer = 0;

    /** the installed app always fills the screen; iOS can report less after the keyboard, so keep the tallest */
    const size = () => {
      if (!standalone) return;
      const w = window.innerWidth;
      const h = Math.max(tallest.get(w) ?? 0, window.innerHeight);
      tallest.set(w, h);
      root.style.setProperty("--app-h", `${h}px`);
    };
    /** room under the last fields while the keyboard is open, so they can be scrolled above it */
    const keyboard = () => {
      const h = vv && Math.abs(vv.scale - 1) < 0.01 && typing(document.activeElement) ? body.clientHeight - vv.height : 0;
      if (h > 120) root.style.setProperty("--kb", `${Math.round(h)}px`);
      else root.style.removeProperty("--kb");
      return h > 120;
    };
    const reveal = (el: HTMLElement) => {
      if (!body.contains(el)) return;
      const top = body.getBoundingClientRect().top + 84;
      const bottom = (vv?.height ?? window.innerHeight) - 24;
      const r = el.getBoundingClientRect();
      if (r.top < top || r.bottom > bottom) body.scrollTop += r.top - Math.max(top, (top + bottom) / 2 - r.height / 2);
    };
    /** iOS can leave the whole page slid up after the keyboard: bring it back, and if it refuses, follow it */
    const settle = () => {
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (typing(document.activeElement)) return;
        if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
        const off = phone.matches && vv && Math.abs(vv.scale - 1) < 0.01 ? Math.round(vv.offsetTop) : 0;
        if (off > 2) root.style.setProperty("--app-y", `${off}px`);
        else root.style.removeProperty("--app-y");
      }, 120);
    };
    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      if (!phone.matches || !(el instanceof HTMLElement) || !typing(el)) return;
      if (IOS()) {
        // iOS slides the whole screen up to show a field near the bottom, bar included. For the moment it looks,
        // the field is far above, so it has no reason to; then we scroll only the content ourselves.
        const { transform, transition } = el.style;
        el.style.transition = "none";
        el.style.transform = `translateY(${-Math.round(Math.max(el.getBoundingClientRect().top, 0)) - 2000}px)`;
        requestAnimationFrame(() => {
          el.style.transform = transform;
          requestAnimationFrame(() => (el.style.transition = transition));
          if (keyboard()) reveal(el);
        });
      }
    };
    const onViewport = () => {
      size();
      const el = document.activeElement;
      if (keyboard() && el instanceof HTMLElement) reveal(el);
      settle();
    };
    const onBlur = () => {
      window.setTimeout(keyboard, 60);
      settle();
    };
    /** nothing outside the content may drag the screen (the bar, the page behind it) */
    const onBodyScroll = () => {
      if (phone.matches && document.body.scrollTop) document.body.scrollTop = 0;
    };
    const onWindowScroll = () => {
      if (phone.matches && (window.scrollY || window.scrollX)) window.scrollTo(0, 0);
    };
    const bar = document.querySelector<HTMLElement>(".tabbar");
    const hold = (e: TouchEvent) => e.cancelable && e.preventDefault();

    size();
    settle();
    bar?.addEventListener("touchmove", hold, { passive: false });
    document.addEventListener("focus", onFocus, true);
    document.addEventListener("focusout", onBlur);
    vv?.addEventListener("resize", onViewport);
    vv?.addEventListener("scroll", settle);
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    document.body.addEventListener("scroll", onBodyScroll, { passive: true });
    window.addEventListener("pageshow", onViewport);
    document.addEventListener("visibilitychange", onViewport);
    body.addEventListener("scroll", onScroll, { passive: true });
    body.addEventListener("touchstart", stop, { passive: true });
    body.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("popstate", onPop);
    return () => {
      stop();
      clearInterval(watch);
      clearTimeout(settleTimer);
      bar?.removeEventListener("touchmove", hold);
      document.removeEventListener("focus", onFocus, true);
      document.removeEventListener("focusout", onBlur);
      vv?.removeEventListener("resize", onViewport);
      vv?.removeEventListener("scroll", settle);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onWindowScroll);
      document.body.removeEventListener("scroll", onBodyScroll);
      window.removeEventListener("pageshow", onViewport);
      document.removeEventListener("visibilitychange", onViewport);
      body.removeEventListener("scroll", onScroll);
      body.removeEventListener("touchstart", stop);
      body.removeEventListener("wheel", stop);
      window.removeEventListener("popstate", onPop);
      for (const v of ["--app-h", "--app-y", "--kb"]) root.style.removeProperty(v);
    };
  }, []);

  return null;
}
