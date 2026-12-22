"use client";

import { useEffect, useRef } from "react";

export type OfferView = {
  id: string;
  title: string;
  quantity: number;
  priceCents: number;
  includesDelivery: boolean;
  badge: string;
  theme: "standard" | "blackfriday";
  /** epoch ms when the offer ends, 0 = no end */
  endsAt: number;
  /** what the same items cost without the offer (units + cheapest delivery), for the strike-through */
  normalCents: number;
};

export const OFFER_EVENT = "promax:offer";

export function chooseOffer(id: string) {
  window.dispatchEvent(new CustomEvent(OFFER_EVENT, { detail: id }));
}

export function money(cents: number, currency: string) {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat("ar-u-nu-latn", {
      style: "currency",
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return String(amount);
  }
}

/** Pointer / device tilt for one 3D card. */
export function useTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const apply = (x: number, y: number) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
        el.style.setProperty("--mx", `${((x + 1) * 50).toFixed(1)}%`);
        el.style.setProperty("--my", `${((y + 1) * 50).toFixed(1)}%`);
      });
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      apply(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const onLeave = () => apply(0, 0);
    // phones: follow scroll position for a gentle parallax tilt
    const onScroll = () => {
      if (!matchMedia("(hover: none)").matches) return;
      const r = el.getBoundingClientRect();
      const t = (r.top + r.height / 2) / innerHeight - 0.5;
      apply(Math.max(-1, Math.min(1, t * 0.6)) * 0.6, Math.max(-1, Math.min(1, t)) * 0.8);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      removeEventListener("scroll", onScroll);
    };
  }, []);
  return ref;
}

/** The rack + salad maker bundle, shown on both product pages. */
export type BundleView = {
  title: string;
  priceCents: number;
  includesDelivery: boolean;
  badge: string;
  endsAt: number;
  rackName: string;
};
