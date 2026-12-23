import { can, greetName, requirePerm } from "@/lib/auth";
import { Welcome } from "../../Welcome";
import { listOrders } from "@/lib/db";
import { listStaff } from "@/lib/ops";
import { stockOverview } from "@/lib/stock";
import { STATUS_LABEL } from "@/lib/content";
import { AdminForm } from "../../AdminForm";
import { ActionButton } from "../../ActionButton";
import { saveStock, warehouseUpdate } from "../../staff-actions";
import { f } from "@/app/admin/fieldProps";
import { SettleOrder } from "../../SettleOrder";
import { SettledGroup } from "../../SettledTabs";
import { ordersVisibleSince } from "@/lib/roles";
import { fmtDate } from "../../fmt";
import { OrderThumb } from "../../OrderThumb";
import { orderPics } from "@/lib/stock";

export default async function WarehousePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await requirePerm("orders.prepare");
  // the warehouse sees confirmed orders (the aunt confirms first) until they leave with the driver
  const [orders, settled, staff] = await Promise.all([
    listOrders({ statuses: ["confirmed", "preparing"], limit: 500 }),
    listOrders({ status: "delivered", limit: 50, createdSince: ordersVisibleSince(me.role) }),
    listStaff().catch(() => []),
  ]);
  const stock = await stockOverview(orders);
  const name = new Map(staff.map((u) => [u.id, u.name]));
  const todo = orders.filter((o) => !o.readyAt).reverse(); // oldest first
  const ready = orders.filter((o) => o.readyAt);
  const pics = await orderPics(orders).catch(() => new Map());

  return (
    <>
      {me.role === "supplier" && <Welcome name={greetName(me)} signedIn={(await searchParams).welcome === "1"} summary={todo.length > 0 ? `لديك ${todo.length} للتجهيز` : "لا توجد طلبات للتجهيز الآن"} />}
      <div className="page-head">
        <div>
          <p className="eyebrow">مرحباً {me.name}</p>
          <h1>المخزن والتجهيز</h1>
        </div>
      </div>

      <section className="stats" aria-label="ملخص">
        <div className="stat stat-hot">
          <span className="stat-label">للتجهيز</span>
          <span className="stat-value">{todo.length}</span>
          <span className="stat-foot">{todo.filter((o) => o.status === "preparing").length} قيد التجهيز الآن</span>
        </div>
        <div className="stat">
          <span className="stat-label">جاهز للاستلام</span>
          <span className="stat-value">{ready.length}</span>
          <span className="stat-foot">بانتظار شركة التوصيل</span>
        </div>
        <div className="stat">
          <span className="stat-label">قطع في المخزن</span>
          <span className="stat-value">{stock.reduce((n, i) => n + i.qty, 0)}</span>
          <span className="stat-foot">{stock.filter((i) => i.qty - i.reserved <= 2).length} منتج يقارب النفاد</span>
        </div>
      </section>

      <section className="card">
        <h2>المخزون</h2>
        <AdminForm action={saveStock} submitLabel="حفظ المخزون">
          <div className="stock-grid">
            {stock.map((i) => {
              const left = i.qty - i.reserved;
              return (
                <div key={i.key} className={`stock-row${left <= 0 ? " is-out" : left <= 2 ? " is-low" : ""}`}>
                  <span className="stock-name" dir="auto">
                    {i.label}
                  </span>
                  <span className="stock-meta">
                    مطلوب للطلبات: {i.reserved} · يبقى بعدها: <b>{left}</b>
                  </span>
                  <input type="hidden" name={`was_${i.key}`} value={i.qty} />
                  <label className="sr-only" htmlFor={`stock_${i.key}`}>
                    الكمية في المخزن: {i.label}
                  </label>
                  <input {...f(`stock_${i.key}`)} defaultValue={i.qty} inputMode="numeric" className="stock-input" />
                </div>
              );
            })}
          </div>
          <p className="a-hint">اكتب العدد الموجود فعلاً في المخزن. عند الضغط على «جاهز للاستلام» يُخصم الطلب تلقائياً.</p>
        </AdminForm>
      </section>

      <h2 className="section-title">طلبات للتجهيز ({todo.length})</h2>
      {todo.length === 0 ? (
        <div className="empty">
          <h2>لا توجد طلبات للتجهيز</h2>
          <p>تظهر هنا الطلبات بعد تأكيدها، مع إشعار إن فعّلت الجرس 🔔.</p>
        </div>
      ) : (
        <ul className="prep-list">
          {todo.map((o, i) => (
            <li key={o.id} data-order={o.id} className="prep-card" style={{ ["--i" as string]: Math.min(i, 12) }}>
              <div className="prep-top">
                <OrderThumb pics={pics.get(o.id)} />
                <strong className="o-ref">{o.ref}</strong>
                <span className={`badge badge-${o.status}`}>{STATUS_LABEL[o.status]}</span>
              </div>
              <p className="prep-item" dir="auto">
                <b>{o.quantity} ×</b> {o.productName}
                {o.color && o.color !== "—" ? ` · ${o.color}` : ""}
              </p>
              <p className="prep-to" dir="auto">
                {o.customerName} · {o.area} · {o.address}
              </p>
              <p className="a-hint">
                {fmtDate(o.createdAt)}
                {o.companyId ? ` · شركة التوصيل: ${name.get(o.companyId) ?? "—"}` : " · لم تُحدد شركة التوصيل بعد"}
                {o.driverId ? ` · السائق: ${name.get(o.driverId) ?? "—"}` : ""}
              </p>
              <div className="prep-actions">
                {o.status === "confirmed" && <ActionButton action={warehouseUpdate} fields={{ id: o.id, step: "preparing" }} label="بدء التجهيز" className="a-btn" />}
                <ActionButton action={warehouseUpdate} fields={{ id: o.id, step: "ready" }} label="جاهز للاستلام ✓" />
              </div>
              <SettleOrder id={o.id} name={o.customerName} status={o.status} />
            </li>
          ))}
        </ul>
      )}

      {ready.length > 0 && (
        <>
          <h2 className="section-title">جاهز للاستلام ({ready.length})</h2>
          <ul className="prep-list">
            {ready.map((o) => (
              <li key={o.id} className="prep-card is-ready">
                <div className="prep-top">
                  <OrderThumb pics={pics.get(o.id)} />
                  <strong className="o-ref">{o.ref}</strong>
                  <span className="badge badge-delivered">جاهز</span>
                </div>
                <p className="prep-item" dir="auto">
                  <b>{o.quantity} ×</b> {o.productName}
                  {o.color && o.color !== "—" ? ` · ${o.color}` : ""}
                </p>
                <p className="a-hint">
                  جاهز منذ {fmtDate(o.readyAt)}
                  {o.companyId ? ` · ${name.get(o.companyId) ?? ""}` : ""}
                  {o.driverId ? ` · السائق: ${name.get(o.driverId) ?? "—"}` : " · بانتظار تحديد السائق"}
                </p>
                <div className="prep-actions">
                  <ActionButton action={warehouseUpdate} fields={{ id: o.id, step: "unready" }} label="تراجع" className="a-btn" />
                </div>
                <SettleOrder id={o.id} name={o.customerName} status={o.status} />
              </li>
            ))}
          </ul>
        </>
      )}
      <SettledGroup orders={settled} />
      {can(me, "reports.view") && <p className="a-hint" style={{ marginTop: 18 }}>هذه الصفحة هي ما يراه المورّد في حسابه.</p>}
    </>
  );
}
