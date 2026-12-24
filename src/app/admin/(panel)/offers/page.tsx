import { requirePerm } from "@/lib/auth";
import { getBundle, getCustomProducts, getDiscounts, getHolidays, getOffers, getProduct, getRack, getSettings, getShelf } from "@/lib/db";
import { formatMoney, liveOffers, photoPic, productPic, RACK_PHOTOS, SALAD_PHOTOS, shelfSort, toCents } from "@/lib/content";
import { OffersBoard } from "@/app/admin/OffersBoard";
import { HolidayOffers } from "@/app/admin/HolidayOffers";
import { QuickSale, type SaleRow } from "@/app/admin/QuickSale";

export default async function OffersPage() {
  await requirePerm("products.manage");
  const [offers, product, settings, bundle, rack, extras, shelf, sales, holidays] = await Promise.all([getOffers(), getProduct(), getSettings(), getBundle(), getRack(), getCustomProducts(), getShelf(), getDiscounts(), getHolidays()]);
  const why = (price: number, enabled: boolean) => (!price ? "بدون سعر" : enabled ? "" : "مخفي من المتجر");
  const rows = shelfSort<SaleRow>(
    [
      // the salad maker's price comes from its offer while one is on
      { key: "salad", name: product.name, img: photoPic(product.images[0] ?? SALAD_PHOTOS[0]).src, price: product.price, no: liveOffers(offers).length ? "عليه عرض من القائمة بالأسفل" : why(product.price, product.enabled) },
      { key: "rack", name: rack.name, img: photoPic(rack.images[0] ?? RACK_PHOTOS[0]).src, price: rack.price, no: why(rack.price, rack.enabled) },
      ...extras.map((x) => ({ key: x.id, name: x.name, img: productPic(x).src, price: x.price, no: why(x.price, x.enabled) })),
    ],
    shelf,
  );
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">المبيعات</p>
          <h1>العروض والباقات</h1>
        </div>
      </div>
      <p className="lead">
        شغّل أو أوقف أي عرض بلمسة واحدة، والتغيير يظهر في المتجر فوراً.
        {product.price > 0 && <> سعر القطعة الواحدة حالياً {formatMoney(toCents(product.price), settings.currencyCode)}.</>}
      </p>
      <HolidayOffers rows={rows} initial={holidays} serverNow={Date.now()} />
      <QuickSale rows={rows} initial={sales} serverNow={Date.now()} />
      <OffersBoard initialOffers={offers} initialBundle={bundle} unitPrice={product.price} bundlePrice={product.price + rack.price} serverNow={Date.now()} />
    </>
  );
}
