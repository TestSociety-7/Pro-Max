// «وضع الأعياد» (person 2026-12-23): the developer dresses the store for Christmas or New Year.
// It starts when chosen and ends by itself, so nobody has to remember to take the lights down.

export type SeasonMode = "off" | "christmas" | "newyear" | "auto";
/** What customers see now: the look, and the year that is starting. */
export type Season = { kind: "christmas" | "newyear"; year: number; /** snow or sparkles falling over the banner */ motion: boolean };
export type SeasonSetting = { mode: SeasonMode; motion: boolean; /** when it goes off by itself (ms) */ until: number };

/** Midnight in the shop on a winter day (UTC+2). */
const winterDay = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day, -2);

export const DEFAULT_SEASON: SeasonSetting = { mode: "newyear", motion: true, until: winterDay(2027, 1, 4) };

const isMode = (v: unknown): v is SeasonMode => v === "off" || v === "christmas" || v === "newyear" || v === "auto";

/** Christmas ends after 26 December, the other two after 3 January. */
export function seasonEnd(mode: SeasonMode, now = Date.now()): number {
  const y = new Date(now).getUTCFullYear();
  const ends = mode === "christmas" ? [winterDay(y, 12, 27), winterDay(y + 1, 12, 27)] : [winterDay(y, 1, 4), winterDay(y + 1, 1, 4)];
  return ends.find((e) => e > now)!;
}

export function cleanSeason(raw: unknown): SeasonSetting {
  const o = raw && typeof raw === "object" ? (raw as Partial<SeasonSetting>) : {};
  if (!isMode(o.mode)) return DEFAULT_SEASON;
  return { mode: o.mode, motion: o.motion !== false, until: Number(o.until) || 0 };
}

export function seasonNow({ mode, motion, until }: SeasonSetting, now = Date.now()): Season | null {
  if (mode === "off" || now >= until) return null;
  if (mode === "christmas") return { kind: "christmas", year: new Date(until).getUTCFullYear() + 1, motion };
  const year = new Date(until).getUTCFullYear();
  // «auto»: Christmas until the end of 25 December, then New Year
  return { kind: mode === "auto" && now < winterDay(year - 1, 12, 26) ? "christmas" : "newyear", year, motion };
}

/** The picture of the greeting card; the golden numbers are drawn for 2027 only. */
export const seasonPic = (kind: Season["kind"], year: number) => (kind === "newyear" && year === 2027 ? "/season/2027.webp" : "/season/gifts.webp");
