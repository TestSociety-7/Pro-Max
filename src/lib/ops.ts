import { SHOP_TZ } from "@/lib/shoptime";
import "server-only";
import { randomBytes } from "node:crypto";
import { db, getOrder, makeShortCode, type Order } from "./db";
import { normalizeDigits } from "./validation";
import type { OrderStatus } from "./content";
import { isRole, type Role } from "./roles";

// Staff accounts, order history (status timeline), driver assignments,
// the audit log, customer tracking and customer notification subscriptions.

type Row = Record<string, unknown>;
const nowIso = () => new Date().toISOString();

/* ------------------------------ staff ---------------------------------- */

export type StaffUser = {
  id: number;
  name: string;
  username: string;
  role: Role;
  perms: string[];
  active: boolean;
  createdAt: string;
  /** a driver's delivery company account (0 = works directly for the store) */
  parentId: number;
};
type StaffRow = StaffUser & { passwordHash: string };

function rowToStaff(r: Row): StaffRow {
  let perms: string[] = [];
  try {
    const p = JSON.parse(String(r.perms ?? "[]"));
    if (Array.isArray(p)) perms = p.filter((x) => typeof x === "string");
  } catch {}
  const role = String(r.role);
  return {
    id: Number(r.id),
    name: String(r.name),
    username: String(r.username),
    role: isRole(role) ? role : "employee",
    perms,
    active: Number(r.active) === 1,
    createdAt: String(r.created_at),
    parentId: Number(r.parent_id ?? 0) || 0,
    passwordHash: String(r.password_hash),
  };
}
const strip = ({ passwordHash: _p, ...u }: StaffRow): StaffUser => u;

export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
/** Reserved for the main (developer) login that uses ADMIN_PASSWORD_HASH. */
export const MAIN_USERNAME = "admin";

export async function listStaff(): Promise<StaffUser[]> {
  const rows = await (await db()).query("SELECT * FROM staff_users ORDER BY id ASC");
  return rows.map((r) => strip(rowToStaff(r)));
}

export async function getStaff(id: number): Promise<StaffUser | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  const rows = await (await db()).query("SELECT * FROM staff_users WHERE id = ?", [id]);
  return rows.length ? strip(rowToStaff(rows[0])) : null;
}

/** With the password hash, for signing in only. */
export async function findStaffForLogin(username: string): Promise<StaffRow | null> {
  const rows = await (await db()).query("SELECT * FROM staff_users WHERE username = ?", [username.toLowerCase()]);
  return rows.length ? rowToStaff(rows[0]) : null;
}

/** Every account with its password hash (password-only login and the "password already used" check). */
export async function listStaffForLogin(): Promise<StaffRow[]> {
  const rows = await (await db()).query("SELECT * FROM staff_users ORDER BY id", []);
  return rows.map(rowToStaff);
}

export async function createStaff(u: { name: string; username: string; passwordHash: string; role: Role; perms: string[]; parentId?: number }): Promise<number> {
  const now = nowIso();
  const rows = await (await db()).query(
    `INSERT INTO staff_users (name, username, password_hash, role, perms, active, created_at, updated_at, parent_id)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?) RETURNING id`,
    [u.name, u.username.toLowerCase(), u.passwordHash, u.role, JSON.stringify(u.perms), now, now, u.parentId ?? 0],
  );
  return Number(rows[0].id);
}

export async function updateStaff(id: number, u: { name: string; username: string; role: Role; perms: string[]; active: boolean; passwordHash?: string; parentId?: number }) {
  const c = await db();
  if (u.parentId !== undefined) await c.query("UPDATE staff_users SET parent_id = ? WHERE id = ?", [u.parentId, id]);
  await c.query("UPDATE staff_users SET name = ?, username = ?, role = ?, perms = ?, active = ?, updated_at = ? WHERE id = ?", [
    u.name,
    u.username.toLowerCase(),
    u.role,
    JSON.stringify(u.perms),
    u.active ? 1 : 0,
    nowIso(),
    id,
  ]);
  if (u.passwordHash) await c.query("UPDATE staff_users SET password_hash = ? WHERE id = ?", [u.passwordHash, id]);
}

export async function deleteStaff(id: number) {
  const c = await db();
  // a deleted delivery company's drivers stay, working directly for the store
  await c.query("UPDATE staff_users SET parent_id = 0 WHERE parent_id = ?", [id]);
  await c.query("DELETE FROM staff_users WHERE id = ?", [id]);
  await c.query("DELETE FROM admin_sessions WHERE user_id = ?", [String(id)]);
  await c.query("DELETE FROM push_subs WHERE user_id = ?", [String(id)]);
  await c.query("DELETE FROM staff_push WHERE user_id = ?", [String(id)]);
}

/* ------------------------------ audit ---------------------------------- */

export type Actor = { id: number; name: string; role: string; ip?: string };

export async function audit(actor: Actor, action: string, target = "", detail = "") {
  try {
    await (await db()).query(
      "INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, target, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [nowIso(), actor.id, actor.name.slice(0, 80), actor.role, action.slice(0, 60), target.slice(0, 120), detail.slice(0, 4000), (actor.ip ?? "").slice(0, 40)],
    );
  } catch (e) {
    console.error("audit log write failed", e);
  }
}

