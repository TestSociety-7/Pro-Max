import { getI18n } from "@/lib/i18n/server";
import { SubPage } from "./StoreTop";

/** A wrong or old link still leads back to the products. */
export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <SubPage>
      <section className="track-card oops">
        <h1>{t("الصفحة غير موجودة")}</h1>
        <p>{t("ربما الرابط قديم أو ناقص. كل المنتجات بانتظارك في المتجر.")}</p>
        <a href="/" className="btn btn-primary">
          {t("العودة للمتجر")}
        </a>
      </section>
    </SubPage>
  );
}
