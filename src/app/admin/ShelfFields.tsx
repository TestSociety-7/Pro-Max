import Link from "next/link";
import { shelfCat, type Shelf } from "@/lib/content";
import { f } from "./fieldProps";
import { Field } from "./AdminForm";

/** Where the product shows in the store: its category and the big banner. Used by every product form. */
export function ShelfFields({ shelf, k }: { shelf: Shelf; /** the product's key ("" = new) */ k: string }) {
  return (
    <>
      <Field name="cat" label="القسم" hint="يظهر المنتج تحت هذا القسم في الصفحة الرئيسية.">
        <select {...f("cat")} defaultValue={k ? shelfCat(shelf, k) : ""}>
          <option value="">بدون قسم</option>
          {shelf.cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="a-field toggles">
        <label className="switch">
          <input type="checkbox" name="banner" defaultChecked={!k || !shelf.noBanner.includes(k)} />
          <span aria-hidden />
          يظهر في البانر الكبير أعلى الرئيسية
        </label>
      </div>
      <Field name="phrase" label="كلمات البانر (اختياري)" hint="كلمتان أو ثلاث بخط كبير فوق المنتج، مثال: قهوة أسرع. فارغ = اسم المنتج.">
        <input {...f("phrase")} defaultValue={shelf.phrase[k] ?? ""} maxLength={24} dir="auto" />
      </Field>
      {!shelf.cats.length && (
        <p className="a-hint">
          لا توجد أقسام بعد. <Link href="/admin/products">أضف الأقسام من صفحة المنتجات</Link>.
        </p>
      )}
    </>
  );
}
