/**
 * Product texts are shown without emojis (person 2026-12-09: "a more beautiful, modern look").
 * Features get a line icon instead (FeatureIcon). The fixed WhatsApp order message is not
 * touched by this: it is built from its own lines.
 */
const EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}])/gu;

export function noEmoji(s: string): string {
  if (!s) return s;
  return s
    .replace(EMOJI, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]+|[ \t]+$/gm, "")
    .trim();
}

/** The same object with every text inside it cleaned (names, intros, features, labels). */
export function noEmojiDeep<T>(v: T): T {
  if (typeof v === "string") return noEmoji(v) as T;
  if (Array.isArray(v)) return v.map(noEmojiDeep).filter((x) => x !== "") as T;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = /^(full|thumb|src|id|key|image|url|img)$/i.test(k) ? x : noEmojiDeep(x);
    return out as T;
  }
  return v;
}
