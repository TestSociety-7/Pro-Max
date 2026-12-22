import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { readContent } from "../db";
import { DICT } from "./dict";
import { isLang, LANG_COOKIE, LANG_HEADER, langInfo, translate, translateDeep, type Dict, type Lang } from "./core";

/** Translations the admin typed (Admin → الترجمة), kept in the content row "i18n". */
export type AdminTexts = Record<string, { he?: string; en?: string }>;
export async function getAdminTexts(): Promise<AdminTexts> {
  const v = await readContent("i18n");
  return v && typeof v === "object" && !Array.isArray(v) ? (v as AdminTexts) : {};
}

const built: Record<"he" | "en", Record<string, string>> = { he: {}, en: {} };
for (const [ar, he, en] of DICT) {
  built.he[ar] = he;
  built.en[ar] = en;
}
export const builtIn = (lang: "he" | "en", text: string): string => built[lang][text.trim()] ?? "";

/** What the admin typed wins over the texts shipped with the site. */
export const mergeTexts = (lang: "he" | "en", mine: AdminTexts): Record<string, string> => ({
  ...built[lang],
  ...Object.fromEntries(Object.entries(mine).flatMap(([k, v]) => (v?.[lang] ? [[k, v[lang]]] : []))),
});
export async function dictOf(lang: Lang): Promise<Dict> {
  return lang === "ar" ? null : mergeTexts(lang, await getAdminTexts().catch(() => ({})));
}

/** The language this customer picked, and its translator. One read per page. */
export const getI18n = cache(async () => {
  const c = (await headers()).get(LANG_HEADER) ?? (await cookies()).get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(c) ? c : "ar";
  const dict = await dictOf(lang);
  return {
    lang,
    dict,
    ...langInfo(lang),
    t: (s: string, ...args: unknown[]) => translate(dict, s, args),
    td: <T,>(v: T) => translateDeep(dict, v),
  };
});
