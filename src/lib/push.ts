import "server-only";
import * as webpush from "web-push";
import { deletePushSub, getVapidKeys, listPushSubs } from "./db";
import { listAllCustomerSubs, listCustomerSubs, listCustomerSubSources, listStaff, removeCustomerSubByEndpoint } from "./ops";
import { permsFor } from "./roles";
import { SITE_URL } from "./site";
import { dictOf } from "./i18n/server";
import { isLang, translate } from "./i18n/core";

let configured: string | null = null;

export async function vapidPublicKey(): Promise<string> {
  const keys = await getVapidKeys(() => webpush.generateVAPIDKeys());
  if (configured !== keys.publicKey) {
    // Apple's push service rejects a made-up contact; use the store's real https address.
    webpush.setVapidDetails(SITE_URL.startsWith("https://") ? SITE_URL : "https://pro-max.store", keys.publicKey, keys.privateKey);
    configured = keys.publicKey;
  }
  return keys.publicKey;
}

export type PushResult = { devices: number; sent: number; removed: number; failed: number; error?: string };
export type Payload = { title: string; body: string; url: string; tag?: string; /** picture shown under the text (Android) */ image?: string };
/** How long Apple/Google keep trying to deliver to a phone that is off or offline (seconds). */
type Opts = { ttl?: number };

async function sendAll(subs: { endpoint: string; data: string }[], payload: Payload, onGone: (endpoint: string) => Promise<void>, opts: Opts = {}): Promise<PushResult> {
  // a phone on for two accounts gets one alert, not two
  const seen = new Set<string>();
  subs = subs.filter((s) => !seen.has(s.endpoint) && seen.add(s.endpoint));
  const r: PushResult = { devices: subs.length, sent: 0, removed: 0, failed: 0 };
  if (!subs.length) return r;
  await vapidPublicKey();
  // each customer's phone keeps the language it was using, so its notifications come in that language
  const bodies = new Map<string, Promise<string>>();
  const bodyFor = (l: unknown) => {
    const lang = isLang(l) ? l : "ar";
    let b = bodies.get(lang);
    if (!b) {
      b = dictOf(lang).then((d) => JSON.stringify({ ...payload, lang, title: translate(d, payload.title), body: translate(d, payload.body) }));
      bodies.set(lang, b);
    }
    return b;
  };
  await Promise.all(
    subs.map(async (s) => {
      try {
        const { lang, ...sub } = JSON.parse(s.data) as webpush.PushSubscription & { lang?: string };
        await webpush.sendNotification(sub, await bodyFor(lang), { TTL: opts.ttl ?? 60 * 60 * 24, urgency: "high", timeout: 8000 });
        r.sent++;
      } catch (err) {
        const e = err as { statusCode?: number; body?: string };
        if (e.statusCode === 404 || e.statusCode === 410) {
          await onGone(s.endpoint); // device unsubscribed
          r.removed++;
        } else {
          r.failed++;
          console.warn("push failed", e.statusCode, String(e.body ?? "").slice(0, 200), new URL(s.endpoint).host);
        }
      }
    }),
  );
  return r;
}

/**
 * New-order alerts: every device of an account that may see all orders
 * (the main login, owners, developers, employees allowed to view orders). Never throws.
 */
export async function notifyAdmins(payload: Payload, skipCustomerDevices = false, opts: Opts = {}): Promise<PushResult> {
  try {
    // a broadcast already reached phones that are also customer devices; don't alert them twice
    const skip = skipCustomerDevices ? new Set((await listAllCustomerSubs()).map((s) => s.endpoint)) : null;
    const [subs, staff] = await Promise.all([listPushSubs(), listStaff().catch(() => [])]);
    const allowed = new Set(staff.filter((u) => u.active && permsFor(u.role, u.perms).includes("orders.view")).map((u) => String(u.id)));
    return await sendAll(subs.filter((s) => (s.userId === "" || allowed.has(s.userId)) && !skip?.has(s.endpoint)), payload, deletePushSub, opts);
  } catch (err) {
    console.warn("notifyAdmins failed", err);
    return { devices: 0, sent: 0, removed: 0, failed: 0, error: String((err as Error)?.message ?? err).slice(0, 120) };
  }
}

/** Where the customers' notification devices come from, for the developer's page. */
export async function customerAudience(): Promise<{ fromOrders: number; fromAsk: number; total: number }> {
  try {
    return await listCustomerSubSources();
  } catch {
    return { fromOrders: 0, fromAsk: 0, total: 0 };
  }
}

/** How many admin-panel devices get new-order alerts (minus phones that are also customer devices). */
export async function countAdminDevices(): Promise<number> {
  try {
    const [subs, staff, cust] = await Promise.all([listPushSubs(), listStaff().catch(() => []), listAllCustomerSubs()]);
    const allowed = new Set(staff.filter((u) => u.active && permsFor(u.role, u.perms).includes("orders.view")).map((u) => String(u.id)));
    const skip = new Set(cust.map((s) => s.endpoint));
    return new Set(subs.filter((s) => (s.userId === "" || allowed.has(s.userId)) && !skip.has(s.endpoint)).map((s) => s.endpoint)).size;
  } catch {
    return 0;
  }
}

/** Only this account's devices (e.g. a driver's phone when an order is assigned to them). */
export async function notifyUser(userId: number, payload: Payload): Promise<PushResult> {
  try {
    const subs = (await listPushSubs()).filter((s) => s.userId === (userId === 0 ? "" : String(userId)));
    return await sendAll(subs, payload, deletePushSub);
  } catch (err) {
    console.warn("notifyUser failed", err);
    return { devices: 0, sent: 0, removed: 0, failed: 0 };
  }
}

/** The customer's own devices that turned on notifications on their tracking page. */
export async function notifyCustomer(orderId: number, payload: Payload): Promise<PushResult> {
  try {
    return await sendAll(await listCustomerSubs(orderId), payload, removeCustomerSubByEndpoint);
  } catch (err) {
    console.warn("notifyCustomer failed", err);
    return { devices: 0, sent: 0, removed: 0, failed: 0 };
  }
}

/** One phone, by the subscription it saved. */
export async function notifyDevice(sub: { endpoint: string; data: string }, payload: Payload, opts: Opts = {}): Promise<PushResult> {
  return sendAll([sub], payload, removeCustomerSubByEndpoint, opts);
}

/** Developer broadcast: every customer device that allowed notifications. Never throws. */
export async function notifyAllCustomers(payload: Payload, opts: Opts = {}): Promise<PushResult> {
  try {
    return await sendAll(await listAllCustomerSubs(), payload, removeCustomerSubByEndpoint, opts);
  } catch (err) {
    console.warn("notifyAllCustomers failed", err);
    return { devices: 0, sent: 0, removed: 0, failed: 0, error: String((err as Error)?.message ?? err).slice(0, 120) };
  }
}

/** Every active account with this role (e.g. the warehouse when an order is confirmed). */
export async function notifyRole(role: string, payload: Payload): Promise<PushResult> {
  try {
    const [subs, staff] = await Promise.all([listPushSubs(), listStaff()]);
    const ids = new Set(staff.filter((u) => u.active && u.role === role).map((u) => String(u.id)));
    return await sendAll(subs.filter((s) => ids.has(s.userId)), payload, deletePushSub);
  } catch (err) {
    console.warn("notifyRole failed", err);
    return { devices: 0, sent: 0, removed: 0, failed: 0 };
  }
}
