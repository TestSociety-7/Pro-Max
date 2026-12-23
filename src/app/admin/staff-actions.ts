"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { actorOf, can, getMainRole, hashPassword, passwordTaken, requirePerm, requireStaff, setMainRole, type Staff } from "@/lib/auth";
import { createOrder, deleteAllOrders, deleteOrders, deleteOrdersBefore, getOrder, getSettings, listOrders, setCallResult, setWaReceived } from "@/lib/db";
import {
  acceptAssignment,
  addOrderEvent,
  audit,
  createStaff,
  deleteOrderEvents,
  deleteStaff,
  pulseFingerprint,
  listDeliveryCompanies,
  findStaffForLogin,
  getStaff,
  listStaff,
  MAIN_USERNAME,
  rateLimited,
  setAdminNote,
  setDeliveryNote,
  updateCustomerInfo,
  updateOrderItems,
  updateStaff,
  USERNAME_RE,
  type Actor,
} from "@/lib/ops";
import { canConfirm } from "@/lib/queue";
import { assignDelivery, changeStatus, markReady, messageCustomer, pushNote } from "@/lib/orderflow";
import { BULK_SHIP_FROM, DRIVER_STATUSES, STATUS_LABEL, isStatus, isWaMark, toCents, type OrderStatus } from "@/lib/content";
import { cleanPhone } from "@/lib/validation";
import { EMPLOYEE_DEFAULT_PERMS, EMPLOYEE_PERMS, isEmployeePerm, isRole, manageableRoles, ordersVisibleSince, type Role } from "@/lib/roles";
import { deleteUserSessions } from "@/lib/db";
import type { FormState } from "./actions";
import { isKeepDays, keepFromIso, leftText } from "./fmt";

const s = (fd: FormData, k: string, max = 2000) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
const idOf = (fd: FormData, k = "id") => {
  const n = Number(fd.get(k));
  return Number.isInteger(n) && n > 0 ? n : 0;
};
const PHONE_RE = /^\+?\d{7,15}$/;

function refresh(orderId?: number) {
  revalidatePath("/admin");
  revalidatePath("/admin/driver");
  revalidatePath("/admin/delivery");
  revalidatePath("/admin/warehouse");
  if (orderId) {
    revalidatePath(`/admin/orders/${orderId}`);
    revalidatePath(`/admin/driver/${orderId}`);
  }
}

/* ------------------------------ drivers -------------------------------- */

/** Live refresh for the driver / delivery company / warehouse screens. */
export async function driverPulse(): Promise<string> {
  const me = await requireStaff();
  if (me.role === "driver") return pulseFingerprint({ driverId: me.id });
  if (me.role === "delivery") return pulseFingerprint({ companyId: me.id });
  if (me.role === "supplier") return pulseFingerprint({ warehouse: true });
  return "";
}

/* ----------------------------- «دورك الآن» ------------------------------ */

const CALL_AGAIN = [30, 60, 180]; // minutes

/**
 * The result of a call to confirm a new order. «أكّد» is the only status an employee can set, and
 * only on a new order; the other two just say when to call again (person 2026-12-22).
 */
