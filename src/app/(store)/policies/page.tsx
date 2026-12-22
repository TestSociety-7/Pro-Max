import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_SETTINGS } from "@/lib/content";
import { getSettings } from "@/lib/db";
import { langHref } from "@/lib/i18n/core";
import { SubPage } from "../StoreTop";
import { getI18n } from "@/lib/i18n/server";
import { policyParts } from "./parts";

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getI18n();
  return {
    title: `${t("التوصيل والإرجاع والكفالة")} | ${t("برو ماكس")}`,
    alternates: { canonical: langHref("/policies", lang), languages: { ar: "/policies", he: langHref("/policies", "he"), en: langHref("/policies", "en"), "x-default": "/policies" } },
  };
}

/** One simple page with what the admin wrote (person 2026-12-22). */
export default async function Policies() {
  const [settings, { t }] = await Promise.all([getSettings().catch(() => DEFAULT_SETTINGS), getI18n()]);
  const parts = policyParts(settings);
  if (!parts.length) notFound();
  return (
    <SubPage>
      <h1 className="plc-title">{t("التوصيل والإرجاع والكفالة")}</h1>
      {parts.map((p) => (
        <section key={p.id} id={p.id} className="track-card">
          <h2>{t(p.title)}</h2>
          <p className="plc-text" dir="auto">{t(p.text)}</p>
        </section>
      ))}
      <a href="/" className="btn btn-ghost track-back">
        {t("العودة للمتجر")}
      </a>
    </SubPage>
  );
}