export type Activity = { kind: "open" | "press" | "change" | "search" | "call" | "whatsapp"; at: string; path: string; label: string; orderId: number };

/** Pages opened, buttons pressed, choices and searches, written in one go (actions ui.open / ui.press / …). */
export async function auditActivity(actor: Actor, events: Activity[]) {
  const c = await db();
  const idOf = (e: Activity) => e.orderId || Number(/^\/admin\/(?:orders|driver)\/(\d+)$/.exec(e.path)?.[1] ?? 0);
  const ids = [...new Set(events.map(idOf).filter((n) => n > 0 && n < 2 ** 31))];
  const orders = ids.length ? await c.query(`SELECT id, ref, customer_name, phone FROM orders WHERE id IN (${ids.map(() => "?").join(",")})`, ids) : [];
  const byId = new Map(orders.map((o) => [Number(o.id), { ref: String(o.ref), name: String(o.customer_name), phone: String(o.phone) }]));
  const args: (string | number)[] = [];
  for (const e of events) {
    const o = byId.get(idOf(e));
    // the target is the order when there is one, otherwise the page; the detail is what was pressed or who the order is for
    const contact = e.kind === "call" || e.kind === "whatsapp";
    const detail = (contact && o ? [o.name, o.phone, e.label.startsWith("إرسال التفاصيل") ? "رسالة تفاصيل الطلب" : ""] : [e.label, o?.name]).filter(Boolean).join(" · ");
    args.push(e.at, actor.id, actor.name.slice(0, 80), actor.role, contact ? `customer.${e.kind}` : `ui.${e.kind}`, (o?.ref ?? e.path).slice(0, 120), detail.slice(0, 300), (actor.ip ?? "").slice(0, 40));
  }
  await c.query(
    `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, target, detail, ip) VALUES ${events.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")}`,
    args,
  );
}

export type AuditEntry = { id: number; at: string; actorName: string; actorRole: string; action: string; target: string; detail: string };

/** who: an account id (0 = the main login). kind: "do" = changes and contacts, "ui" = pages, presses and searches. */
export async function listAudit(opts: { q?: string; limit?: number; who?: number; kind?: "do" | "ui"; actions?: string[] }): Promise<AuditEntry[]> {
  const args: (string | number)[] = [];
  const parts: string[] = ["actor_role <> 'developer'"]; // the developer's own actions never show (person 2026-12-22); they stay saved
  const q = opts.q?.trim().replace(/[%_]/g, "");
  if (q) {
    const named = opts.actions ?? []; // actions whose Arabic name matches the search
    parts.push(`(actor_name LIKE ? OR target LIKE ? OR detail LIKE ?${named.length ? ` OR action IN (${named.map(() => "?").join(",")})` : ""})`);
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, ...named);
  }
  if (opts.who !== undefined) {
    parts.push("actor_id = ? AND action <> 'login.failed'"); // failed logins belong to no account
    args.push(opts.who);
  }
  if (opts.kind) parts.push(opts.kind === "ui" ? "action LIKE 'ui.%'" : "action NOT LIKE 'ui.%'");
  const where = `WHERE ${parts.join(" AND ")}`;
  args.push(Math.min(Math.max(opts.limit ?? 200, 1), 5001));
  const rows = await (await db()).query(`SELECT * FROM audit_log ${where} ORDER BY at DESC, id DESC LIMIT ?`, args);
  return rows.map((r) => ({
    id: Number(r.id),
    at: String(r.at),
    actorName: String(r.actor_name),
    actorRole: String(r.actor_role),
    action: String(r.action),
    target: String(r.target),
    detail: String(r.detail),
  }));
}

/* --------------------------- order history ------------------------------ */

export type OrderEvent = {
  id: number;
  at: string;
  kind: string; // created | status | assign | accept | note | edit | message | remind
  status: string;
  actorName: string;
  actorRole: string;
  /** shown to the customer on the tracking page ("" = staff only) */
  publicText: string;
  detail: string;
};

function rowToEvent(r: Row): OrderEvent {
  return {
    id: Number(r.id),
    at: String(r.at),
    kind: String(r.kind),
    status: String(r.status ?? ""),
    actorName: String(r.actor_name ?? ""),
    actorRole: String(r.actor_role ?? ""),
    publicText: String(r.public_text ?? ""),
    detail: String(r.detail ?? ""),
  };
}

export async function addOrderEvent(orderId: number, e: { kind: string; status?: string; actor?: Actor; publicText?: string; detail?: string }) {
  await (await db()).query(
    "INSERT INTO order_events (order_id, at, kind, status, actor_id, actor_name, actor_role, public_text, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      orderId,
      nowIso(),
      e.kind,
      e.status ?? "",
      e.actor?.id ?? 0,
      e.actor?.name ?? "",
      e.actor?.role ?? "",
      (e.publicText ?? "").slice(0, 600),
      (e.detail ?? "").slice(0, 2000),
    ],
  );
}