export async function callResult(id: number, result: "confirm" | "no_answer" | "later", minutes = 30): Promise<{ ok: boolean; message: string }> {
  const me = await requireStaff();
  if (!canConfirm(me)) return { ok: false, message: "هذا الحساب لا يؤكّد الطلبات." };
  const o = await getOrder(Number.isInteger(id) ? id : 0);
  const since = ordersVisibleSince(me.role);
  if (!o || (since && o.createdAt < since)) return { ok: false, message: "هذا الطلب لم يعد في القائمة." };
  if (o.status !== "new") return { ok: true, message: `الطلب صار «${STATUS_LABEL[o.status]}» قبل قليل.` };
  const actor = await actorOf(me);
  if (result === "confirm") {
    const { phones } = await changeStatus(o, "confirmed", actor);
    refresh(o.id);
    return { ok: true, message: `تأكّد طلب ${o.customerName}. ${pushNote(phones)}` };
  }
  if (result !== "no_answer" && result !== "later") return { ok: false, message: "إجراء غير صالح." };
  const wait = result === "no_answer" ? 30 : CALL_AGAIN.includes(minutes) ? minutes : 60;
  await setCallResult(o.id, result, new Date(Date.now() + wait * 60_000).toISOString());
  const text = `${result === "no_answer" ? "لم يرد الزبون" : "تأجّل الاتصال"}، يعود بعد ${leftText(wait * 60_000)}`;
  await addOrderEvent(o.id, { kind: "note", actor, detail: text });
  await audit(actor, "order.call", o.ref, text);
  refresh(o.id);
  return { ok: true, message: `${text}.` };
}

/** The team's own note on an order; the customer never sees it. */
export async function saveOrderNote(id: number, note: string): Promise<{ ok: boolean; message: string }> {
  const me = await requirePerm("orders.view");
  const o = await getOrder(Number.isInteger(id) ? id : 0);
  const since = ordersVisibleSince(me.role);
  if (!o || typeof note !== "string" || (since && o.createdAt < since)) return { ok: false, message: "هذا الطلب لم يعد موجوداً." };
  const text = note.trim().slice(0, 1000);
  if (text === o.adminNote) return { ok: true, message: "الملاحظة محفوظة." };
  await setAdminNote(o.id, text);
  const actor = await actorOf(me);
  await addOrderEvent(o.id, { kind: "note", actor, detail: text ? `ملاحظة داخلية: ${text}` : "مُسحت الملاحظة الداخلية" });
  await audit(actor, "order.note", o.ref, text.slice(0, 200));
  refresh(o.id);
  return { ok: true, message: text ? "حُفظت الملاحظة، ويراها الفريق فقط." : "مُسحت الملاحظة." };
}

/* ------------------------------ warehouse ------------------------------- */

async function warehouseOrder(fd: FormData) {
  const me = await requirePerm("orders.prepare");
  const o = await getOrder(idOf(fd));
  return { me, o };
}

/** Supplier: start preparing (the customer is told), or mark packed and ready for pickup. */
export async function warehouseUpdate(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, o } = await warehouseOrder(fd);
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const step = s(fd, "step");
  const actor = await actorOf(me);
  if (step === "preparing") {
    if (o.status !== "confirmed") return { message: "يمكن البدء بتجهيز الطلبات المؤكدة فقط." };
    await changeStatus(o, "preparing", actor);
  } else if (step === "ready" || step === "unready") {
    if (o.status !== "confirmed" && o.status !== "preparing") return { message: "هذا الطلب خرج من المخزن." };
    await markReady(o, step === "ready", actor);
  } else return { message: "إجراء غير صالح." };
  refresh(o.id);
  return { ok: true, message: step === "preparing" ? "بدأ التجهيز. وصل إشعار للزبون." : step === "ready" ? "الطلب جاهز للاستلام. خُصم من المخزون." : "تم التراجع وأُعيد للمخزون." };
}

/* --------------------------- delivery company --------------------------- */

/** Delivery company: give one of its orders to one of its own drivers. */
export async function companyAssign(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("delivery.manage");
  const o = await getOrder(idOf(fd));
  if (!o || (me.role !== "developer" && o.companyId !== me.id) || !o.companyId) return { message: "هذا الطلب ليس لشركتكم." };
  if (o.status === "delivered" || o.status === "cancelled") return { message: "هذا الطلب مغلق." };
  const driverId = Number(fd.get("driverId")) || 0;
  if (driverId) {
    const d = await getStaff(driverId);
    if (!d || d.role !== "driver" || d.parentId !== o.companyId) return { message: "اختر أحد سائقي شركتكم." };
  }
  const r = await assignDelivery(o, { companyId: o.companyId, driverId }, await actorOf(me));
  refresh(o.id);
  return r;
}

