import type { Metadata } from "next";
import { LookupForm, SavedOrders } from "./TrackLookup";
import { InstallCard } from "../CustomerApp";
import { LangSwitch } from "../lang";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t("طلباتي"), robots: { index: false } };
}

export default async function TrackLookupPage() {
  const { t } = await getI18n();
  return (
    <main className="track-page">
      <div className="track-top">
      <a href="/" className="track-brand" aria-label={t("العودة للمتجر")}>
        <span className="track-logo">PRO MAX</span>
      </a>
      <LangSwitch />
      </div>
      <SavedOrders />
      <section className="track-card">
        <p className="track-eyebrow">{t("بدون حساب وبدون كلمة مرور")}</p>
        <h2>{t("ابحث عن طلبك")}</h2>
        <p className="track-muted">{t("اكتب رقم الهاتف الذي طلبت به، وتظهر كل طلباتك.")}</p>
        <LookupForm />
      </section>
      <InstallCard />
      <a href="/" className="btn btn-ghost track-back">
        {t("العودة للمتجر")}
      </a>
    </main>
  );
}
