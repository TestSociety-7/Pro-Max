import "server-only";
import { after } from "next/server";
import { getOrder, type Order } from "./db";
import { STATUS_CUSTOMER_TEXT, STATUS_LABEL, type OrderStatus } from "./content";
import { addOrderEvent, assignDriver, audit, getStaff, setStatus, type Actor } from "./ops";
import { notifyCustomer, notifyUser } from "./push";

// Every change to an order goes through here, so the status history, the audit log
// and the customer's notifications always stay in step for every role.

const trackUrl = (o: Order) => (o.trackToken ? `/track/${o.trackToken}` : "/track");

function pushCustomer(o: Order, body: string) {
  if (!o.trackToken) return;
  after(() =>
    notifyCustomer(o.id, {
      title: `طلبك ${o.ref}`,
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
): Promise<void> {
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
  if (publicText) pushCustomer(o, publicText);
}

export async function assign(o: Order, driverId: number, actor: Actor): Promise<{ ok: boolean; message: string }> {
  if (driverId === o.driverId) return { ok: true, message: "لم يتغير السائق." };
  let driverName = "";
  if (driverId) {
    const d = await getStaff(driverId);
    if (!d || d.role !== "driver" || !d.active) return { ok: false, message: "اختر سائقاً فعّالاً." };
    driverName = d.name;
  }
  await assignDriver(o.id, driverId);
  await addOrderEvent(o.id, { kind: "assign", actor, detail: driverId ? `أُسند إلى السائق ${driverName}` : "أُلغي إسناد السائق" });
  await audit(actor, "order.assign", o.ref, driverId ? `السائق: ${driverName} (#${driverId})` : "بدون سائق");
  if (driverId) {
    after(() =>
      notifyUser(driverId, {
        title: `🚚 توصيل جديد ${o.ref}`,
        body: [o.customerName, o.area, o.address].filter(Boolean).join(" · "),
        url: `/admin/driver/${o.id}`,
        tag: `assign-${o.ref}`,
      }),
    );
  }
  return { ok: true, message: driverId ? `تم إسناد الطلب إلى ${driverName}.` : "تم إلغاء إسناد السائق." };
}

/** An optional reminder or a message about the products, shown on the tracking page and sent as a notification. */
export async function messageCustomer(o: Order, kind: "remind" | "message", text: string, actor: Actor) {
  const body = text.trim().slice(0, 500);
  await addOrderEvent(o.id, { kind, actor, publicText: body, detail: kind === "remind" ? "تذكير للزبون" : "رسالة للزبون" });
  await audit(actor, kind === "remind" ? "customer.remind" : "customer.message", o.ref, body);
  pushCustomer(o, body);
}

export async function reload(id: number) {
  return getOrder(id);
}
