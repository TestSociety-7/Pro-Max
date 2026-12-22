// The store in three languages (person 2026-12-22). Every text is written once in Arabic, and that
// Arabic text is its own key: t("اطلب الآن"). Numbers and names inside a text are {0}, {1}…
// A text with no translation is shown in Arabic instead of an empty place.

export type Lang = "ar" | "he" | "en";
export const LANGS: { id: Lang; name: string; short: string; dir: "rtl" | "ltr"; locale: string }[] = [
  { id: "ar", name: "العربية", short: "ع", dir: "rtl", locale: "ar-u-nu-latn" },
  { id: "he", name: "עברית", short: "עב", dir: "rtl", locale: "he-IL" },
  { id: "en", name: "English", short: "EN", dir: "ltr", locale: "en-GB" },
];
export const LANG_COOKIE = "pm_lang";
export const LANG_HEADER = "x-pm-lang";
export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v);
export const langInfo = (l: Lang) => LANGS.find((x) => x.id === l) ?? LANGS[0];

/** Arabic text → its translation in one language. null = Arabic, nothing to translate. */
export type Dict = Record<string, string> | null;

const EMOJI = /^[\p{Extended_Pictographic}\uFE0F\s]+|[\p{Extended_Pictographic}\uFE0F\s]+$/gu;
const AR = /[\u0600-\u06ff]/;
export const hasArabic = (s: string) => AR.test(s);
const compiled = new WeakMap<object, [RegExp, string][]>();
/** Texts with {0} inside, to recognise a sentence the server already filled in. */
function patterns(d: Record<string, string>) {
  let list = compiled.get(d);
  if (!list) {
    list = Object.keys(d)
      .filter((k) => k.includes("{0}"))
      .map((k): [RegExp, string] => [new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d\}/g, "([\\s\\S]+?)")}$`), d[k]])
      .sort((a, b) => b[0].source.length - a[0].source.length);
    compiled.set(d, list);
  }
  return list;
}
const fill = (s: string, args: unknown[]) => s.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ""));

function look(d: Record<string, string>, s: string): string {
  if (!AR.test(s)) return s;
  const key = s.trim();
  if (Object.hasOwn(d, key)) return s.replace(key, () => d[key]);
  // the same text with an emoji before or after it
  const bare = key.replace(EMOJI, "");
  if (bare !== key && Object.hasOwn(d, bare)) return d[bare];
  for (const [re, to] of patterns(d)) {
    const m = key.match(re);
    if (!m) continue;
    const args = m.slice(1).map((x) => look(d, x));
    // half a sentence in another language reads worse than the whole one in Arabic
    if (!args.some(hasArabic)) return fill(to, args);
  }
  // names the shop puts together: «قطاعة السلطات · أسود × 2 + مقلى»
  for (const sep of ["\n", " + ", " · ", " × ", " | "]) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep).map((x) => look(d, x));
    if (sep === "\n" || !parts.some((x) => AR.test(x))) return parts.join(sep);
  }
  return s;
}

/** The store's name in the customer's language, also inside product names (person 2026-12-22). Shown text only: saved orders and the WhatsApp message keep the names as typed. */
const BRAND = "برو ماكس";
const brand = (d: Dict, s: string) => (/pro ?max/i.test(s) ? s.replace(/\b(?:Pro ?Max|PRO ?MAX)\b/g, () => (d ? (d[BRAND] ?? BRAND) : BRAND)) : s);

export function translate(d: Dict, s: string, args: unknown[] = []): string {
  return brand(d, words(d, s, args));
}
function words(d: Dict, s: string, args: unknown[]): string {
  if (!d) return args.length ? fill(s, args) : s;
  return args.length ? fill(Object.hasOwn(d, s) ? d[s] : s, args.map((a) => (typeof a === "string" ? look(d, a) : a))) : look(d, s);
}

/** Every text inside an object (product cards, offers…), translated; ids and addresses have no Arabic in them. */
export function translateDeep<T>(d: Dict, v: T): T {
  if (typeof v === "string") return translate(d, v) as T;
  if (Array.isArray(v)) return v.map((x) => translateDeep(d, x)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, translateDeep(d, x)])) as T;
  return v;
}

/** The address of a page in one language. Arabic is the plain address. */
export const langHref = (path: string, l: Lang) => (l === "ar" ? path : `${path}${path.includes("?") ? "&" : "?"}lang=${l}`);