async function myDelivery(fd: FormData) {
  const me = await requireStaff();
  if (me.role !== "driver") redirect("/admin");
  const o = await getOrder(idOf(fd));
  // a driver can only ever touch orders assigned to them
  if (!o || o.driverId !== me.id) return { me, o: null };
  return { me, o };
}

export async function driverAccept(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, o } = await myDelivery(fd);
  if (!o) return { message: "هذا الطلب غير مُسند إليك." };
  if (await acceptAssignment(o.id, me.id)) {
    const actor = await actorOf(me);
    await addOrderEvent(o.id, { kind: "accept", actor, detail: `السائق ${me.name} قبل التوصيل` });
    await audit(actor, "driver.accept", o.ref);
  }
  refresh(o.id);
  return { ok: true, message: "تم قبول التوصيل." };
}

export async function driverUpdate(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, o } = await myDelivery(fd);
  if (!o) return { message: "هذا الطلب غير مُسند إليك." };
  const status = fd.get("status");
  if (!isStatus(status) || !DRIVER_STATUSES.includes(status)) return { message: "اختر حالة صحيحة." };
  if (o.status === "delivered" || o.status === "cancelled") return { message: "هذا الطلب مغلق ولا يمكن تغييره." };
  if (!o.driverAcceptedAt) return { message: "اقبل التوصيل أولاً." };
  const failReason = s(fd, "failReason", 400);
  if (status === "failed" && !failReason) return { message: "اكتب سبب فشل التوصيل.", errors: { failReason: "اكتب السبب." } };
  const message = status === "delayed" ? s(fd, "delayNote", 300) : "";
  const { phones } = await changeStatus(o, status, await actorOf(me), { failReason, message });
  refresh(o.id);
  return { ok: true, message: `تم التحديث: ${STATUS_LABEL[status]}. ${pushNote(phones)}` };
}

export async function driverNote(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, o } = await myDelivery(fd);
  if (!o) return { message: "هذا الطلب غير مُسند إليك." };
  const note = s(fd, "deliveryNote", 1000);
  await setDeliveryNote(o.id, note);
  const actor = await actorOf(me);
  await addOrderEvent(o.id, { kind: "note", actor, detail: `ملاحظة التوصيل: ${note}` });
  await audit(actor, "driver.note", o.ref, note);
  refresh(o.id);
  return { ok: true, message: "تم حفظ ملاحظة التوصيل." };
}

/* ------------------------------ orders --------------------------------- */

export async function assignOrder(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("orders.assign");
  const o = await getOrder(idOf(fd));
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const driverId = Number(fd.get("driverId")) || 0;
  const companyId = Number(fd.get("companyId")) || 0;
  const r = await assignDelivery(o, { companyId, driverId }, await actorOf(me));
  refresh(o.id);
  return r;
}

/** Customer details (employees with «تعديل», owner, developer). */
export async function editCustomer(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("orders.edit");
  const o = await getOrder(idOf(fd));
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const errors: Record<string, string> = {};
  const next = {
    customerName: s(fd, "customerName", 80),
    phone: cleanPhone(s(fd, "phone", 30)),
    address: s(fd, "address", 300),
    area: s(fd, "area", 120),
    note: s(fd, "note", 500),
  };
  if (next.customerName.length < 2) errors.customerName = "اكتب الاسم.";
  if (!PHONE_RE.test(next.phone)) errors.phone = "رقم هاتف غير صالح.";
  if (next.address.length < 3) errors.address = "اكتب العنوان.";
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة.", errors };
  await updateCustomerInfo(o.id, next);
  const changed = (Object.keys(next) as (keyof typeof next)[]).filter((k) => next[k] !== o[k]);
  const actor = await actorOf(me);
  if (changed.length) {
    const detail = changed.map((k) => `${k}: «${o[k]}» → «${next[k]}»`).join(" · ");
    await addOrderEvent(o.id, { kind: "edit", actor, detail });
    await audit(actor, "order.edit", o.ref, detail);
  }
  refresh(o.id);
  return { ok: true, message: "تم حفظ معلومات الزبون." };
}