export async function listOrderEvents(orderId: number, publicOnly = false): Promise<OrderEvent[]> {
  const rows = await (await db()).query(
    `SELECT * FROM order_events WHERE order_id = ? ${publicOnly ? "AND public_text <> ''" : ""} ORDER BY id ASC`,
    [orderId],
  );
  return rows.map(rowToEvent);
}

/* ----------------------------- order changes ---------------------------- */

/** Change the status; returns false when nothing changed. Final states stay final unless forced by a manager. */
export async function setStatus(orderId: number, status: OrderStatus, fields: { failReason?: string } = {}) {
  const c = await db();
  const now = nowIso();
  if (status === "failed") {
    await c.query("UPDATE orders SET status = ?, status_updated_at = ?, fail_reason = ? WHERE id = ?", [status, now, fields.failReason ?? "", orderId]);
  } else {
    await c.query("UPDATE orders SET status = ?, status_updated_at = ? WHERE id = ?", [status, now, orderId]);
  }
}

export async function setAdminNote(orderId: number, note: string) {
  await (await db()).query("UPDATE orders SET admin_note = ? WHERE id = ?", [note, orderId]);
}

export async function setDeliveryNote(orderId: number, note: string) {
  await (await db()).query("UPDATE orders SET delivery_note = ? WHERE id = ?", [note, orderId]);
}

export async function assignDriver(orderId: number, driverId: number) {
  await (await db()).query("UPDATE orders SET driver_id = ?, driver_accepted_at = '' WHERE id = ?", [driverId, orderId]);
}

export async function assignCompany(orderId: number, companyId: number) {
  await (await db()).query("UPDATE orders SET company_id = ? WHERE id = ?", [companyId, orderId]);
}

export async function setReady(orderId: number, ready: boolean) {
  await (await db()).query("UPDATE orders SET ready_at = ? WHERE id = ?", [ready ? nowIso() : "", orderId]);
}

export async function listDeliveryCompanies(): Promise<StaffUser[]> {
  return (await listStaff()).filter((u) => u.role === "delivery");
}

export async function acceptAssignment(orderId: number, driverId: number): Promise<boolean> {
  const rows = await (await db()).query(
    "UPDATE orders SET driver_accepted_at = ? WHERE id = ? AND driver_id = ? AND driver_accepted_at = '' RETURNING id",
    [nowIso(), orderId, driverId],
  );
  return rows.length > 0;
}

/** Customer details any permitted staff member may correct. */
export async function updateCustomerInfo(orderId: number, f: { customerName: string; phone: string; address: string; area: string; note: string }) {
  // the saved WhatsApp text no longer matches, so it is rebuilt from the order next time
  await (await db()).query("UPDATE orders SET customer_name = ?, phone = ?, address = ?, area = ?, note = ?, wa_text = '' WHERE id = ?", [
    f.customerName,
    f.phone,
    f.address,
    f.area,
    f.note,
    orderId,
  ]);
}

/** Developer: product, quantity and prices too. */
export async function updateOrderItems(orderId: number, f: { productName: string; color: string; quantity: number; unitPriceCents: number; deliveryFeeCents: number; totalCents: number }) {
  await (await db()).query(
    "UPDATE orders SET product_name = ?, color = ?, quantity = ?, unit_price_cents = ?, delivery_fee_cents = ?, total_cents = ?, wa_text = '' WHERE id = ?",
    [f.productName, f.color, f.quantity, f.unitPriceCents, f.deliveryFeeCents, f.totalCents, orderId],
  );
}

export async function deleteOrderEvents(orderIds: number[]) {
  const clean = orderIds.filter((n) => Number.isInteger(n) && n > 0);
  if (!clean.length) return;
  await (await db()).query(`DELETE FROM order_events WHERE order_id IN (${clean.map(() => "?").join(",")})`, clean);
}

/* ------------------------------ drivers -------------------------------- */

export type DriverStats = { driverId: number; open: number; delivered: number; failed: number };

export async function driverStats(): Promise<DriverStats[]> {
  const rows = await (await db()).query(
    "SELECT driver_id, status, COUNT(*) AS n FROM orders WHERE driver_id > 0 GROUP BY driver_id, status",
  );
  const map = new Map<number, DriverStats>();
  for (const r of rows) {
    const id = Number(r.driver_id);
    const s = map.get(id) ?? { driverId: id, open: 0, delivered: 0, failed: 0 };
    const n = Number(r.n);
    if (r.status === "delivered") s.delivered += n;
    else if (r.status === "failed") s.failed += n;
    else if (r.status !== "cancelled") s.open += n;
    map.set(id, s);
  }
  return [...map.values()];
}

