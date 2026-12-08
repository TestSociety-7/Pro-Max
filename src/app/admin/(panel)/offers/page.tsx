import { requirePerm } from "@/lib/auth";
import { getBundle, getOffers, getProduct, getSettings } from "@/lib/db";
import { formatMoney, toCents } from "@/lib/content";
import { OffersBoard } from "@/app/admin/OffersBoard";

export default async function OffersPage() {
  await requirePerm("products.manage");
  const [offers, product, settings, bundle] = await Promise.all([getOffers(), getProduct(), getSettings(), getBundle()]);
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
      <OffersBoard initialOffers={offers} initialBundle={bundle} unitPrice={product.price} serverNow={Date.now()} />
    </>
  );
}
