import Link from "next/link";
import { can, requirePerm } from "@/lib/auth";
import { formatMoney } from "@/lib/content";
import { findDuplicateGroups } from "@/lib/duplicates";
import { removeDuplicateOrders } from "../../../actions";
import { DupDelete } from "../../../DupDelete";
import { IcArrow } from "../../../icons";
import { fmtWhen } from "../../../fmt";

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
          <section className="card dup-top">
            <p>
              <b className="count">{extraCount}</b> طلب مكرر في {groups.length} {groups.length > 10 ? "مجموعة" : "مجموعات"}
            </p>
            <p className="a-hint">
              المكرر: نفس الهاتف والمنتج واللون والكمية والسعر خلال 24 ساعة.{" "}
              {canDelete ? "عند الحذف يبقى أول طلب من كل مجموعة ويُحذف الباقي." : "الحذف النهائي للطلبات متاح لحساب المطوّر فقط."}
            </p>
            {canDelete && (
              <form action={removeDuplicateOrders}>
                <DupDelete label={`حذف كل المكرر (${extraCount})`} />
              </form>
            )}
          </section>

          <div className="dups">
            {groups.map((g) => (
              <section key={g.key} className="card dup">
                <header>
                  <div>
                    <h2 dir="auto">{g.keep.customerName}</h2>
                    <bdi dir="ltr">{g.keep.phone}</bdi>
                  </div>
                  <strong>{formatMoney(g.keep.totalCents, g.keep.currency)}</strong>
                </header>
                <p dir="auto">
                  {g.keep.productName}
                  {g.keep.color && g.keep.color !== "—" ? ` · ${g.keep.color}` : ""} × {g.keep.quantity}
                </p>
                <ul>
                  {[g.keep, ...g.extra].map((o, i) => (
                    <li key={o.id}>
                      <Link href={`/admin/orders/${o.id}`}>
                        <bdi className="o-ref">{o.ref}</bdi>
                        <span>{fmtWhen(o.createdAt)}</span>
                        <em className={i ? "" : "is-first"}>{i ? "مكرر" : "الأول"}</em>
                      </Link>
                    </li>
                  ))}
                </ul>
                {canDelete && (
                  <form action={removeDuplicateOrders}>
                    <input type="hidden" name="key" value={g.key} />
                    <DupDelete label={`حذف المكرر (${g.extra.length}) وإبقاء واحد`} />
                  </form>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
