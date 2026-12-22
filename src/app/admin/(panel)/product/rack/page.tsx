import { requirePerm } from "@/lib/auth";
import { getRack, getShelf } from "@/lib/db";
import { RACK_PHOTOS } from "@/lib/content";
import { ImagePicker } from "@/app/admin/ImagePicker";
import { ShelfFields } from "@/app/admin/ShelfFields";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "@/app/admin/AdminForm";
import { updateRack } from "@/app/admin/actions";
import { ProductSwitch } from "../ProductSwitch";

export default async function RackPage() {
  await requirePerm("products.manage");
  const [r, shelf] = await Promise.all([getRack(), getShelf()]);

  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>{r.name}</h1></div>
      </div>
      <ProductSwitch current="rack" />
      <p className="lead">منشر الغسيل الكهربائي. كل ما تكتبه هنا يظهر في صفحة المتجر فور الحفظ.</p>

      <AdminForm action={updateRack} submitLabel="حفظ المنشر" className="admin-form wide">
        <fieldset className="card">
          <legend>السعر والتوفر</legend>
          <div className="a-field toggles">
            <label className="switch">
              <input type="checkbox" name="enabled" defaultChecked={r.enabled} />
              <span aria-hidden />
              إظهار المنشر في المتجر
            </label>
            <label className="switch">
              <input type="checkbox" name="includesDelivery" defaultChecked={r.includesDelivery} />
              <span aria-hidden />
              السعر شامل التوصيل (للداخل والضفة)
            </label>
          </div>
          <div className="grid-3">
            <Field name="price" label="السعر (₪)" hint="الطلبات على المنشر تبقى مغلقة ما دام السعر 0.">
              <input {...f("price")} inputMode="decimal" defaultValue={r.price || ""} placeholder="0" />
            </Field>
            <Field name="compareAtPrice" label="السعر قبل الخصم (اختياري)" hint="يظهر مشطوباً بجانب السعر. اتركه فارغاً لإخفائه.">
              <input {...f("compareAtPrice")} inputMode="decimal" defaultValue={r.compareAtPrice || ""} placeholder="—" />
            </Field>
            <Field name="badge" label="شارة فوق السعر" hint="مثال: عرض لفترة محدودة. اتركه فارغاً لإخفائها.">
              <input {...f("badge")} defaultValue={r.badge} dir="auto" />
            </Field>
            <Field name="warranty" label="الكفالة" hint="المدة فقط، مثال: سنة. تظهر «كفالة سنة» تحت السعر. اتركه فارغاً لإخفائها.">
              <input {...f("warranty")} defaultValue={r.warranty} dir="auto" />
            </Field>
            <Field name="maxPerOrder" label="أقصى كمية في الطلب">
              <input {...f("maxPerOrder")} inputMode="numeric" defaultValue={r.maxPerOrder} />
            </Field>
            <Field name="availability" label="التوفر">
              <select {...f("availability")} defaultValue={r.availability}>
                <option value="in_stock">متوفر، استقبل الطلبات</option>
                <option value="sold_out">نفد المخزون، أوقف الطلبات</option>
              </select>
            </Field>
          </div>
          <div className="grid-2">
            <Field name="name" label="اسم المنتج">
              <input {...f("name")} defaultValue={r.name} dir="auto" />
            </Field>
            <Field name="whatsappTitle" label="السطر الأول في رسالة واتساب">
              <input {...f("whatsappTitle")} defaultValue={r.whatsappTitle} dir="auto" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>الصور</legend>
          <ImagePicker initial={r.images.length ? r.images : RACK_PHOTOS} />
        </fieldset>

        <fieldset className="card">
          <legend>مكانه في المتجر</legend>
          <ShelfFields shelf={shelf} k="rack" />
        </fieldset>

        <input type="hidden" name="headline" value={r.headline} />
        <input type="hidden" name="featuresTitle" value={r.featuresTitle} />
        <input type="hidden" name="outro" value={r.outro} />
        <fieldset className="card">
          <legend>النص في صفحة المتجر</legend>
          <Field name="intro" label="الفقرة">
            <textarea {...f("intro")} rows={3} defaultValue={r.intro} dir="auto" />
          </Field>
          <Field name="features" label="المميزات" hint="ميزة في كل سطر.">
            <textarea {...f("features")} rows={7} defaultValue={r.features.join("\n")} dir="auto" />
          </Field>
        </fieldset>
      </AdminForm>
    </>
  );
}