/** For the live refresh of the driver / delivery company / warehouse screens: a fingerprint of their orders. */
export async function pulseFingerprint(by: { driverId?: number; companyId?: number; warehouse?: boolean }): Promise<string> {
  const c = await db();
  const rows = by.driverId
    ? await c.query("SELECT id, status, driver_id, ready_at FROM orders WHERE driver_id = ? ORDER BY id", [by.driverId])
    : by.companyId
      ? await c.query("SELECT id, status, driver_id, ready_at FROM orders WHERE company_id = ? ORDER BY id", [by.companyId])
      : await c.query("SELECT id, status, driver_id, ready_at FROM orders WHERE status IN ('confirmed', 'preparing') ORDER BY id");
  return rows.map((r) => `${r.id}:${r.status}:${r.driver_id}:${r.ready_at ? 1 : 0}`).join(",");
}

/* ------------------------------ tracking ------------------------------- */

export const TRACK_TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

export async function orderByToken(token: string): Promise<Order | null> {
  if (!TRACK_TOKEN_RE.test(token)) return null;
  const rows = await (await db()).query("SELECT id FROM orders WHERE track_token = ?", [token]);
  return rows.length ? getOrder(Number(rows[0].id)) : null;
}

const digits = (p: string) => normalizeDigits(p).replace(/\D/g, "").replace(/^(00)?(972|970)/, "0").replace(/^0+/, "");

/** First name on the newest order with this phone (to greet the customer on this phone). */
export async function nameForPhone(phone: string): Promise<string> {
  const want = digits(phone);
  if (want.length < 8) return "";
  const rows = await (await db()).query("SELECT phone, customer_name FROM orders ORDER BY id DESC LIMIT 5000", []);
  const r = rows.find((x) => digits(String(x.phone)) === want);
  return r ? String(r.customer_name ?? "").trim().split(/\s+/)[0].slice(0, 40) : "";
}

/** Phone only (the person's choice, 2026-12-06) → every order placed with that phone, newest first. */
export async function tokensForPhone(phone: string): Promise<{ t: string; ref: string }[]> {
  const want = digits(phone);
  if (want.length < 8) return [];
  const c = await db();
  const rows = await c.query("SELECT id, ref, phone, track_token FROM orders ORDER BY id DESC LIMIT 5000", []);
  const out: { t: string; ref: string }[] = [];
  for (const r of rows) {
    if (digits(String(r.phone)) !== want) continue;
    let token = String(r.track_token ?? "");
    if (!TRACK_TOKEN_RE.test(token)) {
      token = randomBytes(24).toString("base64url");
      await c.query("UPDATE orders SET track_token = ? WHERE id = ? AND track_token = ''", [token, Number(r.id)]);
      token = String((await c.query("SELECT track_token FROM orders WHERE id = ?", [Number(r.id)]))[0].track_token);
    }
    out.push({ t: token, ref: String(r.ref) });
    if (out.length >= 20) break;
  }
  return out;
}

/** A tiny fingerprint so the tracking page only reloads when something changed. */
export async function trackVersion(orderId: number): Promise<string> {
  const c = await db();
  const o = await c.query("SELECT status, status_updated_at FROM orders WHERE id = ?", [orderId]);
  const e = await c.query("SELECT MAX(id) AS m FROM order_events WHERE order_id = ? AND public_text <> ''", [orderId]);
  if (!o.length) return "gone";
  return `${o[0].status}|${o[0].status_updated_at}|${Number(e[0]?.m ?? 0)}`;
}

/* ------------------------ customer notifications ----------------------- */

export async function saveCustomerSub(orderId: number, endpoint: string, data: string): Promise<boolean> {
  const c = await db();
  const n = await c.query("SELECT COUNT(*) AS n FROM order_push WHERE order_id = ?", [orderId]);
  const exists = await c.query("SELECT 1 FROM order_push WHERE endpoint = ? AND order_id = ?", [endpoint, orderId]);
  if (!exists.length && Number(n[0]?.n ?? 0) >= 5) return false; // a few devices per order at most
  await c.query(
    `INSERT INTO customer_push_subs (endpoint, order_id, data, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET order_id = excluded.order_id, data = excluded.data`,
    [endpoint, orderId, data, nowIso()],
  );
  await c.query(
    `INSERT INTO order_push (endpoint, order_id, data, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (endpoint, order_id) DO UPDATE SET data = excluded.data`,
    [endpoint, orderId, data, nowIso()],
  );
  return true;
}

/** The phone turned its notifications off: it stops following every order, not just this one. */
export async function deleteCustomerSub(endpoint: string) {
  await removeCustomerSubByEndpoint(endpoint);
}

export async function listCustomerSubs(orderId: number): Promise<{ endpoint: string; data: string }[]> {
  const c = await db();
  const [a, b] = await Promise.all([
    c.query("SELECT endpoint, data FROM order_push WHERE order_id = ?", [orderId]),
    c.query("SELECT endpoint, data FROM customer_push_subs WHERE order_id = ?", [orderId]),
  ]);
  const byPhone = new Map([...b, ...a].map((r) => [String(r.endpoint), String(r.data)]));
  return [...byPhone].map(([endpoint, data]) => ({ endpoint, data }));
}

/**
 * Every customer device that allowed notifications (one row per device), for the developer's broadcast:
 * phones that turned them on for an order, and phones that said «نعم» on entering the store.
 */
