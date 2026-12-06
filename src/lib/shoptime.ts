// Day boundaries in the shop's time zone (Asia/Jerusalem), for "today" / "this week" totals.
export const SHOP_TZ = "Asia/Jerusalem";

function offsetMs(at: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: SHOP_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Midnight (shop time) of the day `daysAgo` days before today, as an ISO string. */
export function shopDayStart(daysAgo = 0, now = new Date()): string {
  const off = offsetMs(now);
  const local = new Date(now.getTime() + off);
  const midnightLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysAgo);
  return new Date(midnightLocal - offsetMs(new Date(midnightLocal - off))).toISOString();
}

/** Start of the shop week (Sunday, as in Israel / Palestine). */
export function shopWeekStart(now = new Date()): string {
  const local = new Date(now.getTime() + offsetMs(now));
  return shopDayStart(local.getUTCDay(), now);
}
