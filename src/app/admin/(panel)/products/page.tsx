import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { getCustomProducts, getDiscounts, getHolidays, getOffers, getProduct, getRack, getShelf } from "@/lib/db";
import { emptyKeys } from "@/lib/stock";
import { textGroups } from "@/lib/i18n/texts";
import { BANNER_PHRASE, bannerPlace, mediaUrl, type Discounts, liveOffers, MAX_CUSTOM_PRODUCTS, photoPic, productPic, RACK_PHOTOS, SALAD_PHOTOS, shelfCat, shelfSort } from "@/lib/content";
import { ProductsBoard, type BoardRow } from "../../ProductsBoard";
import { BannerEditor } from "../../BannerEditor";
import { PromoEditor } from "../../PromoEditor";
import { cleanHolidays, runningDiscounts } from "@/lib/holiday";
import { IcPlus } from "../../icons";

/** All products on one screen: add a new one, open one to edit, or change it with one tap. */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  await requirePerm("products.manage");
  const [salad, rack, extras, shelf, offers, sp, texts, quick, holidays, empty] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getShelf(), getOffers().catch(() => []), searchParams, textGroups().catch(() => []), getDiscounts().catch(() => ({}) as Discounts), getHolidays().catch(() => cleanHolidays(null)), emptyKeys().catch(() => new Set<string>())]);
  const now = Date.now();
  const sales = runningDiscounts(quick, holidays, now);
  const place = (key: string) => ({ key, cat: shelfCat(shelf, key), banner: !shelf.noBanner.includes(key), sale: sales[key]?.price ?? 0 });
  const rows = shelfSort<BoardRow>(
    [
      { ...place("salad"), name: salad.name || "ماكنة السلطة", img: photoPic(salad.images[0] ?? SALAD_PHOTOS[0]).src, cut: false, price: salad.price, offer: liveOffers(offers)[0]?.price ?? 0, shown: salad.enabled, out: salad.availability === "sold_out", edit: "/admin/product" },
      { ...place("rack"), name: rack.name || "منشر الغسيل", img: photoPic(rack.images[0] ?? RACK_PHOTOS[0]).src, cut: false, price: rack.price, offer: 0, shown: rack.enabled, out: rack.availability === "sold_out", edit: "/admin/product/rack" },
      ...extras.map((p) => {
        const pic = productPic(p);
        return { ...place(p.id), name: p.name || "منتج بدون اسم", img: pic.src, cut: pic.cut, price: p.price, offer: 0, shown: p.enabled, out: p.availability === "sold_out", edit: `/admin/product/p/${p.id}` };
      }),
    ],
    shelf,
  );
  const added = sp.added ? extras.find((p) => p.id === sp.added) : undefined;
  const untranslated = texts.reduce((n, g) => n + g.rows.filter((r) => !r.ok).length, 0);
  const full = extras.length >= MAX_CUSTOM_PRODUCTS;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">المحتوى</p>
          <h1>المنتجات</h1>
        </div>
      </div>

      {added && (
        <p className="a-msg a-msg-ok added-note" role="status">
          تمت إضافة «{added.name}» إلى المتجر.{" "}
          <a href={`/?p=${added.id}`} target="_blank" rel="noopener">
            شاهده في المتجر ←
          </a>
        </p>
      )}

      {full ? (
        <p className="a-hint">وصلت إلى الحد الأقصى ({MAX_CUSTOM_PRODUCTS} منتجاً مضافاً). احذف منتجاً لإضافة غيره.</p>
      ) : (
        <Link href="/admin/product/new" className="pl-add">
          <span className="pl-add-ic">
            <IcPlus />
          </span>
          <span>
            <strong>إضافة منتج جديد</strong>
            <small>صورة واسم وسعر، والباقي تلقائياً</small>
          </span>
        </Link>
      )}

      <Link href="/admin/translations" className="tr-link">
        الترجمة: عبراني وإنجليزي
        <small>{untranslated ? `${untranslated} نص ينقصه ترجمة` : "كل النصوص مترجمة"}</small>
      </Link>

      <BannerEditor
        off={shelf.banner.off}
        rows={rows
          .map((r) => ({
            key: r.key,
            name: r.name,
            img: r.img,
            own: shelf.banner.img[r.key] ? mediaUrl(shelf.banner.img[r.key].thumb) : "",
            phrase: shelf.phrase[r.key] ?? "",
            first: BANNER_PHRASE[r.key] ?? r.name,
            on: r.banner,
            why: !r.shown ? "المنتج مخفي" : r.out || empty.has(r.key) ? "نفدت الكمية" : "",
            at: bannerPlace(shelf, r.key),
          }))
          .sort((a, b) => a.at - b.at)}
      />
      <ProductsBoard rows={rows} cats={shelf.cats} />
      <PromoEditor promo={shelf.promo} products={rows.map((r) => ({ key: r.key, name: r.name }))} cats={shelf.cats} />
    </>
  );
}
