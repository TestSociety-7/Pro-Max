import { requirePerm } from "@/lib/auth";
import { textGroups } from "@/lib/i18n/texts";
import { Translations } from "../../Translations";

/** The store's own texts in Hebrew and English, the missing ones first (person 2026-12-22). */
export default async function TranslationsPage() {
  await requirePerm("products.manage");
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">المحتوى</p>
          <h1>الترجمة</h1>
        </div>
      </div>
      <Translations groups={await textGroups()} />
    </>
  );
}
