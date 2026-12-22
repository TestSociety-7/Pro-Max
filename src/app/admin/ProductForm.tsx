"use client";
// Adding and editing a product (person 2026-12-22: "give me something easier"): the admin fills in the
// product's own card. Photo, name, price, one button. Everything optional is folded under it.

import { useEffect, useRef, useState } from "react";
import { shelfCat, type CustomProduct, type Shelf } from "@/lib/content";
import { saveCustomProduct } from "./actions";
import { AdminForm, Field, useFormErrors } from "./AdminForm";
import { CutPicker } from "./CutPicker";
import { f } from "./fieldProps";
import { ImagePicker } from "./ImagePicker";

/** Arabic digits typed on the phone become 0-9, anything else but a decimal point is dropped. */
const digits = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[٫,،]/g, ".")
    .replace(/[^\d.]/g, "");

/** An optional part, closed until it is tapped or the server finds a mistake inside it. */
function More({ title, hint, fields = [], children }: { title: string; hint: string; fields?: string[]; children: React.ReactNode }) {
  const errors = useFormErrors();
  const ref = useRef<HTMLDetailsElement>(null);
  const bad = fields.some((k) => errors[k]);
  useEffect(() => {
    if (bad && ref.current) ref.current.open = true;
  }, [bad, errors]);
  return (
    <details ref={ref} className="ap-more">
      <summary>
        <strong>{title}</strong>
        <small>{hint}</small>
      </summary>
      <div className="ap-more-in">{children}</div>
    </details>
  );
}

