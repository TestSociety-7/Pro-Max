"use client";
// «سلتي» and «المفضلة», kept on the customer's phone (no account).

import { useEffect, useState } from "react";
import type { CartEntry } from "@/lib/cart";
import { NOTIFY_CHANGED } from "./customer";

const CART_KEY = "pm_cart";
const FAV_KEY = "pm_favs";
const CHANGE = "promax:cart";
const FAV_CHANGE = "promax:favs";
export const OPEN_CART = "promax:open-cart";
export const ADDED = "promax:added";
const SYNCED = "pm_saved";
const SENT_TO = "pm_saved_ep";

function read<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function cartEntries(): CartEntry[] {
  const a = read<CartEntry[]>(CART_KEY, []);
  return Array.isArray(a) ? a.filter((e) => e && typeof e.k === "string" && Number.isInteger(e.q) && e.q > 0) : [];
}

function save(list: CartEntry[]) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event(CHANGE));
}

export function addToCart(k: string, c = "", q = 1, max = 10, from?: DOMRect) {
  const list = cartEntries();
  const i = list.findIndex((e) => e.k === k && e.c === c);
  if (i >= 0) list[i] = { ...list[i], q: Math.min(max, list[i].q + q) };
  else list.push({ k, c, q: Math.min(max, q) });
  save(list);
  // a light tap in the hand (Android; iPhone browsers don't allow it)
  try {
    navigator.vibrate?.(14);
  } catch {}
  window.dispatchEvent(new CustomEvent(ADDED, { detail: { k, c, from: from ? { x: from.left + from.width / 2, y: from.top + from.height / 2 } : null } }));
}

export function setLine(index: number, patch: Partial<CartEntry>) {
  const list = cartEntries();
  if (!list[index]) return;
  const next = { ...list[index], ...patch };
  // the same product + colour twice becomes one line
  const dup = list.findIndex((e, j) => j !== index && e.k === next.k && e.c === next.c);
  if (dup >= 0) {
    list[dup] = { ...list[dup], q: list[dup].q + next.q };
    list.splice(index, 1);
  } else list[index] = next;
  save(list);
}

function removeLine(index: number) {
  const list = cartEntries();
  list.splice(index, 1);
  save(list);
}

/** Take a product out of the cart; its place, or -1. */
export function takeLine(k: string, c: string) {
  const i = cartEntries().findIndex((e) => e.k === k && e.c === c);
  if (i >= 0) removeLine(i);
  return i;
}

/** «تراجع»: a deleted product goes back to its place. */
export function putLine(entry: CartEntry, index: number) {
  const list = cartEntries();
  const same = list.find((e) => e.k === entry.k && e.c === entry.c);
  if (same) same.q = Math.max(same.q, entry.q);
  else list.splice(index, 0, entry);
  save(list);
}

/** One more or one less of a product, from its card on the home page (its last line when it has two colours). */
export function stepCart(k: string, d: 1 | -1, max: number) {
  const list = cartEntries();
  const i = list.findLastIndex((e) => e.k === k);
  if (i < 0) return;
  if (list[i].q + d < 1) removeLine(i);
  else setLine(i, { q: Math.min(max, list[i].q + d) });
}

/**
 * «اطلب مرة ثانية»: the old order's products join the cart, then the store opens on the order form,
 * or on the cart when something else was already in it.
 */
export function orderAgain(items: CartEntry[]) {
  const list = cartEntries();
  const mixed = list.some((e) => !items.some((x) => x.k === e.k && x.c === e.c));
  for (const it of items) {
    const same = list.find((e) => e.k === it.k && e.c === it.c);
    if (same) same.q = it.q;
    else list.push(it);
  }
  save(list);
  location.assign(`/?open=${mixed ? "cart" : "order"}`);
}

/** Have the store keep this phone's cart again after it changed on another page. */
export const keepCart = () => window.dispatchEvent(new Event(CHANGE));

export function clearCart() {
  save([]);
}

export function openCart() {
  window.dispatchEvent(new Event(OPEN_CART));
}

/** The cart, live (empty on the server so the first paint matches). */
export function useCart(): CartEntry[] {
  const [list, setList] = useState<CartEntry[]>([]);
  useEffect(() => {
    const on = () => setList(cartEntries());
    on();
    window.addEventListener(CHANGE, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(CHANGE, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return list;
}

export function useFavs(): [string[], (k: string) => void] {
  const [favs, setFavs] = useState<string[]>([]);
  useEffect(() => {
    const on = () => setFavs(read<string[]>(FAV_KEY, []).filter((x) => typeof x === "string"));
    on();
    window.addEventListener(FAV_CHANGE, on);
    return () => window.removeEventListener(FAV_CHANGE, on);
  }, []);
  const toggle = (k: string) => {
    const now = read<string[]>(FAV_KEY, []);
    const next = now.includes(k) ? now.filter((x) => x !== k) : [...now, k];
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event(FAV_CHANGE));
  };
  return [favs, toggle];
}

/**
 * The cart and the favourites are also kept by the store for this phone (person 2026-12-22): browsers
 * clear what a site keeps on the phone after some days, and then they come back from here.
 */
export function useKeepSaved() {
  useEffect(() => {
    // where this phone gets notifications, so the store can remind it of its cart
    let ep = "";
    const findEp = async () => {
      const reg = await navigator.serviceWorker?.getRegistration("/track").catch(() => undefined);
      ep = (await reg?.pushManager?.getSubscription().catch(() => null))?.endpoint ?? "";
      if (cartEntries().length && localStorage.getItem(SENT_TO) !== ep.slice(-24)) later();
    };
    let timer = 0;
    let dirty = false;
    const send = () => {
      if (!dirty) return;
      dirty = false;
      clearTimeout(timer);
      fetch("/api/saved", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ cart: cartEntries(), favs: read<string[]>(FAV_KEY, []), ep }) }).catch(() => {});
      try {
        localStorage.setItem(SENT_TO, ep.slice(-24));
      } catch {}
    };
    const later = () => {
      dirty = true;
      clearTimeout(timer);
      timer = window.setTimeout(send, 1500);
    };
    const start = async () => {
      try {
        if (localStorage.getItem(SYNCED)) return;
        const r = await fetch("/api/saved", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as { cart?: CartEntry[]; favs?: string[] };
        // only what this phone no longer has: a cart the customer emptied stays empty
        for (const [key, v, ev] of [[CART_KEY, d.cart, CHANGE], [FAV_KEY, d.favs, FAV_CHANGE]] as const) {
          if (localStorage.getItem(key) !== null || !v?.length) continue;
          localStorage.setItem(key, JSON.stringify(v));
          window.dispatchEvent(new Event(ev));
        }
        localStorage.setItem(SYNCED, "1");
        if (cartEntries().length || read<string[]>(FAV_KEY, []).length) later();
      } catch {}
    };
    start();
    const onPush = () => void findEp().catch(() => {});
    onPush();
    window.addEventListener(NOTIFY_CHANGED, onPush);
    window.addEventListener(CHANGE, later);
    window.addEventListener(FAV_CHANGE, later);
    window.addEventListener("pagehide", send);
    return () => {
      send();
      window.removeEventListener(NOTIFY_CHANGED, onPush);
      window.removeEventListener(CHANGE, later);
      window.removeEventListener(FAV_CHANGE, later);
      window.removeEventListener("pagehide", send);
    };
  }, []);
}
