import "server-only";
import { after } from "next/server";
import { type Order } from "./db";
import { STATUS_CUSTOMER_TEXT, STATUS_LABEL, type OrderStatus } from "./content";
import { addOrderEvent, assignCompany, assignDriver, audit, getStaff, listCustomerSubs, setReady, setStatus, type Actor } from "./ops";
import { notifyCustomer, notifyRole, notifyUser } from "./push";
import { moveStockFor } from "./stock";

// Every change to an order goes through here, so the status history, the audit log
// and the customer's notifications always stay in step for every role.

const trackUrl = (o: Order) => (o.trackToken ? `/track/${o.trackToken}` : "/track");

/** What the customer reads first on the lock screen. */
const PUSH_TITLE: Partial<Record<OrderStatus, string>> = {
  confirmed: "طلبك مؤكَّد",
  preparing: "طلبك قيد التجهيز",
  shipped: "طلبك في الطريق",
  delayed: "طلبك سيتأخر قليلاً",
  delivered: "تم توصيل طلبك",
  failed: "لم نتمكن من توصيل طلبك",
  cancelled: "أُلغي طلبك",
};

function pushCustomer(o: Order, body: string, status?: OrderStatus) {
  if (!o.trackToken) return;
  after(() =>
    notifyCustomer(o.id, {
      title: status && PUSH_TITLE[status] ? `${PUSH_TITLE[status]} · ${o.ref}` : `طلبك ${o.ref}`,
      body,
      url: trackUrl(o),
      tag: `order-${o.ref}`,
    }),
  );
}

export async function changeStatus(
  o: Order,
  status: OrderStatus,
  actor: Actor,
  extra: { message?: string; failReason?: string } = {},
): Promise<{ phones: number }> {
  const message = (extra.message ?? "").trim().slice(0, 400);
  const failReason = (extra.failReason ?? "").trim().slice(0, 400);
  await setStatus(o.id, status, { failReason });
  const base = status === "new" ? "" : STATUS_CUSTOMER_TEXT[status];
  const reason = status === "failed" && failReason ? `السبب: ${failReason}` : "";
  const publicText = [base, reason, message].filter(Boolean).join("\n");
  await addOrderEvent(o.id, {
    kind: "status",
    status,
    actor,
    publicText,
    detail: [`${STATUS_LABEL[o.status] ?? o.status} ← ${STATUS_LABEL[status]}`, failReason && `سبب الفشل: ${failReason}`].filter(Boolean).join(" · "),
  });
  await audit(actor, "order.status", o.ref, `${o.status} → ${status}${failReason ? ` (${failReason})` : ""}${message ? ` · رسالة: ${message}` : ""}`);
  if (publicText) pushCustomer(o, publicText, status);
  // the warehouse hears about every confirmed order it has to prepare
  if (status === "confirmed" && o.status !== "confirmed") {
    after(() =>
      notifyRole("supplier", {
        title: `📦 طلب للتجهيز ${o.ref}`,
        body: `${o.productName} · ${o.quantity} × ${o.color}`,
        url: `/admin/warehouse`,
        tag: `prep-${o.ref}`,
      }),
    );
  }
  if (!publicText || !o.trackToken) return { phones: 0 };
  return { phones: await listCustomerSubs(o.id).then((l) => l.length, () => 0) };
}

/** One line for whoever changed the status: did the customer's phone get it? */
export const pushNote = (phones: number) => (phones ? "أُرسل إشعار إلى هاتف الزبون." : "الزبون لم يفعّل الإشعارات، فلن يصله إشعار.");

/** Warehouse: the order is packed and waiting for the delivery company. */
export async function markReady(o: Order, ready: boolean, actor: Actor) {
  if (ready === !!o.readyAt) return;
  await setReady(o.id, ready);
  // packed orders leave the warehouse stock; undoing puts them back
  const moved = await moveStockFor(o, ready ? -1 : 1).catch((e) => {
    console.error("stock move", e);
    return "";
  });
  await addOrderEvent(o.id, { kind: "ready", actor, detail: (ready ? "جاهز للاستلام من المخزن" : "أُلغي «جاهز للاستلام»") + (moved ? ` · المخزون: ${moved}` : "") });
  await audit(actor, "order.ready", o.ref, (ready ? "جاهز" : "غير جاهز") + (moved ? ` · ${moved}` : ""));
  if (ready) {
    const to = o.driverId || o.companyId;
    if (to)
      after(() =>
        notifyUser(to, { title: `✅ جاهز للاستلام ${o.ref}`, body: [o.customerName, o.area].filter(Boolean).join(" · "), url: o.driverId ? `/admin/driver/${o.id}` : `/admin/delivery`, tag: `ready-${o.ref}` }),
      );
  }
}

/**
 * Hand an order to a delivery company and/or one of its drivers.
 * A driver who belongs to a company brings the order to that company too.
 */
export async function assignDelivery(o: Order, want: { companyId: number; driverId: number }, actor: Actor): Promise<{ ok: boolean; message: string }> {
  let companyId = want.companyId;
  let companyName = "";
  let driverName = "";
  if (want.driverId) {
    const d = await getStaff(want.driverId);
    if (!d || d.role !== "driver" || !d.active) return { ok: false, message: "اختر سائقاً فعّالاً." };
    driverName = d.name;
    if (d.parentId) companyId = d.parentId;
  }
  if (companyId) {
    const c = await getStaff(companyId);
    if (!c || c.role !== "delivery" || !c.active) return { ok: false, message: "اختر شركة توصيل فعّالة." };
    companyName = c.name;
  }
  if (companyId === o.companyId && want.driverId === o.driverId) return { ok: true, message: "لم يتغير شيء." };
  if (companyId !== o.companyId) await assignCompany(o.id, companyId);
  if (want.driverId !== o.driverId) await assignDriver(o.id, want.driverId);
  const detail = [companyId ? `شركة التوصيل: ${companyName}` : "بدون شركة توصيل", want.driverId ? `السائق: ${driverName}` : "بدون سائق"].join(" · ");
  await addOrderEvent(o.id, { kind: "assign", actor, detail });
  await audit(actor, "order.assign", o.ref, detail);
  const body = [o.customerName, o.area, o.address].filter(Boolean).join(" · ");
  if (want.driverId && want.driverId !== o.driverId)
    after(() => notifyUser(want.driverId, { title: `🚚 توصيل جديد ${o.ref}`, body, url: `/admin/driver/${o.id}`, tag: `assign-${o.ref}` }));
  if (companyId && companyId !== o.companyId && companyId !== actor.id)
    after(() => notifyUser(companyId, { title: `🚚 طلب جديد لشركتكم ${o.ref}`, body, url: `/admin/delivery`, tag: `company-${o.ref}` }));
  return { ok: true, message: detail };
}

/** An optional reminder or a message about the products, shown on the tracking page and sent as a notification. */
export async function messageCustomer(o: Order, kind: "remind" | "message", text: string, actor: Actor) {
  const body = text.trim().slice(0, 500);
  await addOrderEvent(o.id, { kind, actor, publicText: body, detail: kind === "remind" ? "تذكير للزبون" : "رسالة للزبون" });
  await audit(actor, kind === "remind" ? "customer.remind" : "customer.message", o.ref, body);
  pushCustomer(o, body);
}

