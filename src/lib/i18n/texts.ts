import "server-only";
import { getBundle, getCustomProducts, getOffers, getProduct, getRack, getSettings, getShelf } from "../db";
import { DELIVERY_ZONES } from "../content";
import { hasArabic, translate } from "./core";
import { getAdminTexts, mergeTexts } from "./server";

export type TextRow = { text: string; he: string; en: string; /** the text reads right in both languages */ ok: boolean };
export type TextGroup = { title: string; rows: TextRow[] };

/** Every text the admin wrote and customers read, with its Hebrew and English (Admin → الترجمة). */
export async function textGroups(): Promise<TextGroup[]> {
  const [s, salad, rack, extras, offers, bundle, shelf, mine] = await Promise.all([
    getSettings(), getProduct(), getRack(), getCustomProducts(), getOffers(), getBundle(), getShelf(), getAdminTexts(),
  ]);
  const dicts = { he: mergeTexts("he", mine), en: mergeTexts("en", mine) };
  const seen = new Set<string>();
  const group = (title: string, texts: (string | undefined)[]): TextGroup => ({
    title,
    rows: texts.flatMap((x) => {
      const text = (x ?? "").trim();
      if (!hasArabic(text) || seen.has(text)) return [];
      seen.add(text);
      const [he, en] = (["he", "en"] as const).map((l) => translate(dicts[l], text)).map((v) => (hasArabic(v) ? "" : v));
      return [{ text, he, en, ok: !!he && !!en }];
    }),
  });
  return [
    group("الأقسام والبانر", [...shelf.cats.map((c) => c.name), shelf.promo.title, shelf.promo.line]),
    ...extras.toReversed().map((p) => group(p.name, [p.name, shelf.phrase[p.id], p.badge, p.intro, p.warranty, ...p.features])),
    group(salad.name, [salad.name, shelf.phrase.salad, salad.headline, salad.subheadline, salad.keyBenefit, salad.warranty, ...salad.colors.map((c) => c.label), ...salad.benefits, ...salad.faqs.flatMap((f) => [f.q, f.a])]),
    group(rack.name, [rack.name, shelf.phrase.rack, rack.badge, rack.intro, rack.warranty, ...rack.features]),
    group("العروض", [bundle.title, bundle.badge, ...offers.flatMap((o) => [o.title, o.badge])]),
    group("الإعدادات والسياسات", [s.storeName, s.announcement, s.deliveryEstimate, s.priceLabel, ...DELIVERY_ZONES.map((z) => z.label), s.policyDelivery, s.policyWarranty, s.returnsPolicy, s.policyPrivacy]),
  ].filter((g) => g.rows.length);
}