/** Developer: product, quantity and prices. */
export async function editOrderItems(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("orders.editAll");
  const o = await getOrder(idOf(fd));
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const errors: Record<string, string> = {};
  const money = (k: string) => {
    const n = Number(s(fd, k, 20).replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      errors[k] = "رقم غير صالح.";
      return 0;
    }
    return toCents(n);
  };
  const quantity = Number(s(fd, "quantity", 5));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) errors.quantity = "كمية غير صالحة.";
  const next = {
    productName: s(fd, "productName", 200),
    color: s(fd, "color", 40) || "—",
    quantity,
    unitPriceCents: money("unitPrice"),
    deliveryFeeCents: money("deliveryFee"),
    totalCents: money("total"),
  };
  if (!next.productName) errors.productName = "اكتب اسم المنتج.";
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة.", errors };
  await updateOrderItems(o.id, next);
  const actor = await actorOf(me);
  const detail = `المنتج: ${next.productName} · ${next.quantity} × ${next.color} · الإجمالي ${next.totalCents / 100}`;
  await addOrderEvent(o.id, { kind: "edit", actor, detail });
  await audit(actor, "order.editItems", o.ref, `قبل: ${o.productName} · ${o.quantity} × ${o.color} · ${o.totalCents / 100} | بعد: ${detail}`);
  refresh(o.id);
  return { ok: true, message: "تم حفظ تفاصيل الطلب." };
}

/** Developer only: permanent delete (kept in the audit log as a snapshot). */
export async function deleteOrderForever(fd: FormData) {
  const me = await requirePerm("orders.delete");
  const o = await getOrder(idOf(fd));
  if (o) {
    await deleteOrders([o.id]);
    await deleteOrderEvents([o.id]);
    await audit(await actorOf(me), "order.delete", o.ref, JSON.stringify(o));
  }
  refresh();
  redirect("/admin");
}

/** Developer account only: delete every order in one go (the person asked for this; no other role can). */
export async function deleteAllOrdersForever() {
  const me = await requirePerm("orders.delete");
  if (me.role !== "developer") redirect("/admin");
  const n = await deleteAllOrders();
  await audit(await actorOf(me), "order.deleteAll", `${n} طلب`);
  refresh();
  redirect("/admin");
}

/** «وصلت» / «ما وصلت» on an order card: did its WhatsApp message arrive? Internal only, the customer is not told. */
export async function markWaReceived(orderId: number, mark: string): Promise<{ ok: boolean }> {
  const me = await requirePerm("orders.view");
  if (!Number.isInteger(orderId) || orderId < 1 || !isWaMark(mark)) return { ok: false };
  try {
    const o = await getOrder(orderId);
    const since = ordersVisibleSince(me.role);
    if (!o || (since && o.createdAt < since)) return { ok: false };
    if (o.waReceived !== mark) {
      await setWaReceived(o.id, mark);
      await audit(await actorOf(me), "order.waReceived", o.ref, mark === "yes" ? "وصلت" : mark === "no" ? "ما وصلت" : "بدون تحديد");
    }
  } catch (e) {
    console.error("markWaReceived", e);
    return { ok: false };
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true };
}

/** «ترحيل» on an order: delivered to the customer and the cash received. Every account may do it
 *  on the orders it can see (person 2026-12-23: «واضحة أمام الموظف وكل الحسابات»). */
