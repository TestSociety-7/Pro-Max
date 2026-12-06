import Link from "next/link";
import { randomUUID } from "node:crypto";
import { requirePerm } from "@/lib/auth";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "../../../AdminForm";
import { createOrderByStaff } from "../../../staff-actions";
import { IcArrow } from "../../../icons";

export default async function NewOrderPage() {
  await requirePerm("orders.create");
  return (
    <>
      <Link href="/admin" className="back">
        <IcArrow /> كل الطلبات
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">المطوّر</p>
          <h1>طلب جديد</h1>
        </div>
      </div>
      <p className="lead">أضف طلباً وصلك بالهاتف أو بشكل مباشر. يحصل على رقم طلب ورابط تتبّع مثل طلبات المتجر.</p>
      <AdminForm action={createOrderByStaff} submitLabel="إنشاء الطلب" className="admin-form wide">
        <input type="hidden" name="idempotencyKey" value={randomUUID()} />
        <fieldset className="card">
          <legend>الزبون</legend>
          <div className="grid-2">
            <Field name="customerName" label="الاسم">
              <input {...f("customerName")} dir="auto" maxLength={80} />
            </Field>
            <Field name="phone" label="الهاتف">
              <input {...f("phone")} type="tel" dir="ltr" maxLength={30} />
            </Field>
            <Field name="area" label="المدينة / المنطقة" hint="مثال: الداخل · الناصرة">
              <input {...f("area")} dir="auto" maxLength={120} />
            </Field>
            <Field name="address" label="العنوان">
              <input {...f("address")} dir="auto" maxLength={300} />
            </Field>
          </div>
          <Field name="note" label="ملاحظة التوصيل (اختياري)">
            <textarea {...f("note")} dir="auto" rows={2} maxLength={500} />
          </Field>
        </fieldset>
        <fieldset className="card">
          <legend>الطلب</legend>
          <div className="grid-2">
            <Field name="productName" label="المنتج">
              <input {...f("productName")} dir="auto" maxLength={200} />
            </Field>
            <Field name="color" label="اللون (اختياري)">
              <input {...f("color")} dir="auto" maxLength={40} />
            </Field>
            <Field name="quantity" label="الكمية">
              <input {...f("quantity")} defaultValue={1} inputMode="numeric" />
            </Field>
            <Field name="unitPrice" label="سعر القطعة (₪)">
              <input {...f("unitPrice")} inputMode="decimal" />
            </Field>
            <Field name="deliveryFee" label="التوصيل (₪)" hint="0 إذا كان مشمولاً.">
              <input {...f("deliveryFee")} inputMode="decimal" defaultValue={0} />
            </Field>
          </div>
        </fieldset>
      </AdminForm>
    </>
  );
}
