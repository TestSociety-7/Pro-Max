"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

const NOT_TEXT = ["checkbox", "radio", "button", "submit", "range", "color", "file"];
const typing = (el: Element | null) =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type)) || (el instanceof HTMLElement && el.isContentEditable);

const saved = new Map<string, number>();
const here = () => window.location.pathname + window.location.search;

/**
 * On phones the page itself never scrolls: only .panel-body does, and the bottom bar sits outside it
 * (admin.css «app shell»). iOS moves position:fixed bars while scrolling, bouncing and after the keyboard
 * (WebKit 300523); a bar that is not fixed over a scrolling page has nothing to move it (person 2026-12-22).
 *
 * This keeps what the browser did for a scrolling page: a new page starts at the top, going back returns to
 * the same place. It also hides the bar while the keyboard covers it (person 2026-12-17).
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
    let kbTimer = 0;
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

    const covered = () => !!vv && Math.abs(vv.scale - 1) < 0.01 && body.clientHeight - vv.height > 120;
    const keyboard = (tries = 8) => {
      clearTimeout(kbTimer);
      if (covered() && (typing(document.activeElement) || tries > 0)) {
        root.dataset.kb = "1";
        if (!typing(document.activeElement)) kbTimer = window.setTimeout(() => keyboard(tries - 1), 100);
        return;
      }
      delete root.dataset.kb;
      // iOS slides the whole page up to show a field and can leave it there
      if (!typing(document.activeElement) && (window.scrollY || vv?.offsetTop)) window.scrollTo(0, 0);
    };
    const check = () => keyboard();

    body.addEventListener("scroll", onScroll, { passive: true });
    body.addEventListener("touchstart", stop, { passive: true });
    body.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("popstate", onPop);
    vv?.addEventListener("resize", check);
    document.addEventListener("focusout", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop();
      clearInterval(watch);
      clearTimeout(kbTimer);
      body.removeEventListener("scroll", onScroll);
      body.removeEventListener("touchstart", stop);
      body.removeEventListener("wheel", stop);
      window.removeEventListener("popstate", onPop);
      vv?.removeEventListener("resize", check);
      document.removeEventListener("focusout", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
      delete root.dataset.kb;
    };
  }, []);

  return null;
}
