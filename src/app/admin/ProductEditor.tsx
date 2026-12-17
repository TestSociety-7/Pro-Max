import { f } from "./fieldProps";
import { AdminForm, Field } from "./AdminForm";
import { saveCustomProduct } from "./actions";
import { ImagePicker } from "./ImagePicker";
import { ProductPreview } from "./ProductPreview";
import { mediaUrl, type CustomProduct } from "@/lib/content";

/** The form for a product added by the owner: three short steps, a live preview, everything else folded away. */
export function ProductEditor({ p }: { p: CustomProduct }) {
  const isNew = !p.id;
  return (
    <AdminForm action={saveCustomProduct} submitLabel={isNew ? "إضافة المنتج إلى المتجر" : "حفظ التغييرات"} className="admin-form wide pe-form">
      <input type="hidden" name="id" value={p.id} />
      <div className="pe-layout">
        <div className="pe-steps">
          <fieldset className="card pe-step">
            <legend>
              <span className="pe-n">1</span> الصور
            </legend>
            <ImagePicker initial={p.images} />
          </fieldset>

          <fieldset className="card pe-step">
            <legend>
              <span className="pe-n">2</span> الاسم والسعر
            </legend>
            <div className="grid-2">
              <Field name="name" label="اسم المنتج">
                <input {...f("name")} defaultValue={p.name} dir="auto" placeholder="مثال: مكنسة كهربائية لاسلكية" />
              </Field>
              <Field name="price" label="السعر (₪)">
                <input {...f("price")} inputMode="decimal" defaultValue={p.price || ""} placeholder="0" />
              </Field>
              <Field name="compareAtPrice" label="السعر قبل الخصم (اختياري)" hint="يظهر مشطوباً بجانب السعر، مثال: 350. اتركه فارغاً لإخفائه.">
                <input {...f("compareAtPrice")} inputMode="decimal" defaultValue={p.compareAtPrice || ""} placeholder="—" />
              </Field>
            </div>
            <div className="a-field toggles">
              <label className="switch">
                <input type="checkbox" name="includesDelivery" defaultChecked={p.includesDelivery} />
                <span aria-hidden />
                السعر شامل التوصيل
              </label>
              {isNew ? (
                <input type="hidden" name="enabled" value="on" />
              ) : (
                <label className="switch">
                  <input type="checkbox" name="enabled" defaultChecked={p.enabled} />
                  <span aria-hidden />
                  ظاهر في المتجر
                </label>
              )}
            </div>
          </fieldset>

          <fieldset className="card pe-step">
            <legend>
              <span className="pe-n">3</span> الوصف <small>(اختياري)</small>
            </legend>
            <Field name="intro" label="وصف قصير" hint="جملة أو جملتان تظهران تحت اسم المنتج.">
              <textarea {...f("intro")} rows={3} defaultValue={p.intro} dir="auto" />
            </Field>
            <Field name="features" label="المميزات" hint="ميزة في كل سطر. يمكنك البدء بإيموجي مثل ⚡ أو ✅.">
              <textarea {...f("features")} rows={4} defaultValue={p.features.join("\n")} dir="auto" />
            </Field>
          </fieldset>

          <details className="more-opts">
            <summary>خيارات إضافية (لا تحتاجها عادةً)</summary>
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
        </div>
        <aside className="pe-side">
          <ProductPreview initial={{ name: p.name, price: p.price, incl: p.includesDelivery, img: p.images[0] ? mediaUrl(p.images[0].thumb) : "" }} />
        </aside>
      </div>
    </AdminForm>
  );
}
