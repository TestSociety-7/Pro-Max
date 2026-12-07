import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { getCustomProducts, getProduct, getRack } from "@/lib/db";
import { MAX_CUSTOM_PRODUCTS, mediaUrl } from "@/lib/content";
import { quickProduct } from "../../actions";
import { IcPlus } from "../../icons";

type Row = { key: string; name: string; img: string; price: number; incl: boolean; shown: boolean; out: boolean; edit: string; custom: boolean };

/** All products on one screen: add a new one, open one to edit, or show / hide with one tap. */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ added?: string }> }) {
  await requirePerm("products.manage");
  const [salad, rack, extras, sp] = await Promise.all([getProduct(), getRack(), getCustomProducts(), searchParams]);
  const rows: Row[] = [
    { key: "rack", name: rack.name || "منشر الغسيل", img: "/product/rack/cut-open-700.webp", price: rack.price, incl: rack.includesDelivery, shown: rack.enabled, out: rack.availability === "sold_out", edit: "/admin/product/rack", custom: false },
    { key: "salad", name: salad.name || "ماكنة السلطة", img: "/product/cut-black-700.webp", price: salad.price, incl: false, shown: true, out: salad.availability === "sold_out", edit: "/admin/product", custom: false },
    ...extras.map((p) => ({ key: p.id, name: p.name || "منتج بدون اسم", img: p.id === "vacuum" ? "/product/vacuum/cut-700.webp" : p.images[0] ? mediaUrl(p.images[0].thumb) : "", price: p.price, incl: p.includesDelivery, shown: p.enabled, out: p.availability === "sold_out", edit: `/admin/product/p/${p.id}`, custom: true })),
  ];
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
            <small>صورة، اسم، سعر… وجاهز خلال دقيقة</small>
          </span>
        </Link>
      )}

      <ul className="pl-grid">
        {rows.map((r) => (
          <li key={r.key} className={`pl-card${r.shown ? "" : " is-hidden"}`}>
            <Link href={r.edit} className="pl-main">
              <span className="pl-pic">
                {r.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.img} alt="" loading="lazy" />
                ) : null}
              </span>
              <span className="pl-info">
                <strong>{r.name}</strong>
                <span className="pl-price">{r.price > 0 ? `${r.price} ₪${r.incl ? " · شامل التوصيل" : ""}` : "بدون سعر"}</span>
                <span className="pl-tags">
                  <span className={`pl-tag ${r.shown ? "ok" : "off"}`}>{r.shown ? "ظاهر في المتجر" : "مخفي"}</span>
                  {r.out && <span className="pl-tag out">نفدت الكمية</span>}
                </span>
              </span>
              <span className="pl-edit">تعديل ‹</span>
            </Link>
            {r.custom && (
              <div className="pl-quick">
                <form action={quickProduct}>
                  <input type="hidden" name="id" value={r.key} />
                  <input type="hidden" name="op" value={r.shown ? "hide" : "show"} />
                  <button type="submit">{r.shown ? "إخفاء" : "إظهار"}</button>
                </form>
                <form action={quickProduct}>
                  <input type="hidden" name="id" value={r.key} />
                  <input type="hidden" name="op" value={r.out ? "in" : "out"} />
                  <button type="submit">{r.out ? "متوفر من جديد" : "نفدت الكمية"}</button>
                </form>
                <a href={`/?p=${r.key}`} target="_blank" rel="noopener">
                  عرض
                </a>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