export async function settleOrder(orderId: number): Promise<{ ok: boolean; message: string }> {
  const me = await requireStaff();
  const o = await getOrder(Number.isInteger(orderId) ? orderId : 0);
  const since = ordersVisibleSince(me.role);
  const mine =
    !!o &&
    (me.role === "driver"
      ? o.driverId === me.id
      : me.role === "delivery"
        ? o.companyId === me.id
        : me.role === "supplier"
          ? ["confirmed", "preparing", "delivered"].includes(o.status) // what the warehouse page lists
          : can(me, "orders.view") && (!since || o.createdAt >= since));
  if (!o || !mine) return { ok: false, message: "هذا الطلب لم يعد في القائمة." };
  if (o.status === "cancelled") return { ok: false, message: "هذا الطلب ملغي ولا يمكن ترحيله." };
  if (me.role === "driver" && !o.driverAcceptedAt) return { ok: false, message: "اقبل التوصيل أولاً." };
  if (o.status !== "delivered") await changeStatus(o, "delivered", await actorOf(me));
  refresh(o.id);
  return { ok: true, message: "تم الترحيل." };
}

/** One tap: every open order this account can see moves to «في الطريق» (same path as changing each order by hand). */
export async function shipAllOrders() {
  const me = await requirePerm("orders.status");
  const actor = await actorOf(me);
  const done = await moveAll(BULK_SHIP_FROM, "shipped", actor, ordersVisibleSince(me.role));
  await audit(actor, "order.shipAll", `${done} طلب ← في الطريق`);
  refresh();
  redirect("/admin");
}

/** Developer account only: every open order is settled («ترحيل») at once; cancelled ones stay as they are (person 2026-12-23). */
export async function settleAllOrders() {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  const actor = await actorOf(me);
  const done = await moveAll([...BULK_SHIP_FROM, "shipped"], "delivered", actor, null);
  await audit(actor, "order.settleAll", `${done} طلب ← تم ترحيلهم`);
  refresh();
  redirect("/admin");
}

/** Same path as changing each order by hand, eight at a time. Returns how many moved. */
async function moveAll(from: OrderStatus[], to: OrderStatus, actor: Actor, createdSince: string | null): Promise<number> {
  const orders = await listOrders({ statuses: from, limit: 5000, createdSince });
  let done = 0;
  for (let i = 0; i < orders.length; i += 8) {
    const batch = orders.slice(i, i + 8);
    const r = await Promise.allSettled(batch.map((o) => changeStatus(o, to, actor)));
    r.forEach((x, k) => (x.status === "fulfilled" ? done++ : console.error("moveAll", to, batch[k].ref, x.reason)));
  }
  return done;
}

/** Developer account only: keep the last 2, 3 or 5 days of orders (shop time) and delete the rest. */
export async function deleteOldOrdersForever(fd: FormData) {
  const me = await requirePerm("orders.delete");
  if (me.role !== "developer") redirect("/admin");
  const keep = fd.get("keep");
  if (!isKeepDays(keep)) redirect("/admin");
  const cutoff = keepFromIso(Number(keep));
  const n = await deleteOrdersBefore(cutoff);
  await audit(await actorOf(me), "order.deleteOld", `${n} طلب قبل ${cutoff}`);
  refresh();
  redirect("/admin");
}

