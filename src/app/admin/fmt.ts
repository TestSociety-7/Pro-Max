// Admin dates are shown in local shop time.
import { SHOP_TZ } from "@/lib/shoptime";

export function fmtDate(iso: string, withYear = false) {
  return new Date(iso).toLocaleString("ar-u-nu-latn", {
    timeZone: SHOP_TZ,
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** «اليوم 11:27 م», «أمس 09:20 م», or the date for older ones: easier to read in a list */
export function fmtWhen(iso: string) {
  const day = dayKey(iso);
  const near = day === dayKey(new Date()) ? "اليوم" : day === dayKey(new Date(Date.now() - 86_400_000)) ? "أمس" : "";
  if (!near) return fmtDate(iso);
  return `${near} ${new Date(iso).toLocaleTimeString("ar-u-nu-latn", { timeZone: SHOP_TZ, hour: "2-digit", minute: "2-digit" })}`;
}

/** day and month only */
export function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString("ar-u-nu-latn", { timeZone: SHOP_TZ, day: "numeric", month: "short" });
}

export function dayKey(iso: string | Date) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: SHOP_TZ });
}

/** Choices for «تنظيف الطلبات»: keep the last N days (today counts as one), delete the rest. */
export const KEEP_DAYS = [2, 3, 5] as const;
export type KeepDays = (typeof KEEP_DAYS)[number];
export function isKeepDays(v: unknown): v is KeepDays {
  return KEEP_DAYS.includes(Number(v) as KeepDays);
}

/** 00:00 shop time, (days - 1) days ago, as an ISO string: orders created before it are deleted.
 *  days = 2 keeps today + yesterday. */
export function keepFromIso(days: number, now = new Date()) {
  const [y, m, d] = dayKey(now).split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d - (days - 1)); // midnight UTC of that date
  // shift by the shop's UTC offset on that day (handles summer/winter time)
  const local = new Date(new Date(guess).toLocaleString("en-US", { timeZone: SHOP_TZ }));
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess - (local.getTime() - utc.getTime())).toISOString();
}

/** «3 أيام و 4 ساعات»: how long is left, in the two biggest units. */
export function leftText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor(min / 60) % 24;
  const say = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : many}`);
  const days = say(d, "يوم", "يومان", "أيام", "يوماً");
  const hours = say(h, "ساعة", "ساعتان", "ساعات", "ساعة");
  if (d) return h ? `${days} و${/^\d/.test(hours) ? " " : ""}${hours}` : days;
  if (h) return hours;
  return say(min, "دقيقة", "دقيقتان", "دقائق", "دقيقة");
}