export async function listAllCustomerSubs(): Promise<{ endpoint: string; data: string }[]> {
  const c = await db();
  const [a, b] = await Promise.all([c.query("SELECT endpoint, data FROM customer_push_subs"), c.query("SELECT endpoint, data FROM visitor_push")]);
  const seen = new Set<string>();
  return [...a, ...b]
    .map((r) => ({ endpoint: String(r.endpoint), data: String(r.data) }))
    .filter((r) => !seen.has(r.endpoint) && seen.add(r.endpoint));
}

export async function listCustomerSubSources(): Promise<{ fromOrders: number; fromAsk: number; total: number }> {
  const c = await db();
  const [a, b] = await Promise.all([c.query("SELECT endpoint FROM customer_push_subs"), c.query("SELECT endpoint FROM visitor_push")]);
  const orders = new Set(a.map((r) => String(r.endpoint)));
  const ask = b.map((r) => String(r.endpoint)).filter((e) => !orders.has(e)).length;
  return { fromOrders: orders.size, fromAsk: ask, total: orders.size + ask };
}

/** A phone said «نعم» on entering the store: keep its subscription for broadcasts. */
export async function saveVisitorSub(endpoint: string, data: string) {
  await (await db()).query("INSERT INTO visitor_push (endpoint, data, created_at) VALUES (?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET data = excluded.data", [endpoint, data, nowIso()]);
}

export type NotifAnswer = "yes" | "no" | "denied" | "ios" | "unsupported";
/** Remember one phone's latest answer to «تفعيل الإشعارات؟». */
export async function saveNotifAnswer(device: string, answer: NotifAnswer, platform: string) {
  const now = nowIso();
  await (await db()).query(
    `INSERT INTO notif_answers (device, answer, platform, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (device) DO UPDATE SET answer = excluded.answer, platform = excluded.platform, updated_at = excluded.updated_at`,
    [device, answer, platform, now, now],
  );
}

export type NotifAnswerStats = { asked: number; yes: number; no: number; denied: number; ios: number; unsupported: number; today: { yes: number; no: number } };
export async function notifAnswerStats(): Promise<NotifAnswerStats> {
  const c = await db();
  const rows = await c.query("SELECT answer, COUNT(*) AS n FROM notif_answers GROUP BY answer");
  const by = (k: string) => Number(rows.find((r) => r.answer === k)?.n ?? 0);
  // today in Israel time
  const day = new Date().toLocaleDateString("en-CA", { timeZone: SHOP_TZ });
  const since = new Date(new Date(`${day}T00:00:00Z`).getTime() - 3 * 3600_000).toISOString();
  const t = await c.query("SELECT answer, COUNT(*) AS n FROM notif_answers WHERE updated_at >= ? GROUP BY answer", [since]);
  const tb = (k: string) => Number(t.find((r) => r.answer === k)?.n ?? 0);
  const yes = by("yes"), no = by("no"), denied = by("denied"), ios = by("ios"), unsupported = by("unsupported");
  return { asked: yes + no + denied + ios + unsupported, yes, no, denied, ios, unsupported, today: { yes: tb("yes"), no: tb("no") + tb("denied") } };
}

export type PushStat = {
  tag: string; title: string; body: string; url: string; ttlHours: number; sentAt: string; devices: number; accepted: number; shown: number; opened: number;
  /** -1 = sent before these were recorded */
  custDevices: number; adminDevices: number; failed: number; removed: number; note: string;
};
export type PushSendInfo = { custDevices: number; adminDevices: number; failed: number; removed: number; note: string };

/** A broadcast was sent: remember how many phones it went to and how many the push services accepted. */
export async function savePushStat(tag: string, m: { title: string; body: string; url: string; ttlHours: number }, devices: number, accepted: number, info: PushSendInfo) {
  await (await db()).query(
    "INSERT INTO push_stats (tag, title, body, url, ttl_hours, sent_at, devices, accepted, cust_devices, admin_devices, failed, removed, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (tag) DO NOTHING",
    [tag, m.title, m.body, m.url, m.ttlHours, new Date().toISOString(), devices, accepted, info.custDevices, info.adminDevices, info.failed, info.removed, info.note],
  );
}

/** A phone showed or opened a broadcast. Never counts above the number of phones it was accepted for. */
export async function bumpPushStat(tag: string, kind: "shown" | "opened") {
  const col = kind === "shown" ? "shown" : "opened";
  await (await db()).query(`UPDATE push_stats SET ${col} = ${col} + 1 WHERE tag = ? AND ${col} < accepted`, [tag]);
}

export async function listPushStats(limit = 30): Promise<PushStat[]> {
  const rows = await (await db()).query("SELECT * FROM push_stats ORDER BY sent_at DESC LIMIT ?", [limit]);
  return rows.map((r) => ({
    tag: String(r.tag), title: String(r.title), body: String(r.body ?? ""), url: String(r.url ?? "/"), ttlHours: Number(r.ttl_hours ?? 24),
    sentAt: String(r.sent_at), devices: Number(r.devices), accepted: Number(r.accepted), shown: Number(r.shown), opened: Number(r.opened),
    custDevices: Number(r.cust_devices ?? -1), adminDevices: Number(r.admin_devices ?? -1), failed: Number(r.failed ?? 0), removed: Number(r.removed ?? 0), note: String(r.note ?? ""),
  }));
}

