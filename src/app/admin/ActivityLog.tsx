"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

type Item = { k: "open" | "press" | "change" | "search" | "call" | "whatsapp"; p: string; l?: string; o?: number; at: number };

const queue: Item[] = [];
let timer = 0;

function flush() {
  clearTimeout(timer);
  timer = 0;
  while (queue.length) {
    const now = Date.now();
    const body = JSON.stringify(queue.splice(0, 40).map(({ at, ...e }) => ({ ...e, ago: now - at })));
    // a beacon still arrives when the tap leaves the page (call, WhatsApp, closing the app)
    if (!navigator.sendBeacon?.("/api/admin-activity", body)) fetch("/api/admin-activity", { method: "POST", body, keepalive: true }).catch(() => {});
  }
}
function add(e: Omit<Item, "at">) {
  queue.push({ ...e, at: Date.now() });
  if (!timer) timer = window.setTimeout(flush, 1500);
}

const clean = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();

/** the order a control belongs to: its card in a list, or the order page it is on */
function orderOf(el: Element): number | undefined {
  const own = Number(el.closest("[data-order]")?.getAttribute("data-order"));
  if (own) return own;
  const href = el.closest(".swipe-row")?.querySelector("a.order-row")?.getAttribute("href") ?? window.location.pathname;
  return Number(/\/(?:orders|driver)\/(\d+)$/.exec(href)?.[1]) || undefined;
}
function fieldLabel(el: HTMLInputElement | HTMLSelectElement): string {
  const own = el.getAttribute("aria-label") || clean(el.labels?.[0]?.innerText) || el.labels?.[0]?.title || el.name;
  return clean(own).slice(0, 60);
}

/**
 * Audit log of everything an account does in the panel (person 2026-12-22): pages and orders opened, buttons
 * pressed, choices changed, searches. What is typed in fields is never sent. Saved changes are written in the log
 * by the server itself, with their details; controls marked data-logged are fully covered there.
 */
export function ActivityLog() {
  const path = usePathname() ?? "/admin";

  useEffect(() => {
    add({ k: "open", p: path });
  }, [path]);

  useEffect(() => {
    let typing = 0;
    const here = () => window.location.pathname;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, a, summary, [role=button]");
      if (!el || el.closest("[data-logged]")) return;
      if (el instanceof HTMLAnchorElement && el.target !== "_blank" && el.origin === window.location.origin && el.pathname !== here()) return; // shows as «open»
      const label = clean(el.getAttribute("aria-label") || (el as HTMLElement).innerText || (el as HTMLElement).title).slice(0, 100);
      const href = el.getAttribute("href") ?? "";
      const k = href.startsWith("tel:") ? "call" : /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href) ? "whatsapp" : "press";
      if (label) add({ k, p: here(), l: label, o: orderOf(el) });
      if (k !== "press") flush(); // the phone is about to switch to another app
    };
    const onChange = (e: Event) => {
      const el = e.target;
      if (el instanceof HTMLSelectElement) add({ k: "change", p: here(), l: `${fieldLabel(el)}: ${clean(el.selectedOptions[0]?.text)}`, o: orderOf(el) });
      else if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio"))
        add({ k: "change", p: here(), l: el.type === "radio" ? fieldLabel(el) : `${fieldLabel(el)}: ${el.checked ? "تشغيل" : "إيقاف"}`, o: orderOf(el) });
    };
    const onInput = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.name !== "q") return;
      clearTimeout(typing);
      typing = window.setTimeout(() => {
        const q = clean(el.value);
        if (q) add({ k: "search", p: here(), l: q.slice(0, 80) });
      }, 1200);
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(typing);
      flush();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("change", onChange, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, []);
  return null;
}
