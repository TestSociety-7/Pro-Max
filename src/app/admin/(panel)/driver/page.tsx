import { ordersVisibleSince, seesSales } from "@/lib/roles";
import { redirect } from "next/navigation";
import { greetName, requireStaff } from "@/lib/auth";
import { Welcome } from "../../Welcome";
import { listOrders } from "@/lib/db";
import { STATUS_LABEL, formatMoney } from "@/lib/content";
import { SwipeOrders, type OrderRow } from "../../SwipeOrders";
import { SettledToast } from "../../SettleOrder";
import { fmtWhen } from "../../fmt";
import { shopDayStart } from "@/lib/shoptime";
import { orderPics } from "@/lib/stock";

export default async function DriverHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await requireStaff();
  if (me.role !== "driver") redirect("/admin");
  // only orders assigned to this driver are ever loaded
  const mine = await listOrders({ driverId: me.id, limit: 500 });
  const pics = await orderPics(mine).catch(() => new Map());
  const row = (o: (typeof mine)[number]): OrderRow => ({
    pics: pics.get(o.id),
    id: o.id,
    ref: o.ref,
    name: o.customerName,
    meta: fmtWhen(o.createdAt),
    area: o.area,
    item: `${o.quantity} × ${o.color === "—" ? o.productName : o.color}`,
    total: formatMoney(o.totalCents, o.currency),
    status: o.status,
    statusLabel: o.driverAcceptedAt || o.status === "delivered" || o.status === "cancelled" ? STATUS_LABEL[o.status] : "بانتظار قبولك",
    phone: o.phone,
    waText: "",
    waStatus: "unknown",
    notMine: !o.driverAcceptedAt && o.status !== "delivered",
  });
  const open = mine.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
  // finished orders from before the current two days leave the driver's list (person 2026-12-22); open ones stay until delivered
  const visibleSince = ordersVisibleSince(me.role);
  const done = mine.filter((o) => (o.status === "delivered" || o.status === "cancelled") && (!visibleSince || o.createdAt >= visibleSince));
  const settled = done.filter((o) => o.status === "delivered");
  const cancelled = done.filter((o) => o.status === "cancelled");
  const toCollect = open.reduce((n, o) => n + o.totalCents, 0);
  const cur = mine[0]?.currency ?? "ILS";
  const since = shopDayStart(0);
  const today = mine.filter((o) => o.status === "delivered" && o.statusUpdatedAt >= since);
  const collectedToday = today.reduce((n, o) => n + o.totalCents, 0);
  const sales = seesSales(me.role); // money totals: developer only (person 2026-12-09)

  return (
    <>
      <Welcome name={greetName(me)} signedIn={(await searchParams).welcome === "1"} summary={open.length > 0 ? `لديك ${open.length} بانتظار التوصيل` : "لا توجد توصيلات الآن"} />
      <div className="page-head">
        <div>
          <p className="eyebrow">مرحباً {me.name}</p>
          <h1>توصيلاتي</h1>
        </div>
      </div>
      <section className="stats" aria-label="ملخص">
        <div className="stat stat-hot">
          <span className="stat-label">بانتظار التوصيل</span>
          <span className="stat-value">{open.length}</span>
          <span className="stat-foot">{open.filter((o) => !o.driverAcceptedAt).length} بانتظار قبولك</span>
        </div>
        {sales && (
        <div className="stat">
          <span className="stat-label">للتحصيل</span>
          <span className="stat-value stat-money">{formatMoney(toCollect, cur)}</span>
          <span className="stat-foot">نقداً عند الاستلام</span>
        </div>
        )}
        <div className="stat">
          <span className="stat-label">{sales ? "حصّلت اليوم" : "وصّلت اليوم"}</span>
          {sales ? (
            <span className="stat-value stat-money">{formatMoney(collectedToday, cur)}</span>
          ) : (
            <span className="stat-value">{today.length}</span>
          )}
          <span className="stat-foot">
            {today.length} طلب اليوم · {settled.length} منذ البداية
          </span>
        </div>
      </section>

      {open.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <h2>لا توجد توصيلات الآن</h2>
          <p>عندما يُسند إليك طلب يظهر هنا فوراً، مع إشعار إن فعّلت الجرس 🔔.</p>
        </div>
      ) : (
        <SwipeOrders rows={open.map(row)} canCopy={false} canSettle hrefBase="/admin/driver" />
      )}

      <SettledToast />
      {settled.length > 0 && (
        <>
          <h2 className="section-title">تم ترحيلهم ({settled.length})</h2>
          <SwipeOrders rows={settled.slice(0, 50).map(row)} canCopy={false} canCall={false} canSettle hrefBase="/admin/driver" />
        </>
      )}
      {cancelled.length > 0 && (
        <>
          <h2 className="section-title">الملغية</h2>
          <SwipeOrders rows={cancelled.slice(0, 50).map(row)} canCopy={false} canCall={false} hrefBase="/admin/driver" />
        </>
      )}
    </>
  );
}