/** Remove broadcasts from the history (the phones that already got them keep them). */
export async function deletePushStats(tags: string[] | "all") {
  if (tags === "all") await (await db()).query("DELETE FROM push_stats WHERE 1 = 1");
  else for (const t of tags) await (await db()).query("DELETE FROM push_stats WHERE tag = ?", [t]);
}

/** How the message behaves on a customer's screen (person 2026-12-18). */
type SiteMessageLook = { showSecs: number; maxViews: number; delaySecs: number; place: "top" | "bottom"; theme: SiteTheme };
export type SiteTheme = "plain" | "xmas" | "newyear";
export type SiteMessage = { id: string; title: string; body: string; url: string } & SiteMessageLook;
export type SiteMessageStat = SiteMessage & { createdAt: string; untilAt: string; online: number; shown: number; opened: number };

const lookOf = (r: Record<string, unknown>): SiteMessageLook => ({
  showSecs: Number(r.show_secs ?? 12),
  maxViews: Number(r.max_views ?? 1),
  delaySecs: Number(r.delay_secs ?? 0),
  place: r.place === "bottom" ? "bottom" : "top",
  theme: r.theme === "xmas" || r.theme === "newyear" ? r.theme : "plain",
});

/** A message for people browsing the store: shown to anyone on the site until `minutes` pass. */
export async function createSiteMessage(m: Omit<SiteMessage, "id">, minutes: number, online: number): Promise<string> {
  const now = Date.now();
  const id = `site-${now}`;
  // only one message is on at a time: a new one replaces the one showing now
  await (await db()).query("UPDATE site_messages SET until_at = ? WHERE until_at > ?", [new Date(now).toISOString(), new Date(now).toISOString()]);
  await (await db()).query(
    "INSERT INTO site_messages (id, title, body, url, created_at, until_at, online, show_secs, max_views, delay_secs, place, theme) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, m.title, m.body, m.url, new Date(now).toISOString(), new Date(now + minutes * 60_000).toISOString(), online, m.showSecs, m.maxViews, m.delaySecs, m.place, m.theme],
  );
  activeCache = null;
  return id;
}

// every visitor heartbeat asks for the current message; keep the answer for a few seconds
let activeCache: { at: number; m: SiteMessage | null } | null = null;
export async function activeSiteMessage(): Promise<SiteMessage | null> {
  if (activeCache && Date.now() - activeCache.at < 8000) return activeCache.m;
  const rows = await (await db()).query("SELECT * FROM site_messages WHERE until_at > ? ORDER BY created_at DESC LIMIT 1", [new Date().toISOString()]);
  const r = rows[0];
  const m = r ? { id: String(r.id), title: String(r.title), body: String(r.body), url: String(r.url), ...lookOf(r) } : null;
  activeCache = { at: Date.now(), m };
  return m;
}

/** Make the message showing now last longer (or shorter), counted from now. */
export async function extendSiteMessage(id: string, minutes: number) {
  await (await db()).query("UPDATE site_messages SET until_at = ? WHERE id = ?", [new Date(Date.now() + minutes * 60_000).toISOString(), id]);
  activeCache = null;
}

/** Remove site messages from the history; one that is showing stops at once. */
export async function deleteSiteMessages(ids: string[] | "all") {
  if (ids === "all") await (await db()).query("DELETE FROM site_messages WHERE 1 = 1");
  else for (const id of ids) await (await db()).query("DELETE FROM site_messages WHERE id = ?", [id]);
  activeCache = null;
}

/** Stop a site message early. */
export async function endSiteMessage(id: string) {
  await (await db()).query("UPDATE site_messages SET until_at = ? WHERE id = ?", [new Date().toISOString(), id]);
  activeCache = null;
}

export async function bumpSiteMessage(id: string, kind: "shown" | "opened") {
  const col = kind === "shown" ? "shown" : "opened";
  await (await db()).query(`UPDATE site_messages SET ${col} = ${col} + 1 WHERE id = ?`, [id]);
}

export async function listSiteMessages(limit = 30): Promise<SiteMessageStat[]> {
  const rows = await (await db()).query("SELECT * FROM site_messages ORDER BY created_at DESC LIMIT ?", [limit]);
  return rows.map((r) => ({
    id: String(r.id), title: String(r.title), body: String(r.body), url: String(r.url), ...lookOf(r),
    createdAt: String(r.created_at), untilAt: String(r.until_at), online: Number(r.online), shown: Number(r.shown), opened: Number(r.opened),
  }));
}

