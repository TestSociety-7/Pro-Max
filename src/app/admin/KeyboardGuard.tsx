"use client";

import { useEffect, useRef } from "react";

const NOT_TEXT = ["checkbox", "radio", "button", "submit", "range", "color", "file"];
const typing = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type)) ||
  (el instanceof HTMLElement && el.isContentEditable);

/**
 * Keeps the bottom bar on the bottom edge of an iPhone screen.
 *
 * 1. While the keyboard is open the bar is hidden (person 2026-12-17), until the keyboard has
 *    really gone, not only until the field loses focus.
 * 2. iOS sometimes leaves everything fixed shifted up after the keyboard closes (WebKit 300523),
 *    so the bar floats over the middle of the page (person 2026-12-22). An invisible probe on the
 *    bottom edge shows the gap: first ask iOS to lay out again, then move the bar by what is left.
 */
export function KeyboardGuard() {
  const probe = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    // the installed app on a phone has no browser bars, so its tallest height is the full screen
    const fullScreen =
      Math.min(screen.width, screen.height) < 500 &&
      (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
    const tallest = new Map<number, number>();
    let focusTimer = 0;
    let settleTimer = 0;
    let frame = 0;

    const height = () => {
      const now = vv?.height ?? window.innerHeight;
      const max = Math.max(tallest.get(window.innerWidth) ?? 0, now);
      tallest.set(window.innerWidth, max);
      return { now, max };
    };
    /** how far above the bottom edge of the screen fixed things are drawn */
    const gap = () => {
      if (!probe.current || (vv && Math.abs(vv.scale - 1) > 0.01)) return 0;
      const { now, max } = height();
      const edge = (vv?.offsetTop ?? 0) + (fullScreen ? max : now);
      const lift = edge - probe.current.getBoundingClientRect().bottom;
      return lift > 24 ? Math.round(lift) : 0; // less is the normal bounce at the end of a page
    };
    const place = () => {
      const lift = gap();
      if (lift) root.style.setProperty("--bar-drop", `${lift}px`);
      else root.style.removeProperty("--bar-drop");
    };
    const settle = (nudge: boolean) => {
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (root.dataset.kb) return;
        if (nudge && gap()) {
          const y = window.scrollY;
          window.scrollTo(window.scrollX, y > 0 ? y - 1 : 1);
          window.scrollTo(window.scrollX, y);
        }
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(place);
      }, 140);
    };

    const onIn = (e: FocusEvent) => {
      if (!typing(e.target)) return;
      clearTimeout(focusTimer);
      root.dataset.kb = "1";
    };
    const release = (tries: number) => {
      if (typing(document.activeElement)) return; // moved on to the next field
      const { now, max } = height();
      if (max - now > 120 && tries > 0) {
        focusTimer = window.setTimeout(() => release(tries - 1), 100);
        return;
      }
      delete root.dataset.kb;
      settle(true);
    };
    const onOut = () => {
      clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => release(8), 150);
    };
    const onMove = () => settle(false);
    const onBack = () => settle(true);

    height();
    settle(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    vv?.addEventListener("resize", onBack);
    vv?.addEventListener("scroll", onMove);
    window.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("pageshow", onBack);
    document.addEventListener("visibilitychange", onBack);
    return () => {
      clearTimeout(focusTimer);
      clearTimeout(settleTimer);
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
      vv?.removeEventListener("resize", onBack);
      vv?.removeEventListener("scroll", onMove);
      window.removeEventListener("scroll", onMove);
      window.removeEventListener("pageshow", onBack);
      document.removeEventListener("visibilitychange", onBack);
      delete root.dataset.kb;
      root.style.removeProperty("--bar-drop");
    };
  }, []);

  return <div ref={probe} className="edge-probe" aria-hidden />;
}
