import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { getOffers, getProduct, getShelf } from "@/lib/db";
import { liveOffers, SALAD_PHOTOS } from "@/lib/content";
import { ImagePicker } from "@/app/admin/ImagePicker";
import { ShelfFields } from "@/app/admin/ShelfFields";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "@/app/admin/AdminForm";
import { updateProduct } from "@/app/admin/actions";
import { ProductSwitch } from "./ProductSwitch";

export default async function ProductPage() {
  await requirePerm("products.manage");
  const [p, shelf, offers] = await Promise.all([getProduct(), getShelf(), getOffers().catch(() => [])]);
  const offer = liveOffers(offers)[0];
  const faqText = p.faqs.map((f) => `${f.q}\n${f.a}`).join("\n\n");

  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>{p.name}</h1></div>
      </div>
      <ProductSwitch current="salad" />
      <p className="lead">
        كل ما تكتبه هنا يظهر في صفحة المتجر فور الحفظ.
      </p>

      <AdminForm action={updateProduct} submitLabel="حفظ المنتج" className="admin-form wide">
        <fieldset className="card">
          <legend>السعر والتوفر</legend>
          <div className="a-field toggles">
            <label className="switch">
              <input type="checkbox" name="enabled" defaultChecked={p.enabled} />
              <span aria-hidden />
              ظاهر في المتجر
            </label>
          </div>
          {offer && (
            <p className="a-hint">
              عرض «{offer.title}» شغّال الآن، والزبون يرى سعره ({offer.price} ₪) بدل السعر هنا. تغيّره من <Link href="/admin/offers">صفحة العروض</Link>.
            </p>
          )}
          <div className="grid-3">
            <Field name="price" label="السعر (₪)" hint="الطلبات تبقى مغلقة ما دام السعر 0.">
              <input {...f("price")} inputMode="decimal" defaultValue={p.price || ""} placeholder="0" />
            </Field>
            <Field name="compareAtPrice" label="السعر قبل الخصم (اختياري)" hint="يظهر مشطوباً بجانب السعر. اتركه فارغاً لإخفائه.">
              <input {...f("compareAtPrice")} inputMode="decimal" defaultValue={p.compareAtPrice || ""} />
            </Field>
            <Field name="warranty" label="الكفالة" hint="المدة فقط، مثال: سنة. تظهر «كفالة سنة» تحت السعر. اتركه فارغاً لإخفائها.">
              <input {...f("warranty")} defaultValue={p.warranty} dir="auto" />
            </Field>
            <Field name="maxPerOrder" label="أقصى كمية في الطلب">
              <input {...f("maxPerOrder")} inputMode="numeric" defaultValue={p.maxPerOrder} />
            </Field>
          </div>
          <Field name="availability" label="التوفر">
            <select {...f("availability")} defaultValue={p.availability}>
              <option value="in_stock">متوفر، استقبل الطلبات</option>
              <option value="sold_out">نفد المخزون، أوقف الطلبات</option>
            </select>
          </Field>
          <div className="a-field">
            <span className="a-label">الألوان</span>
            <div className="color-rows">
              {p.colors.map((c) => (
                <div key={c.key} className="color-row">
                  <label htmlFor={`color_${c.key}_label`}>{c.key === "black" ? "الأسود" : "البيج"}، الاسم الظاهر</label>
                  <input id={`color_${c.key}_label`} name={`color_${c.key}_label`} defaultValue={c.label} dir="auto" />
                  <label className="check">
                    <input type="checkbox" name={`color_${c.key}_available`} defaultChecked={c.available} /> متوفر
                  </label>
                </div>
              ))}
            </div>
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>الصور</legend>
          <ImagePicker initial={p.images.length ? p.images : SALAD_PHOTOS} />
        </fieldset>

        <fieldset className="card">
          <legend>الاسم والوصف</legend>
          <Field name="name" label="اسم المنتج">
            <input {...f("name")} defaultValue={p.name} dir="auto" />
          </Field>
          <Field name="keyBenefit" label="الوصف" hint="يظهر تحت السعر في صفحة المنتج.">
            <textarea {...f("keyBenefit")} rows={3} defaultValue={p.keyBenefit} dir="auto" />
          </Field>
          <Field name="benefits" label="المميزات" hint="ميزة في كل سطر.">
            <textarea {...f("benefits")} rows={7} defaultValue={p.benefits.join("\n")} dir="auto" />
          </Field>
          <Field name="subheadline" label="سطر قصير" hint="يظهر عند مشاركة رابط المتجر.">
            <input {...f("subheadline")} defaultValue={p.subheadline} dir="auto" />
          </Field>
          <Field name="headline" label="عنوان المتجر" hint="يظهر في جوجل وفي اسم الصفحة بالمتصفح.">
            <input {...f("headline")} defaultValue={p.headline} dir="auto" />
          </Field>
          {/* texts of the older page, kept as they are */}
          <input type="hidden" name="modelNumber" value={p.modelNumber} />
          <textarea name="story" defaultValue={p.story} hidden readOnly />
          <textarea name="functions" defaultValue={p.functions.join("\n")} hidden readOnly />
          <textarea name="uses" defaultValue={p.uses.join("\n")} hidden readOnly />
          <textarea name="included" defaultValue={p.included.join("\n")} hidden readOnly />
        </fieldset>

        <fieldset className="card">
          <legend>مكانه في المتجر</legend>
          <ShelfFields shelf={shelf} k="salad" />
        </fieldset>

        <fieldset className="card">
          <legend>الأسئلة الشائعة</legend>
          <Field
            name="faqs"
            label="الأسئلة والأجوبة"
            hint="السطر الأول هو السؤال والأسطر التالية الجواب. اترك سطراً فارغاً بين كل سؤال وآخر."
          >
            <textarea {...f("faqs")} rows={12} defaultValue={faqText} dir="auto" />
          </Field>
        </fieldset>
      </AdminForm>
    </>
  );
}