/** A phone opened the store as an installed app (from the home-screen icon). Counted once per phone. */
/** The cart and favourites kept for one customer's phone. */
export async function getSaved(id: string): Promise<string> {
  const [r] = await (await db()).query(`SELECT data FROM saved_carts WHERE id = ?`, [id]);
  return r ? String(r.data) : "";
}
export async function putSaved(id: string, cart: unknown[], favs: unknown[], endpoint: string) {
  const c = await db();
  const data = JSON.stringify({ cart, favs });
  const old = (await c.query("SELECT data, cart_at FROM saved_carts WHERE id = ?", [id]))[0];
  let before = "";
  try {
    before = JSON.stringify(JSON.parse(String(old?.data ?? "{}")).cart ?? []);
  } catch {}
  // a new favourite does not make an old cart fresh again
  const cartAt = old && old.cart_at && before === JSON.stringify(cart) ? String(old.cart_at) : nowIso();
  await c.query(
    `INSERT INTO saved_carts (id, data, updated_at, endpoint, cart_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, endpoint = CASE WHEN excluded.endpoint = '' THEN saved_carts.endpoint ELSE excluded.endpoint END, cart_at = excluded.cart_at`,
    [id, data, nowIso(), endpoint, cartAt],
  );
}

/** This phone just placed an order, so its cart needs no reminder. */
export async function settleSaved(id: string) {
  await (await db()).query("UPDATE saved_carts SET settled_at = ? WHERE id = ?", [nowIso(), id]);
}

export type WaitingCart = { id: string; data: string; endpoint: string };
/**
 * Carts left between `from` and `to` on phones with notifications, not reminded (and no order from
 * that phone) since the cart changed or since `quiet`.
 */
export async function waitingCarts(from: string, to: string, quiet: string): Promise<WaitingCart[]> {
  const rows = await (await db()).query(
    `SELECT id, data, endpoint FROM saved_carts
      WHERE endpoint <> '' AND data NOT LIKE '{"cart":[]%' AND cart_at >= ? AND cart_at <= ? AND settled_at < cart_at AND settled_at < ? ORDER BY cart_at LIMIT 300`,
    [from, to, quiet],
  );
  return rows.map((r) => ({ id: String(r.id), data: String(r.data), endpoint: String(r.endpoint) }));
}

/** Take one waiting cart, so two runs at the same moment never remind the same phone twice. */
export async function claimCart(id: string, quiet: string): Promise<boolean> {
  const rows = await (await db()).query("UPDATE saved_carts SET settled_at = ? WHERE id = ? AND settled_at < cart_at AND settled_at < ? RETURNING id", [nowIso(), id, quiet]);
  return rows.length > 0;
}

/** True once per day for each job name. */
export async function claimDay(job: string, day: string): Promise<boolean> {
  const rows = await (await db()).query(
    `INSERT INTO content (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE content.data <> excluded.data RETURNING id`,
    [`job_${job}`, JSON.stringify(day), nowIso()],
  );
  return rows.length > 0;
}

/** Orders per status, all or since a moment. Counts only, no money. */
export async function orderCounts(since = ""): Promise<Record<string, number>> {
  const rows = await (await db()).query("SELECT status, COUNT(*) AS n FROM orders WHERE created_at >= ? GROUP BY status", [since]);
  return Object.fromEntries(rows.map((r) => [String(r.status), Number(r.n)]));
}

export async function recordAppInstall(device: string, platform: "ios" | "android" | "other") {
  await (await db()).query("INSERT INTO app_installs (device, platform, created_at) VALUES (?, ?, ?) ON CONFLICT (device) DO NOTHING", [device, platform, new Date().toISOString()]);
}

export async function countAppInstalls(): Promise<{ total: number; ios: number; android: number }> {
  const rows = await (await db()).query("SELECT platform, COUNT(*) AS n FROM app_installs GROUP BY platform");
  const by = (k: string) => Number(rows.find((r) => r.platform === k)?.n ?? 0);
  const total = rows.reduce((t, r) => t + Number(r.n ?? 0), 0);
  return { total, ios: by("ios"), android: by("android") };
}

export async function removeCustomerSubByEndpoint(endpoint: string) {
  await (await db()).query("DELETE FROM customer_push_subs WHERE endpoint = ?", [endpoint]);
  await (await db()).query("DELETE FROM order_push WHERE endpoint = ?", [endpoint]);
  await (await db()).query("DELETE FROM visitor_push WHERE endpoint = ?", [endpoint]);
}

/* ------------------------------ throttling ----------------------------- */

/** Shared, database-backed rate limit (works across serverless instances). */
export async function rateLimited(key: string, max: number, windowMs: number): Promise<boolean> {
  const c = await db();
  const now = Date.now();
  const since = now - windowMs;
  if (Math.random() < 0.05) await c.query("DELETE FROM rate_hits WHERE hit_at < ?", [now - 24 * 3600_000]);
  const rows = await c.query("SELECT COUNT(*) AS n FROM rate_hits WHERE hit_key = ? AND hit_at >= ?", [key, since]);
  if (Number(rows[0]?.n ?? 0) >= max) return true;
  await c.query("INSERT INTO rate_hits (hit_key, hit_at) VALUES (?, ?)", [key, now]);
  return false;
}

/* ------------------------------ customers ------------------------------ */

export type CustomerSummary = { phone: string; name: string; orders: number; deliveredCents: number; openOrders: number; lastAt: string; area: string; currency: string;
  /** one per customer, however the phone was typed */
  key: string;
  /** when their chat was last opened from «رسالة للزبائن» ("" = never) */
  messagedAt: string };

