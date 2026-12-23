import { can, requireAdmin } from "@/lib/auth";
import { countAdminSessions, getSettings } from "@/lib/db";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "@/app/admin/AdminForm";
import { logoutEverywhere, updateSettings } from "@/app/admin/actions";
import { SettingsTabs } from "@/app/admin/SettingsTabs";
import { TestPush } from "@/app/admin/TestPush";

export default async function SettingsPage() {
  const me = await requireAdmin();
  const [s, sessions] = await Promise.all([getSettings(), countAdminSessions().catch(() => 1)]);

  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المتجر</p><h1>الإعدادات</h1></div>
      </div>
      <p className="lead">
        تظهر هذه البيانات في كل أنحاء المتجر: أعلى الصفحة وقسم التوصيل والدعم ونموذج الطلب. الحفظ يحدّث المتجر فوراً.
      </p>

      <AdminForm action={updateSettings} submitLabel="حفظ الإعدادات" className="admin-form wide set-form">
        <SettingsTabs
          names={[
            { title: "المتجر", line: "الاسم والإعلان واللون" },
            { title: "التواصل", line: "الهاتف وواتساب الطلبات" },
            { title: "السعر الظاهر", line: "فوق صفحة قطاعة السلطات" },
            { title: "التوصيل", line: "المناطق والمدة والعملة" },
            { title: "السياسات", line: "الكفالة والإرجاع والخصوصية" },
            { title: "رسائل تلقائية", line: "إشعارات يرسلها المتجر وحده" },
          ]}
        >
        <fieldset className="card">
          <legend>هوية المتجر</legend>
          <div className="grid-2">
            <Field name="storeName" label="اسم المتجر" hint="يظهر في أعلى الصفحة وعنوان المتصفح والتذييل.">
              <input {...f("storeName")} defaultValue={s.storeName} dir="auto" required />
            </Field>
            <Field name="tagline" label="الشعار النصي" hint="يظهر في التذييل.">
              <input {...f("tagline")} defaultValue={s.tagline} dir="auto" />
            </Field>
          </div>
          <Field name="announcement" label="شريط الإعلان (اختياري)" hint="سطر قصير أعلى الصفحة. اتركه فارغاً لإخفائه.">
            <input {...f("announcement")} defaultValue={s.announcement} dir="auto" />
          </Field>
          <Field name="accentColor" label="اللون الرئيسي" hint="لون الأزرار والتمييز. الافتراضي برتقالي الشعار.">
            <input {...f("accentColor")} type="color" defaultValue={s.accentColor} />
          </Field>
          {me.role === "developer" && (
            <Field name="googleCode" label="رمز جوجل (اختياري)" hint="من Google Search Console اختر «HTML tag» وانسخ السطر والصقه هنا، ثم اضغط Verify هناك.">
              <input {...f("googleCode")} defaultValue={s.googleCode} dir="ltr" autoComplete="off" />
            </Field>
          )}
        </fieldset>

        <fieldset className="card">
          <legend>التواصل والدعم</legend>
          <div className="grid-2">
            <Field name="supportPhone" label="هاتف الدعم" hint="يظهر أعلى الصفحة وفي قسم الدعم مع زر اتصال.">
              <input {...f("supportPhone")} type="tel" defaultValue={s.supportPhone} dir="ltr" />
            </Field>
            <Field name="whatsappNumber" label="رقم واتساب (تصله الطلبات)" hint="بعد كل طلب يُفتح واتساب العميل برسالة فيها كل تفاصيل الطلب إلى هذا الرقم. اكتبه دولياً، مثال: 972599123456+">
              <input {...f("whatsappNumber")} type="tel" defaultValue={s.whatsappNumber} dir="ltr" />
            </Field>
            <p className="a-field">تُحفظ الطلبات في لوحة الإدارة، ثم يُفتح واتساب برسالة جاهزة للعميل.</p>
            <input type="hidden" name="whatsappCheckout" value="on" />
            <Field name="supportHours" label="ساعات الدعم">
              <input {...f("supportHours")} defaultValue={s.supportHours} dir="auto" placeholder="مثال: يومياً من 10 صباحاً حتى 10 مساءً" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>السعر المعروض في أعلى الصفحة</legend>
          <div className="grid-2">
            <Field name="displayPrice" label="السعر المعروض (₪)" hint="السعر الكبير أعلى الصفحة عندما لا يوجد عرض مفعّل. عند تفعيل عرض يظهر سعر العرض نفسه. اتركه فارغاً لاستخدام سعر المنتج.">
              <input {...f("displayPrice")} inputMode="decimal" defaultValue={s.displayPrice || ""} placeholder="مثال: 300" />
            </Field>
            <Field name="priceLabel" label="النص فوق السعر" hint="اتركه فارغاً لإخفائه.">
              <input {...f("priceLabel")} defaultValue={s.priceLabel} dir="auto" placeholder="السعر الطبيعي · سعر القطعة مع التوصيل" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>العملة والتوصيل</legend>
          <div className="grid-2">
            <Field name="currencyCode" label="العملة" hint="ILS = شيكل (₪).">
              <input {...f("currencyCode")} defaultValue={s.currencyCode} maxLength={3} style={{ textTransform: "uppercase" }} />
            </Field>
            <p className="a-field">أسعار المتجر تشمل التوصيل في جميع المناطق المفعّلة.</p>
            <input type="hidden" name="deliveryFee" value="0" />
            <input type="hidden" name="deliveryFeeWestBank" value="0" />
            <input type="hidden" name="priceIncludesDelivery" value="on" />
            <input type="hidden" name="freeDeliveryFrom" value="0" />
            <div className="a-field toggles">
              <label className="switch">
                <input type="checkbox" name="westBankEnabled" defaultChecked={s.westBankEnabled} />
                <span aria-hidden />
                إظهار خيار التوصيل للضفة في نموذج الطلب (عند الإيقاف كل الطلبات للداخل)
              </label>
            </div>
          </div>
          <div className="grid-2">
            <Field name="serviceArea" label="مناطق التوصيل" hint="أين توصّل الطلبات.">
              <input {...f("serviceArea")} defaultValue={s.serviceArea} dir="auto" placeholder="مثال: جميع المحافظات" />
            </Field>
            <Field name="deliveryEstimate" label="مدة التوصيل" hint='تظهر بصيغة «خلال …».'>
              <input {...f("deliveryEstimate")} defaultValue={s.deliveryEstimate} dir="auto" placeholder="مثال: 2 إلى 4 أيام عمل" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="card">
          <legend>صفحة السياسات</legend>
          <p className="a-hint">يظهر رابط «السياسات» أسفل المتجر عندما تكتب جزءاً واحداً على الأقل. الجزء الفارغ لا يظهر.</p>
          <Field name="policyDelivery" label="التوصيل" hint="المدة والمناطق وما يشمله السعر.">
            <textarea {...f("policyDelivery")} rows={3} defaultValue={s.policyDelivery} dir="auto" />
          </Field>
          <Field name="policyWarranty" label="الكفالة" hint="ماذا تغطي، ومدتها، وكيف يطلبها الزبون.">
            <textarea {...f("policyWarranty")} rows={3} defaultValue={s.policyWarranty} dir="auto" />
          </Field>
          <Field name="policyPrivacy" label="الخصوصية" hint="ماذا تحفظون من بيانات الزبون، ولماذا.">
            <textarea {...f("policyPrivacy")} rows={3} defaultValue={s.policyPrivacy} dir="auto" />
          </Field>
          <Field name="returnsPolicy" label="التبديل والإرجاع" hint="المدة والشروط.">
            <textarea {...f("returnsPolicy")} rows={3} defaultValue={s.returnsPolicy} dir="auto" />
          </Field>
        </fieldset>

        <fieldset className="card">
          <legend>رسائل تلقائية</legend>
          <div className="a-field toggles">
            <label className="switch">
              <input type="checkbox" name="cartReminder" defaultChecked={s.cartReminder} />
              <span aria-hidden />
              تذكير الزبون بسلته
            </label>
            <p className="a-hint">إشعار واحد لمن ترك منتجاً في السلة ولم يطلب، بعد ساعتين، وبين 10 صباحاً و9 مساءً فقط. يصل لمن فعّل الإشعارات.</p>
            <label className="switch">
              <input type="checkbox" name="eveningSummary" defaultChecked={s.eveningSummary} />
              <span aria-hidden />
              ملخص المساء للمالك
            </label>
            <p className="a-hint">إشعار كل يوم الساعة 9 مساءً: كم طلباً وصل اليوم، وكم تأكد، وكم بقي. بدون مبالغ.</p>
          </div>
        </fieldset>
        </SettingsTabs>
      </AdminForm>

      <section className="card security-card">
        <h2>إشعارات الطلبات</h2>
        <p>
          على iPhone: افتح لوحة التحكم من أيقونة التطبيق على الشاشة الرئيسية، اضغط زر الجرس 🔔 في الأعلى واختر «السماح».
          بعدها اضغط الزر هنا للتأكد أن الإشعار يصل.
        </p>
        <TestPush />
      </section>

      {can(me, "accounts.all") && (
      <section className="card danger-card security-card">
        <h2>الأمان</h2>
        <p>
          لوحة التحكم محمية بكلمة مرور مشفّرة، وتبقى مسجّلاً على أجهزتك حتى تسجّل الخروج، مع قفل بعد المحاولات الخاطئة المتكررة.
        </p>
        <p className="muted">الأجهزة المسجّلة الآن: {sessions}</p>
        <form action={logoutEverywhere}>
          <button type="submit" className="a-btn a-btn-danger">
            تسجيل الخروج من كل الأجهزة
          </button>
        </form>
      </section>
      )}
    </>
  );
}
