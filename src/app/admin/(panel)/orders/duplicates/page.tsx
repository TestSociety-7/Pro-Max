import Link from "next/link";
import { can, requirePerm } from "@/lib/auth";
import { formatMoney } from "@/lib/content";
import { findDuplicateGroups } from "@/lib/duplicates";
import { removeDuplicateOrders } from "../../../actions";
import { DupDelete } from "../../../DupDelete";
import { IcArrow } from "../../../icons";
import { fmtDate } from "../../../fmt";

export const dynamic = "force-dynamic";

export default async function DuplicatesPage() {
  const me = await requirePerm("orders.status");
  const canDelete = can(me, "orders.delete");
  const groups = await findDuplicateGroups();
  const extraCount = groups.reduce((n, g) => n + g.extra.length, 0);

  return (
    <>
      <Link href="/admin" className="back">
        <IcArrow /> كل الطلبات
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">تنظيف</p>
          <h1>الطلبات المكررة</h1>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="soft-card">
          <h2>لا توجد طلبات مكررة</h2>
          <p>كل الطلبات مختلفة عن بعضها.</p>
        </div>
      ) : (
        <>
          <div className="soft-card">
            <p>
              وجدنا {groups.length} مجموعة فيها {extraCount} طلب مكرر (نفس رقم الهاتف ونفس المنتج واللون والكمية والسعر
              خلال 24 ساعة). عند الحذف يبقى أول طلب من كل مجموعة ويُحذف الباقي.
            </p>
            {canDelete ? (
              <form action={removeDuplicateOrders} style={{ marginTop: 12 }}>
                <DupDelete label={`حذف كل المكرر (${extraCount})`} />
              </form>
            ) : (
              <p className="muted" style={{ marginTop: 8 }}>الحذف النهائي للطلبات متاح لحساب المطوّر فقط.</p>
            )}
          </div>

          {groups.map((g) => (
            <div key={g.key} className="soft-card" style={{ marginTop: 14 }}>
              <p>
                <strong dir="auto">{g.keep.customerName}</strong> · <span dir="ltr">{g.keep.phone}</span> ·{" "}
                <span dir="auto">{g.keep.productName}</span> · {g.keep.quantity} × {g.keep.color} ·{" "}
                {formatMoney(g.keep.totalCents, g.keep.currency)}
              </p>
              <ul style={{ margin: "10px 0", paddingInlineStart: 18, lineHeight: 1.9 }}>
                <li>
                  <Link href={`/admin/orders/${g.keep.id}`}>{g.keep.ref}</Link> · {fmtDate(g.keep.createdAt)} ·{" "}
                  <strong>يبقى</strong>
                </li>
                {g.extra.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`}>{o.ref}</Link> · {fmtDate(o.createdAt)} · يُحذف
                  </li>
                ))}
              </ul>
              {canDelete && (
                <form action={removeDuplicateOrders}>
                  <input type="hidden" name="key" value={g.key} />
                  <DupDelete label={`حذف المكرر (${g.extra.length}) وإبقاء واحد`} />
                </form>
              )}
            </div>
          ))}
        </>
      )}
    </>
  );
}