/** Developer: add an order by hand (e.g. taken over the phone). */
export async function createOrderByStaff(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("orders.create");
  const settings = await getSettings();
  const errors: Record<string, string> = {};
  const num = (k: string) => {
    const raw = s(fd, k, 20).replace(",", ".");
    const n = raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      errors[k] = "رقم غير صالح.";
      return 0;
    }
    return toCents(n);
  };
  const quantity = Number(s(fd, "quantity", 5) || "1");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) errors.quantity = "كمية غير صالحة.";
  const unit = num("unitPrice");
  const fee = num("deliveryFee");
  const o = {
    customerName: s(fd, "customerName", 80),
    phone: cleanPhone(s(fd, "phone", 30)),
    address: s(fd, "address", 300),
    area: s(fd, "area", 120),
    note: s(fd, "note", 500),
    productName: s(fd, "productName", 200),
    color: s(fd, "color", 40) || "—",
  };
  if (o.customerName.length < 2) errors.customerName = "اكتب الاسم.";
  if (!PHONE_RE.test(o.phone)) errors.phone = "رقم هاتف غير صالح.";
  if (o.address.length < 3) errors.address = "اكتب العنوان.";
  if (!o.productName) errors.productName = "اكتب اسم المنتج.";
  if (!unit && !errors.unitPrice) errors.unitPrice = "اكتب السعر.";
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة.", errors };
  const key = s(fd, "idempotencyKey", 64);
  const { order, duplicate } = await createOrder({
    ...o,
    idempotencyKey: /^[A-Za-z0-9-]{16,64}$/.test(key) ? key : randomBytes(16).toString("hex"),
    quantity,
    unitPriceCents: unit,
    deliveryFeeCents: fee,
    totalCents: unit * quantity + fee,
    currency: settings.currencyCode,
    createdBy: { name: me.name, role: me.role },
  });
  if (!duplicate) await audit(await actorOf(me), "order.create", order.ref, `${o.productName} · ${quantity} · ${(unit * quantity + fee) / 100}`);
  refresh();
  redirect(`/admin/orders/${order.id}`);
}

/** Optional reminder / message about the products, shown on the customer's tracking page + notification. */
export async function sendCustomerMessage(_prev: FormState, fd: FormData): Promise<FormState> {
  const kind = s(fd, "kind") === "remind" ? "remind" : "message";
  const me = await requirePerm(kind === "remind" ? "customers.remind" : "customers.contact");
  const o = await getOrder(idOf(fd));
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const text = s(fd, "text", 500);
  if (text.length < 2) return { message: "اكتب نص الرسالة.", errors: { text: "اكتب النص." } };
  await messageCustomer(o, kind, text, await actorOf(me));
  refresh(o.id);
  return { ok: true, message: "تم الإرسال. يظهر للزبون في صفحة تتبّع طلبه ويصله إشعار إن فعّله." };
}

/* ------------------------------ accounts ------------------------------- */

function readAccount(fd: FormData, allowed: Role[], isNew: boolean) {
  const errors: Record<string, string> = {};
  const name = s(fd, "name", 60);
  const username = s(fd, "username", 40).toLowerCase();
  const password = typeof fd.get("password") === "string" ? String(fd.get("password")) : "";
  const role = s(fd, "role", 20);
  const perms = fd.getAll("perms").filter(isEmployeePerm);
  if (name.length < 2) errors.name = "اكتب الاسم.";
  if (!USERNAME_RE.test(username)) errors.username = "3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً (. _ - مسموحة).";
  else if (username === MAIN_USERNAME) errors.username = "هذا الاسم محجوز للحساب الرئيسي.";
  if ((isNew || password) && (password.length < 8 || password.length > 200)) errors.password = "8 أحرف على الأقل.";
  if (!isRole(role) || !allowed.includes(role)) errors.role = "اختر دوراً مسموحاً.";
  // the new-account form is only name, password, role: a new employee starts with «عرض الطلبات»
  // (the switch that used to be on by default); the developer changes the rest on the account card
  const empPerms = isNew && perms.length === 0 ? [...EMPLOYEE_DEFAULT_PERMS] : perms;
  return { errors, name, username, password, role: role as Role, perms: role === "employee" ? empPerms : [] };
}

/** Who may manage accounts: the developer only (the person, 2026-12-09). */
async function accountManager(): Promise<Staff> {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  return me;
}

/** Would at least one active developer account remain (main login or staff), leaving out `exceptId`? */
async function developerRemains(opts: { exceptStaffId?: number; exceptMain?: boolean }): Promise<boolean> {
  if (!opts.exceptMain && (await getMainRole()) === "developer") return true;
  const all = await listStaff();
  return all.some((u) => u.role === "developer" && u.active && u.id !== opts.exceptStaffId);
}

