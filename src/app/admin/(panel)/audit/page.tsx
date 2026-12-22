import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { listAudit } from "@/lib/ops";
import { ROLE_SHORT, isRole } from "@/lib/roles";
import { IcArrow, IcSearch } from "../../icons";
import { fmtDate } from "../../fmt";

const ACTION_LABEL: Record<string, string> = {
  login: "تسجيل دخول",
  "login.failed": "محاولة دخول خاطئة",
  logout: "تسجيل خروج",
  "sessions.revokeAll": "خروج من كل الأجهزة",
  "order.status": "تغيير حالة طلب",
  "order.waReceived": "رسالة واتساب",
  "order.assign": "إسناد التوصيل",
  "order.note": "ملاحظة داخلية",
  "order.edit": "تعديل معلومات الزبون",
  "order.editItems": "تعديل تفاصيل الطلب",
  "order.create": "إنشاء طلب",
  "order.delete": "حذف طلب نهائياً",
  "order.deleteDuplicates": "حذف طلبات مكررة",
  "driver.accept": "قبول توصيل",
  "order.ready": "جاهز من المخزن",
  "stock.set": "تحديث المخزون",
  "driver.note": "ملاحظة السائق",
  "customer.remind": "تذكير للزبون",
  "customer.message": "رسالة للزبون",
  "customer.call": "اتصال بالزبون",
  "customer.whatsapp": "فتح واتساب الزبون",
  "account.create": "إنشاء حساب",
  "account.update": "تعديل حساب",
  "account.delete": "حذف حساب",
  "product.save": "حفظ منتج",
  "product.add": "إضافة منتج",
  "product.delete": "حذف منتج",
  "offers.save": "حفظ العروض",
  "settings.save": "حفظ الإعدادات",
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requirePerm("audit.view");
  const dev = me.role === "developer"; // «التقارير» is developer only
  const q = ((await searchParams).q ?? "").slice(0, 80);
  const list = await listAudit({ q, limit: 300 });
  return (
    <>
      <Link href={dev ? "/admin/reports" : "/admin/more"} className="back">
        <IcArrow /> {dev ? "التقارير" : "المزيد"}
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">من فعل ماذا ومتى</p>
          <h1>سجل التدقيق</h1>
        </div>
      </div>
      <div className="toolbar">
        <form className="search" role="search" action="/admin/audit">
          <label htmlFor="aq" className="sr-only">
            ابحث في السجل
          </label>
          <IcSearch />
          <input id="aq" name="q" defaultValue={q} placeholder="ابحث برقم الطلب أو الاسم أو الإجراء" dir="auto" />
        </form>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <h2>لا توجد سجلات</h2>
        </div>
      ) : (
        <ol className="history audit">
          {list.map((e) => (
            <li key={e.id} className={e.action.includes("delete") || e.action === "login.failed" ? "h-danger" : ""}>
              <span className="h-dot" aria-hidden />
              <div>
                <strong>
                  {ACTION_LABEL[e.action] ?? e.action}
                  {e.target ? <span className="h-target"> · {e.target}</span> : null}
                </strong>
                <small>
                  {fmtDate(e.at, true)} · {e.actorName || "—"}
                  {isRole(e.actorRole) ? ` (${ROLE_SHORT[e.actorRole]})` : ""}
                </small>
                {e.detail && (
                  <p dir="auto" className="h-detail">
                    {e.detail.length > 300 ? e.detail.slice(0, 300) + "…" : e.detail}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
