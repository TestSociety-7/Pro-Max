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

export function dayKey(iso: string | Date) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: ADMIN_TZ });
}

/** Start of yesterday (00:00 shop time) as an ISO string: orders created before it are "older than 2 days". */
export function yesterdayStartIso(now = new Date()) {
  const [y, m, d] = dayKey(now).split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d - 1); // midnight UTC of yesterday's date
  // shift by the shop's UTC offset on that day (handles summer/winter time)
  const local = new Date(new Date(guess).toLocaleString("en-US", { timeZone: ADMIN_TZ }));
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess - (local.getTime() - utc.getTime())).toISOString();
}
