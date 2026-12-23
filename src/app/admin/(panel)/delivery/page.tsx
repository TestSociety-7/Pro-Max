import Link from "next/link";
import { ordersVisibleSince, seesSales } from "@/lib/roles";
import { greetName, requirePerm } from "@/lib/auth";
import { Welcome } from "../../Welcome";
import { listOrders } from "@/lib/db";
import { cashByDriver, listStaff } from "@/lib/ops";
import { STATUS_LABEL, formatMoney } from "@/lib/content";
import { shopDayStart } from "@/lib/shoptime";
import { AdminForm, Field } from "../../AdminForm";
import { companyAssign } from "../../staff-actions";
import { IcPhone, IcKey } from "../../icons";
import { SettleOrder } from "../../SettleOrder";
import { SettledGroup } from "../../SettledTabs";
import { fmtDate } from "../../fmt";
import { OrderThumb } from "../../OrderThumb";
import { orderPics } from "@/lib/stock";

export default async function DeliveryCompanyPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await requirePerm("delivery.manage");
  const [orders, staff, today] = await Promise.all([
    me.role === "developer" ? listOrders({ limit: 500 }).then((l) => l.filter((o) => o.companyId > 0)) : listOrders({ companyId: me.id, limit: 500 }),
    listStaff(),
    cashByDriver(shopDayStart(0)),
  ]);
  const all = me.role === "developer"; // the developer sees every company
  const drivers = staff.filter((u) => u.role === "driver" && (all ? u.parentId > 0 : u.parentId === me.id));
  const name = new Map(staff.map((u) => [u.id, u.name]));
  const open = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
  const visibleSince = ordersVisibleSince(me.role);
  const settled = orders.filter((o) => o.status === "delivered" && (!visibleSince || o.createdAt >= visibleSince));
  const unassigned = open.filter((o) => !o.driverId);
  const myCash = today.filter((c) => drivers.some((d) => d.id === c.driverId));
  const cur = orders[0]?.currency ?? "ILS";
  const totalToday = myCash.reduce((n, c) => n + c.cents, 0);
  const sales = seesSales(me.role); // money totals: developer only (person 2026-12-09)
  const pics = await orderPics(open).catch(() => new Map());

  return (
    <>
      {me.role === "delivery" && <Welcome name={greetName(me)} signedIn={(await searchParams).welcome === "1"} summary={unassigned.length > 0 ? `لديك ${unassigned.length} بدون سائق` : "كل الطلبات لها سائق"} />}
      <div className="page-head">
        <div>
          <p className="eyebrow">مرحباً {me.name}</p>
          <h1>{all ? "التوصيل · كل الشركات" : "شركة التوصيل"}</h1>
        </div>
        {me.role === "developer" && (
          <Link href="/admin/accounts" className="a-btn">
            <IcKey /> سائقو الشركة ({drivers.length})
          </Link>
        )}
      </div>

      <section className="stats" aria-label="ملخص">
        <div className="stat stat-hot">
          <span className="stat-label">بدون سائق</span>
          <span className="stat-value">{unassigned.length}</span>
          <span className="stat-foot">اختر لها سائقاً</span>
        </div>
        <div className="stat">
          <span className="stat-label">قيد التوصيل</span>
          <span className="stat-value">{open.length}</span>
          <span className="stat-foot">{open.filter((o) => o.readyAt).length} جاهز في المخزن</span>
        </div>
        <div className="stat">
          <span className="stat-label">{sales ? "تحصيل اليوم" : "تم توصيله اليوم"}</span>
          {sales ? (
            <span className="stat-value stat-money">{formatMoney(totalToday, cur)}</span>
          ) : (
            <span className="stat-value">{myCash.reduce((n, c) => n + c.orders, 0)}</span>
          )}
          <span className="stat-foot">{myCash.reduce((n, c) => n + c.orders, 0)} طلب تم توصيله اليوم</span>
        </div>
      </section>

      <section className="card">
        <h2>{sales ? "تحصيل السائقين اليوم" : "توصيلات السائقين اليوم"}</h2>
        {drivers.length === 0 ? (
          <p className="muted">
            لا يوجد سائقون بعد.{me.role === "developer" && <> <Link href="/admin/accounts">أضف سائقاً</Link>.</>}
          </p>
        ) : (
          <dl className="dl">
            {drivers.map((d) => {
              const c = myCash.find((x) => x.driverId === d.id);
              return (
                <div key={d.id} style={{ display: "contents" }}>
                  <dt dir="auto">{d.name}</dt>
                  <dd>
                    {sales && <>{formatMoney(c?.cents ?? 0, cur)} · </>}
                    {c?.orders ?? 0} طلب
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      <h2 className="section-title">طلبات الشركة ({open.length})</h2>
      {open.length === 0 ? (
        <div className="empty">
          <h2>لا توجد طلبات الآن</h2>
          <p>عندما يُسند طلب لشركتكم يظهر هنا مع إشعار.</p>
        </div>
      ) : (
        <ul className="prep-list">
          {open.map((o, i) => (
            <li key={o.id} data-order={o.id} className="prep-card" style={{ ["--i" as string]: Math.min(i, 12) }}>
              <div className="prep-top">
                <OrderThumb pics={pics.get(o.id)} />
                <strong className="o-ref">{o.ref}</strong>
                <span className={`badge badge-${o.status}`}>{STATUS_LABEL[o.status]}</span>
              </div>
              <p className="prep-item" dir="auto">
                {all && <span className="badge">{name.get(o.companyId) ?? "شركة"}</span>} <b>{o.customerName}</b> · {o.area}
              </p>
              <p className="prep-to" dir="auto">
                {o.address} · {o.quantity} × {o.productName}
              </p>
              <p className="a-hint">
                {fmtDate(o.createdAt)} · {sales ? "للتحصيل" : "الإجمالي"} {formatMoney(o.totalCents, o.currency)} ·{" "}
                {o.readyAt ? "جاهز في المخزن ✓" : "قيد التجهيز في المخزن"}
                {o.driverId ? ` · ${o.driverAcceptedAt ? "قَبِل" : "بانتظار قبول"} ${name.get(o.driverId) ?? ""}` : ""}
              </p>
              <div className="prep-actions">
                <a href={`tel:${o.phone}`} className="a-btn" aria-label={`اتصل بـ ${o.customerName}`}>
                  <IcPhone />
                </a>
                {drivers.length > 0 && (
                  <AdminForm action={companyAssign} submitLabel={o.driverId ? "تغيير السائق" : "إسناد"} className="inline-assign">
                    <input type="hidden" name="id" value={o.id} />
                    <Field name="driverId" htmlId={`drv-${o.id}`} label="السائق">
                      <select id={`drv-${o.id}`} name="driverId" defaultValue={String(o.driverId)}>
                        <option value="0">بدون سائق</option>
                        {drivers
                          .filter((d) => d.parentId === o.companyId && (d.active || d.id === o.driverId))
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  </AdminForm>
                )}
              </div>
              <SettleOrder id={o.id} name={o.customerName} status={o.status} />
            </li>
          ))}
        </ul>
      )}
      <SettledGroup orders={settled} />
    </>
  );
}
