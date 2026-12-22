// Admin dates are shown in local shop time.
export const ADMIN_TZ = "Asia/Jerusalem";

export function fmtDate(iso: string, withYear = false) {
  return new Date(iso).toLocaleString("ar-u-nu-latn", {
    timeZone: ADMIN_TZ,
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** day and month only */
export function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString("ar-u-nu-latn", { timeZone: ADMIN_TZ, day: "numeric", month: "short" });
}

export function dayKey(iso: string | Date) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: ADMIN_TZ });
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
  const local = new Date(new Date(guess).toLocaleString("en-US", { timeZone: ADMIN_TZ }));
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess - (local.getTime() - utc.getTime())).toISOString();
}