export async function listCustomers(): Promise<CustomerSummary[]> {
  const c = await db();
  const [rows, sent] = await Promise.all([
    c.query("SELECT customer_name, phone, area, status, total_cents, currency, created_at FROM orders ORDER BY created_at ASC"),
    c.query("SELECT phone_key, at FROM customer_wa"),
  ]);
  const messaged = new Map(sent.map((r) => [String(r.phone_key), String(r.at)]));
  const map = new Map<string, CustomerSummary>();
  for (const r of rows) {
    const key = digits(String(r.phone)) || String(r.phone);
    const o = map.get(key) ?? { phone: String(r.phone), name: "", orders: 0, deliveredCents: 0, openOrders: 0, lastAt: "", area: "", currency: String(r.currency), key, messagedAt: messaged.get(key) ?? "" };
    o.name = String(r.customer_name);
    o.phone = String(r.phone);
    o.area = String(r.area ?? "");
    o.lastAt = String(r.created_at);
    o.orders++;
    if (r.status === "delivered") o.deliveredCents += Number(r.total_cents);
    else if (r.status !== "cancelled" && r.status !== "failed") o.openOrders++;
    map.set(key, o);
  }
  return [...map.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** The customer's chat was opened with the message ready. Whether Send was pressed only WhatsApp knows. */
export async function markCustomerMessaged(key: string): Promise<{ name: string; phone: string } | null> {
  const customer = (await listCustomers()).find((x) => x.key === key);
  if (!customer) return null;
  await (await db()).query("INSERT INTO customer_wa (phone_key, at) VALUES (?, ?) ON CONFLICT (phone_key) DO UPDATE SET at = excluded.at", [key, nowIso()]);
  return { name: customer.name, phone: customer.phone };
}

/* ------------------------------- reports ------------------------------- */

export async function ordersSince(iso: string): Promise<{ createdAt: string; status: string; totalCents: number; productName: string }[]> {
  const rows = await (await db()).query("SELECT created_at, status, total_cents, product_name FROM orders WHERE created_at >= ?", [iso]);
  return rows.map((r) => ({ createdAt: String(r.created_at), status: String(r.status), totalCents: Number(r.total_cents), productName: String(r.product_name) }));
}

/* ------------------------------ driver cash ---------------------------- */

export type DriverCash = { driverId: number; orders: number; cents: number };

/** Cash each driver collected (orders marked delivered) since the given time. */
export async function cashByDriver(sinceIso: string, untilIso?: string): Promise<DriverCash[]> {
  const args: (string | number)[] = [sinceIso];
  let until = "";
  if (untilIso) {
    until = "AND status_updated_at < ?";
    args.push(untilIso);
  }
  const rows = await (await db()).query(
    `SELECT driver_id, COUNT(*) AS n, COALESCE(SUM(total_cents), 0) AS cents FROM orders
     WHERE status = 'delivered' AND driver_id > 0 AND status_updated_at >= ? ${until} GROUP BY driver_id`,
    args,
  );
  return rows.map((r) => ({ driverId: Number(r.driver_id), orders: Number(r.n), cents: Number(r.cents) }));
}

/** Orders marked delivered (cash collected) since a time, all drivers or none. */
export async function deliveredSince(sinceIso: string): Promise<{ orders: number; cents: number }> {
  const rows = await (await db()).query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(total_cents), 0) AS cents FROM orders WHERE status = 'delivered' AND status_updated_at >= ?",
    [sinceIso],
  );
  return { orders: Number(rows[0]?.n ?? 0), cents: Number(rows[0]?.cents ?? 0) };
}

/* --------------------------- short tracking link ------------------------ */

const SHORT_CODE_RE = /^[A-HJ-NP-Z2-9]{9}$/;

/** The order's short link code; old orders get one (and a tracking token) when first needed. */
export async function ensureShortLink(o: Order): Promise<string> {
  if (SHORT_CODE_RE.test(o.shortCode) && TRACK_TOKEN_RE.test(o.trackToken)) return o.shortCode;
  const c = await db();
  if (!TRACK_TOKEN_RE.test(o.trackToken))
    await c.query("UPDATE orders SET track_token = ? WHERE id = ? AND track_token = ''", [randomBytes(24).toString("base64url"), o.id]);
  if (!SHORT_CODE_RE.test(o.shortCode)) await c.query("UPDATE orders SET short_code = ? WHERE id = ? AND short_code = ''", [makeShortCode(), o.id]);
  const rows = await c.query("SELECT short_code FROM orders WHERE id = ?", [o.id]);
  return String(rows[0]?.short_code ?? "");
}

export async function tokenForShortCode(code: string): Promise<string | null> {
  const clean = code.toUpperCase();
  if (!SHORT_CODE_RE.test(clean)) return null;
  const rows = await (await db()).query("SELECT track_token FROM orders WHERE short_code = ?", [clean]);
  const t = rows.length ? String(rows[0].track_token) : "";
  return TRACK_TOKEN_RE.test(t) ? t : null;
}