export function ProductForm({ p, shelf }: { p: CustomProduct; shelf: Shelf }) {
  const isNew = !p.id;
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(p.price ? String(p.price) : "");
  const [was, setWas] = useState(p.compareAtPrice ? String(p.compareAtPrice) : "");
  const [photo, setPhoto] = useState({ has: p.images.length > 0, busy: false });
  const publish = isNew ? "انشر المنتج في المتجر" : "احفظ التغييرات";
  const cat = p.id ? shelfCat(shelf, p.id) : "";
  const priceRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ src: string; busy: boolean }>).detail;
      setPhoto({ has: !!d.src, busy: d.busy });
    };
    window.addEventListener("pm:stage", on);
    return () => window.removeEventListener("pm:stage", on);
  }, []);

  const missing = [!photo.has && !photo.busy && { id: "images-input", t: "الصورة" }, !name.trim() && { id: "name", t: "الاسم" }, !(Number(price) > 0) && { id: "price", t: "السعر" }].filter((x) => !!x);
  // the button names what is still missing and takes the admin to it
  const goTo = (id: string) => {
    const el = document.getElementById(id);
    if (id === "images-input") el?.click();
    else el?.focus();
  };

  return (
    <AdminForm
      action={saveCustomProduct}
      submitLabel={publish}
      className="admin-form ap"
      submit={(pending) =>
        missing.length ? (
          <button type="button" className="a-btn ap-go" onClick={() => goTo(missing[0].id)}>
            باقي: {missing.map((m) => m.t).join("، ")}
          </button>
        ) : (
          <button type="submit" className="a-btn a-btn-primary ap-go" disabled={pending || photo.busy} aria-busy={pending || photo.busy}>
            {(pending || photo.busy) && <span className="spinner" aria-hidden />}
            {pending ? (isNew ? "ننشر المنتج…" : "نحفظ…") : photo.busy ? "نجهّز الصورة…" : publish}
          </button>
        )
      }
    >
      <input type="hidden" name="id" value={p.id} />
      {isNew && <input type="hidden" name="enabled" value="on" />}
      {isNew && <input type="hidden" name="availability" value="in_stock" />}
      <input type="hidden" name="featuresTitle" value={p.featuresTitle} />

      <div className="ap-card">
        <div className="ap-pics">
          <CutPicker initial={p.cut ?? null} first={p.images[0] ?? null} />
          <ImagePicker initial={p.images} simple />
        </div>
        <div className="ap-main">
          <Field name="name" label="اسم المنتج">
            <input
              {...f("name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                priceRef.current?.focus();
              }}
              maxLength={120}
              dir="auto"
              autoComplete="off"
              enterKeyHint="next"
              placeholder="مثال: مكنسة كهربائية لاسلكية"
            />
          </Field>
          <Field name="price" label="السعر">
            <span className="ap-price">
              <input {...f("price")} ref={priceRef} value={price} onChange={(e) => setPrice(digits(e.target.value))} inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0" dir="ltr" />
              <b aria-hidden>₪</b>
            </span>
          </Field>
          {!isNew && (
            <label className="switch">
              <input type="checkbox" name="enabled" defaultChecked={p.enabled} />
              <span aria-hidden />
              ظاهر في المتجر
            </label>
          )}
          <label className="switch">
            <input type="checkbox" name="includesDelivery" defaultChecked={p.includesDelivery} />
            <span aria-hidden />
            السعر شامل التوصيل
          </label>
          {shelf.cats.length > 0 && (
            <fieldset className="ap-cats">
              <legend>القسم</legend>
              {[{ id: "", name: "بدون قسم" }, ...shelf.cats].map((c) => (
                <label key={c.id}>
                  <input type="radio" name="cat" value={c.id} defaultChecked={c.id === cat} />
                  <span>{c.name}</span>
                </label>
              ))}
            </fieldset>
          )}
          {!shelf.cats.length && <input type="hidden" name="cat" value="" />}
        </div>
      </div>

      <div className="ap-extra">
        {isNew && <p>اختياري، ويمكنك إضافته لاحقاً</p>}
        <More title="الوصف والمميزات" hint="ماذا يفعل المنتج">
          <Field name="intro" label="وصف قصير">
            <textarea {...f("intro")} rows={3} defaultValue={p.intro} dir="auto" placeholder="جملة أو جملتان: ما هو، ولماذا يحتاجه الزبون." />
          </Field>
          <Field name="features" label="المميزات" hint="ميزة في كل سطر. الأرقام مثل «2500 واط» تظهر كبيرة في صفحة المنتج.">
            <textarea {...f("features")} rows={5} defaultValue={p.features.join("\n")} dir="auto" />
          </Field>
        </More>
        <More title="الكفالة" hint={p.warranty || "مثال: سنة"}>
          <Field name="warranty" label="مدة الكفالة" hint="المدة فقط، وتظهر «كفالة سنة» تحت السعر. اتركه فارغاً إذا لا توجد كفالة.">
            <input {...f("warranty")} defaultValue={p.warranty} dir="auto" placeholder="مثال: سنة" />
          </Field>
        </More>
        <More title="خصم أو شارة" hint="سعر قديم مشطوب" fields={["compareAtPrice"]}>
          <Field name="compareAtPrice" label="السعر قبل الخصم (₪)" hint="يظهر مشطوباً بجانب السعر، ويجب أن يكون أعلى منه.">
            <input {...f("compareAtPrice")} value={was} onChange={(e) => setWas(digits(e.target.value))} inputMode="decimal" placeholder="—" dir="ltr" />
          </Field>
          <Field name="badge" label="شارة فوق السعر">
            <input {...f("badge")} defaultValue={p.badge} dir="auto" placeholder="مثال: عرض لفترة محدودة" />
          </Field>
        </More>
        <More title="البانر الكبير" hint="أعلى الصفحة الرئيسية">
          <label className="switch">
            <input type="checkbox" name="banner" defaultChecked={isNew || !shelf.noBanner.includes(p.id)} />
            <span aria-hidden />
            يظهر في البانر أعلى الرئيسية
          </label>
          <Field name="phrase" label="كلمات البانر" hint="كلمتان أو ثلاث بخط كبير فوق المنتج، مثال: قهوة أسرع. فارغ = اسم المنتج.">
            <input {...f("phrase")} defaultValue={shelf.phrase[p.id] ?? ""} maxLength={24} dir="auto" />
          </Field>
        </More>
        <More title="خيارات الطلب" hint="لا تحتاجها عادةً" fields={["maxPerOrder"]}>
          {!isNew && (
            <Field name="availability" label="التوفر">
              <select {...f("availability")} defaultValue={p.availability}>
                <option value="in_stock">متوفر، استقبل الطلبات</option>
                <option value="sold_out">نفدت الكمية، أوقف الطلبات</option>
              </select>
            </Field>
          )}
          <Field name="maxPerOrder" label="أقصى كمية في الطلب">
            <input {...f("maxPerOrder")} inputMode="numeric" defaultValue={p.maxPerOrder} />
          </Field>
          <Field name="whatsappTitle" label="السطر الأول في رسالة واتساب" hint="اتركه فارغاً ليكون اسم المنتج.">
            <input {...f("whatsappTitle")} defaultValue={p.whatsappTitle} dir="auto" />
          </Field>
        </More>
      </div>
    </AdminForm>
  );
}
