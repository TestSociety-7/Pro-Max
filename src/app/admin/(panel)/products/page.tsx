import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { getCustomProducts, getOffers, getProduct, getRack, getShelf } from "@/lib/db";
import { liveOffers, MAX_CUSTOM_PRODUCTS, productPic, shelfCat, shelfSort } from "@/lib/content";
import { ProductsBoard, type BoardRow } from "../../ProductsBoard";
import { IcPlus } from "../../icons";

/** All products on one screen: add a new one, open one to edit, or change it with one tap. */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  await requirePerm("products.manage");
  const [salad, rack, extras, shelf, offers, sp] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getShelf(), getOffers().catch(() => []), searchParams]);
  const place = (key: string) => ({ key, cat: shelfCat(shelf, key), banner: !shelf.noBanner.includes(key) });
  const rows = shelfSort<BoardRow>(
    [
      { ...place("salad"), name: salad.name || "ماكنة السلطة", img: "/product/cut-black-700.webp", cut: true, price: salad.price, offer: liveOffers(offers)[0]?.price ?? 0, shown: salad.enabled, out: salad.availability === "sold_out", edit: "/admin/product" },
      { ...place("rack"), name: rack.name || "منشر الغسيل", img: "/product/rack/cut-open-700.webp", cut: true, price: rack.price, offer: 0, shown: rack.enabled, out: rack.availability === "sold_out", edit: "/admin/product/rack" },
      ...extras.map((p) => {
        const pic = productPic(p);
        return { ...place(p.id), name: p.name || "منتج بدون اسم", img: pic.src, cut: pic.cut, price: p.price, offer: 0, shown: p.enabled, out: p.availability === "sold_out", edit: `/admin/product/p/${p.id}` };
      }),
    ],
    shelf,
  );
  const added = sp.added ? extras.find((p) => p.id === sp.added) : undefined;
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
            <small>صورة واسم وسعر، والتصميم والخلفية تلقائياً</small>
          </span>
        </Link>
      )}

      <ProductsBoard rows={rows} cats={shelf.cats} />
    </>
  );
}