/** Developer only: change the main login's role (e.g. make it the owner once another developer exists). */
export async function setMainAccountRole(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (me.role !== "developer") return { message: "تغيير الأدوار للمطوّر فقط." };
  const role = String(fd.get("role") ?? "");
  if (!isRole(role) || role === "driver" || role === "delivery") return { message: "اختر دوراً صحيحاً." };
  const before = await getMainRole();
  if (role === before) return { ok: true, message: "لم يتغير شيء." };
  if (role !== "developer" && !(await developerRemains({ exceptMain: true })))
    return { message: "أنشئ أولاً حساب مطوّر آخر نشطاً (مثل Dev)، حتى لا يبقى النظام بلا مطوّر." };
  await setMainRole(role);
  await audit(await actorOf(me), "account.update", "الحساب الرئيسي (admin)", `الدور: ${before} → ${role}`);
  revalidatePath("/admin", "layout");
  if (me.main) redirect("/admin");
  return { ok: true, message: "تم تغيير دور الحساب الرئيسي." };
}

/** Can this manager change this account? */
function mayManage(me: Staff, target: { id: number; role: Role; parentId: number }): boolean {
  if (!manageableRoles(me.role).includes(target.role)) return false;
  if (me.role === "delivery") return target.parentId === me.id;
  return true;
}

async function readParent(me: Staff, fd: FormData, role: Role): Promise<number | string> {
  if (role !== "driver") return 0;
  if (me.role === "delivery") return me.id;
  const id = Number(fd.get("parentId")) || 0;
  if (!id) return 0;
  const companies = await listDeliveryCompanies();
  return companies.some((c) => c.id === id) ? id : "اختر شركة توصيل صحيحة.";
}

const PW_TAKEN = "كلمة المرور هذه مستخدمة لحساب آخر. اختر كلمة مرور مختلفة.";

/** The login is password-only, so two accounts can never share a password (limited tries). */
async function checkPasswordFree(me: Staff, password: string, exceptId = -1): Promise<string | null> {
  if (await rateLimited(`pwcheck:${me.id}`, 30, 60 * 60_000).catch(() => false)) return "محاولات كثيرة. حاول بعد قليل.";
  return (await passwordTaken(password, exceptId)) ? PW_TAKEN : null;
}

export async function createAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  // only the developer creates accounts (the person, 2026-12-06)
  const me = await requirePerm("accounts.all");
  if (me.role !== "developer") redirect("/admin");
  // the new-account form has one name field; the internal username is made automatically
  let auto = "";
  for (let i = 0; i < 20 && !auto; i++) {
    const u = `user${randomBytes(3).toString("hex")}`;
    if (!(await findStaffForLogin(u))) auto = u;
  }
  fd.set("username", auto);
  const a = readAccount(fd, manageableRoles(me.role), true);
  if (!a.errors.username && (await findStaffForLogin(a.username))) a.errors.username = "اسم المستخدم مستخدم من قبل.";
  if (!a.errors.password) {
    const taken = await checkPasswordFree(me, a.password);
    if (taken) a.errors.password = taken;
  }
  const parent = await readParent(me, fd, a.role);
  if (typeof parent === "string") a.errors.parentId = parent;
  if (Object.keys(a.errors).length) return { message: "صحّح الحقول المحددة.", errors: a.errors };
  const parentId = parent as number;
  const id = await createStaff({ name: a.name, username: a.username, passwordHash: hashPassword(a.password), role: a.role, perms: a.perms, parentId });
  await audit(await actorOf(me), "account.create", `${a.username} (#${id})`, `${a.role}${a.perms.length ? ` · ${a.perms.join(", ")}` : ""}${parentId ? ` · شركة #${parentId}` : ""}`);
  revalidatePath("/admin/accounts");
  redirect(`/admin/accounts?created=${id}`);
}

