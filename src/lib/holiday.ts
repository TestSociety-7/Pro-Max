// «عروض الأعياد» (person 2026-12-24): Christmas and New Year prices, ready in the admin and off until
// the developer or the owner switches them on. The normal prices are never changed: when the
// holiday is over (or switched off) they are simply back.

import { type Discount, type Discounts, MAX_CUSTOM_PRODUCTS } from "./content";
import { seasonEnd } from "./season";

export type HolidayKind = "christmas" | "newyear";
export type HolidaySale = { /** when it ends by itself (ms); 0 = switched off */ until: number; /** product → holiday price; null = never saved, the suggestions are used */ prices: Record<string, number> | null };
export type Holidays = Record<HolidayKind, HolidaySale>;
export const HOLIDAYS: HolidayKind[] = ["christmas", "newyear"];

export const HOLIDAY_NAME: Record<HolidayKind, string> = { christmas: "عروض الكريسماس", newyear: "عروض رأس السنة" };

export const isHoliday = (v: unknown): v is HolidayKind => v === "christmas" || v === "newyear";

function cleanSale(raw: unknown): HolidaySale {
  const o = raw && typeof raw === "object" ? (raw as Partial<HolidaySale>) : {};
  if (!o.prices || typeof o.prices !== "object") return { until: 0, prices: null };
  const prices: Record<string, number> = {};
  for (const [key, v] of Object.entries(o.prices).slice(0, MAX_CUSTOM_PRODUCTS + 2)) {
    const n = Math.round(Number(v) * 100) / 100;
    if (/^[a-z0-9-]{1,40}$/i.test(key) && n > 0 && n <= 1_000_000) prices[key] = n;
  }
  return { until: Math.max(0, Math.round(Number(o.until)) || 0), prices };
}

export function cleanHolidays(raw: unknown): Holidays {
  const o = raw && typeof raw === "object" ? (raw as Partial<Holidays>) : {};
  return { christmas: cleanSale(o.christmas), newyear: cleanSale(o.newyear) };
}

/** The holiday customers see now. New Year waits for Christmas to end when both are on. */
export function holidayNow(h: Holidays, now = Date.now()): HolidayKind | null {
  return HOLIDAYS.find((k) => now < h[k].until && h[k].prices) ?? null;
}

/** The year that is starting: 2027 for the holidays of December 2026. */
export const holidayYear = (kind: HolidayKind, now = Date.now()) => new Date(seasonEnd(kind, now)).getUTCFullYear() + (kind === "christmas" ? 1 : 0);

/** A first price to start from: 10% less for Christmas, 15% for New Year, to the nearest 5 shekels. */
export const SUGGESTED_OFF: Record<HolidayKind, number> = { christmas: 10, newyear: 15 };
export const holidayPrice = (price: number, percent: number) => Math.max(1, Math.min(Math.round((price * (1 - percent / 100)) / 5) * 5 || 1, price));

export type RunningDiscount = Discount & { holiday: HolidayKind | null };

/** The discount each product has at one moment: the quick one or the holiday's, whichever is cheaper. */
export function runningDiscounts(sales: Discounts, h: Holidays, now = Date.now()): Record<string, RunningDiscount> {
  const out: Record<string, RunningDiscount> = {};
  for (const [key, d] of Object.entries(sales)) if (now < d.endsAt) out[key] = { ...d, holiday: null };
  const kind = holidayNow(h, now);
  if (kind) for (const [key, price] of Object.entries(h[kind].prices ?? {})) if (!out[key] || price < out[key].price) out[key] = { price, endsAt: h[kind].until, holiday: kind };
  return out;
}

/** The holidays as they would be with `kind` switched on alone: its saved prices, or the suggestions. */
export function previewHoliday(h: Holidays, kind: HolidayKind, products: { key: string; price: number }[], now = Date.now()): Holidays {
  const prices = h[kind].prices ?? Object.fromEntries(products.filter((p) => p.price > 0).map((p) => [p.key, holidayPrice(p.price, SUGGESTED_OFF[kind])]));
  const off: HolidaySale = { until: 0, prices: null };
  return { christmas: off, newyear: off, [kind]: { until: seasonEnd(kind, now), prices } };
}
