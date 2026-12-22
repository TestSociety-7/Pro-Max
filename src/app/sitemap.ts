import type { MetadataRoute } from "next";
import { shelfCat } from "@/lib/content";
import { getCustomProducts, getProduct, getRack, getSettings, getShelf } from "@/lib/db";
import { langHref } from "@/lib/i18n/core";
import { SITE_URL } from "@/lib/site";
import { hasPolicies } from "./(store)/policies/parts";

export const dynamic = "force-dynamic";

/** Every product and category shown on the store, in the three languages. A new one joins by itself. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const page = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({
    url: SITE_URL + path,
    changeFrequency: "weekly",
    priority,
    // "&" has to be written this way inside the file
    alternates: { languages: Object.fromEntries((["ar", "he", "en"] as const).map((l) => [l, (SITE_URL + langHref(path, l)).replace(/&/g, "&amp;")])) },
  });
  try {
    const [product, rack, extras, shelf, settings] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getShelf(), getSettings()]);
    const keys = [...(product.enabled ? ["salad"] : []), ...(rack.enabled ? ["rack"] : []), ...extras.filter((x) => x.enabled && x.name.trim() && x.images.length).map((x) => x.id)];
    return [
      page("/", 1),
      ...keys.map((k) => page(`/?p=${k}`, 0.9)),
      ...shelf.cats.filter((c) => keys.some((k) => shelfCat(shelf, k) === c.id)).map((c) => page(`/?cat=${c.id}`, 0.7)),
      ...(hasPolicies(settings) ? [page("/policies", 0.3)] : []),
    ];
  } catch {
    return [page("/", 1)];
  }
}
