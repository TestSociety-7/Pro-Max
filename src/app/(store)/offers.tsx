"use client";

import type { OfferTheme } from "@/lib/content";
import { locale } from "./lang";

export type OfferView = {
  id: string;
  title: string;
  quantity: number;
  priceCents: number;
  includesDelivery: boolean;
  badge: string;
  theme: OfferTheme;
  /** epoch ms when the offer ends, 0 = no end */
  endsAt: number;
  /** old price typed by the admin, struck through; 0 = not shown */
  wasCents: number;
};

export const OFFER_EVENT = "promax:offer";

export function chooseOffer(id: string) {
  window.dispatchEvent(new CustomEvent(OFFER_EVENT, { detail: id }));
}

export function money(cents: number, currency: string) {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat(locale(), {
      style: "currency",
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return String(amount);
  }
}

/** The rack + salad maker bundle, shown on both product pages. */
export type BundleView = {
  title: string;
  priceCents: number;
  wasCents: number;
  includesDelivery: boolean;
  badge: string;
  endsAt: number;
  /** the two products' photos */
  imgs: string[];
};
