"use client";
// «سلتي» and «المفضلة», kept on the customer's phone (no account).

import { useEffect, useState } from "react";
import type { CartEntry } from "@/lib/cart";

const CART_KEY = "pm_cart";
const FAV_KEY = "pm_favs";
const CHANGE = "promax:cart";
const FAV_CHANGE = "promax:favs";
export const OPEN_CART = "promax:open-cart";
export const ADDED = "promax:added";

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

export function removeLine(index: number) {
  const list = cartEntries();
  list.splice(index, 1);
  save(list);
}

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