export async function updateAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await accountManager();
  const target = await getStaff(idOf(fd));
  const allowed = manageableRoles(me.role);
  // the owner manages everyone but the developer; a delivery company only its own drivers
  if (!target || !mayManage(me, target)) return { message: "لا تملك صلاحية تعديل هذا الحساب." };
  const a = readAccount(fd, allowed, false);
  if (!a.errors.username && a.username !== target.username && (await findStaffForLogin(a.username))) a.errors.username = "اسم المستخدم مستخدم من قبل.";
  if (a.password && !a.errors.password) {
    const taken = await checkPasswordFree(me, a.password, target.id);
    if (taken) a.errors.password = taken;
  }
  const parent = await readParent(me, fd, a.role);
  if (typeof parent === "string") a.errors.parentId = parent;
  if (Object.keys(a.errors).length) return { message: "صحّح الحقول المحددة.", errors: a.errors };
  const active = fd.get("active") === "on";
  if (target.role === "developer" && (a.role !== "developer" || !active) && !(await developerRemains({ exceptStaffId: target.id })))
    return { message: "هذا آخر حساب مطوّر. اجعل حساباً آخر مطوّراً أولاً." };
  await updateStaff(target.id, {
    name: a.name,
    username: a.username,
    role: a.role,
    perms: a.perms,
    active,
    passwordHash: a.password ? hashPassword(a.password) : undefined,
    parentId: parent as number,
  });
  // a new password or a stopped account signs that person out everywhere
  if (a.password || !active || a.role !== target.role) await deleteUserSessions(String(target.id));
  const changes = [
    a.name !== target.name && `الاسم: ${a.name}`,
    a.username !== target.username && `اسم المستخدم: ${a.username}`,
    a.role !== target.role && `الدور: ${target.role} → ${a.role}`,
    JSON.stringify(a.perms) !== JSON.stringify(target.perms) && `الصلاحيات: ${a.perms.map((p) => EMPLOYEE_PERMS.find((x) => x.key === p)?.label ?? p).join("، ") || "لا شيء"}`,
    parent !== target.parentId && `الشركة: #${parent}`,
    active !== target.active && (active ? "تفعيل" : "إيقاف"),
    a.password && "تغيير كلمة المرور",
  ].filter(Boolean);
  await audit(await actorOf(me), "account.update", `${target.username} (#${target.id})`, changes.join(" · "));
  revalidatePath("/admin/accounts");
  return { ok: true, message: "تم حفظ الحساب." };
}

export async function removeAccount(fd: FormData) {
  const me = await accountManager();
  const target = await getStaff(idOf(fd));
  const lastDev = target?.role === "developer" && !(await developerRemains({ exceptStaffId: target.id }));
  if (target && mayManage(me, target) && target.id !== me.id && !lastDev) {
    await deleteStaff(target.id);
    await audit(await actorOf(me), "account.delete", `${target.username} (#${target.id})`, target.role);
  }
  revalidatePath("/admin/accounts");
  redirect("/admin/accounts");
}

/* -------------------------------- stock -------------------------------- */

/** Warehouse / owner / developer: set how many of each product are on hand. */
export async function saveStock(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("stock.manage");
  const { stockKeys, setStock } = await import("@/lib/stock");
  const keys = await stockKeys();
  const changes: string[] = [];
  const errors: Record<string, string> = {};
  for (const k of keys) {
    const raw = s(fd, `stock_${k.key}`, 10);
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 9_999_999) {
      errors[`stock_${k.key}`] = "رقم صحيح.";
      continue;
    }
    const before = Number(s(fd, `was_${k.key}`, 10));
    if (n !== before) {
      await setStock(k.key, n);
      changes.push(`${k.label}: ${before} → ${n}`);
    }
  }
  if (Object.keys(errors).length) return { message: "صحّح الأرقام المحددة.", errors };
  if (changes.length) await audit(await actorOf(me), "stock.set", "المخزون", changes.join(" · "));
  revalidatePath("/admin/warehouse");
  return { ok: true, message: changes.length ? "تم تحديث المخزون." : "لم يتغير شيء." };
}
