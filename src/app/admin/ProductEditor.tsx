import { f } from "./fieldProps";
import { AdminForm, Field } from "./AdminForm";
import { saveCustomProduct } from "./actions";
import { ImagePicker } from "./ImagePicker";
import type { CustomProduct } from "@/lib/content";

/** The form for a product added by the owner. The basics first, the rest folded away. */
export function ProductEditor({ p }: { p: CustomProduct }) {
  const isNew = !p.id;
  return (
    <AdminForm action={saveCustomProduct} submitLabel={isNew ? "إضافة المنتج إلى المتجر" : "حفظ المنتج"} className="admin-form wide">
      <input type="hidden" name="id" value={p.id} />
      <fieldset className="card">
        <legend>{isNew ? "١. الصور" : "الصور"}</legend>
        <ImagePicker initial={p.images} />
      </fieldset>

      <fieldset className="card">
        <legend>{isNew ? "٢. الاسم والسعر والوصف" : "الاسم والسعر والوصف"}</legend>
        <div className="grid-2">
          <Field name="name" label="اسم المنتج" hint="يظهر في المتجر وفي أول سطر من رسالة واتساب.">
            <input {...f("name")} defaultValue={p.name} dir="auto" placeholder="مثال: مكنسة كهربائية لاسلكية" />
          </Field>
          <Field name="price" label="السعر (₪)">
            <input {...f("price")} inputMode="decimal" defaultValue={p.price || ""} placeholder="0" />
          </Field>
        </div>
        <div className="a-field toggles">
          <label className="switch">
            <input type="checkbox" name="includesDelivery" defaultChecked={p.includesDelivery} />
            <span aria-hidden />
            السعر شامل التوصيل
          </label>
          <label className="switch">
            <input type="checkbox" name="enabled" defaultChecked={p.enabled} />
            <span aria-hidden />
            إظهار المنتج في المتجر
          </label>
        </div>
        <Field name="intro" label="الوصف" hint="فقرة قصيرة تظهر تحت اسم المنتج.">
          <textarea {...f("intro")} rows={3} defaultValue={p.intro} dir="auto" />
        </Field>
        <Field name="features" label="المميزات (اختياري)" hint="ميزة في كل سطر. يمكنك البدء بإيموجي مثل ⚡ أو ✅.">
          <textarea {...f("features")} rows={5} defaultValue={p.features.join("\n")} dir="auto" />
        </Field>
      </fieldset>

      <details className="more-opts">
        <summary>خيارات إضافية</summary>
        <div className="grid-3">
          <Field name="badge" label="شارة فوق السعر" hint="مثال: عرض لفترة محدودة. اتركه فارغاً لإخفائها.">
            <input {...f("badge")} defaultValue={p.badge} dir="auto" />
          </Field>
          <Field name="maxPerOrder" label="أقصى كمية في الطلب">
            <input {...f("maxPerOrder")} inputMode="numeric" defaultValue={p.maxPerOrder} />
          </Field>
          <Field name="availability" label="التوفر">
            <select {...f("availability")} defaultValue={p.availability}>
              <option value="in_stock">متوفر، استقبل الطلبات</option>
              <option value="sold_out">نفد المخزون، أوقف الطلبات</option>
            </select>
          </Field>
        </div>
        <div className="grid-2">
          <Field name="whatsappTitle" label="السطر الأول في رسالة واتساب" hint="اتركه فارغاً ليكون اسم المنتج.">
            <input {...f("whatsappTitle")} defaultValue={p.whatsappTitle} dir="auto" />
          </Field>
          <Field name="featuresTitle" label="عنوان المميزات">
            <input {...f("featuresTitle")} defaultValue={p.featuresTitle} dir="auto" />
          </Field>
        </div>
      </details>
    </AdminForm>
  );
}
