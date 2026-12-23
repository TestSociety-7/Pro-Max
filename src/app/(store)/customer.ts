/** Fired when this phone's notifications were just turned on. */
export const NOTIFY_CHANGED = "promax:notify-changed";

// What the customer's own phone remembers (no account): their orders and their name.
export type SavedOrder = { ref: string; t: string; at: number };

export function savedOrders(): SavedOrder[] {
  try {
    const v = JSON.parse(localStorage.getItem("pm_orders") || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x?.t === "string" && typeof x?.ref === "string") : [];
  } catch {
    return [];
  }
}

export function rememberOrder(o: { ref: string; t: string }) {
  try {
    const list = savedOrders();
    if (!list.some((x) => x.t === o.t)) localStorage.setItem("pm_orders", JSON.stringify([{ ...o, at: Date.now() }, ...list].slice(0, 20)));
  } catch {}
}

/** Take an order off «طلباتي» on this phone (the order itself is not touched). */
export function forgetOrder(t: string) {
  try {
    localStorage.setItem("pm_orders", JSON.stringify(savedOrders().filter((x) => x.t !== t)));
  } catch {}
  window.dispatchEvent(new Event("promax:orders"));
}

type MineStatus = { t: string; status: string };
let mineReq: Promise<MineStatus[]> | null = null;

/**
 * The orders saved on this phone that still exist, with their status (one request per page).
 * Orders that no longer exist (e.g. a deleted test order) are dropped from the phone.
 */
export function myOrderStatuses(): Promise<MineStatus[]> {
  const saved = savedOrders();
  if (!saved.length) return Promise.resolve([]);
  mineReq ??= fetch("/api/my-orders", { method: "POST", body: JSON.stringify({ tokens: saved.map((o) => o.t) }) })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((d: { orders?: MineStatus[] }) => {
      const list = Array.isArray(d.orders) ? d.orders : [];
      const keep = new Set(list.map((o) => o.t));
      const now = savedOrders();
      if (now.some((o) => !keep.has(o.t))) localStorage.setItem("pm_orders", JSON.stringify(now.filter((o) => keep.has(o.t))));
      return list;
    })
    .catch(() => {
      mineReq = null;
      return [];
    });
  return mineReq;
}

export const isFinished = (status: string) => ["delivered", "cancelled", "failed"].includes(status);

/** Where the last order went, so the next one needs no typing (kept on this phone only). */
export type Customer = { name: string; phone: string; area: string; address: string; zone: string };
const CUSTOMER_FIELDS = ["name", "phone", "area", "address", "zone"] as const;

export function rememberCustomer(more: Partial<Customer>) {
  try {
    const c = { ...savedCustomer(), ...more };
    localStorage.setItem("pm_customer", JSON.stringify(Object.fromEntries(CUSTOMER_FIELDS.map((k) => [k, c[k].trim().slice(0, 300)]))));
  } catch {}
}

export function savedCustomer(): Customer {
  let v: Partial<Customer> | null = null;
  try {
    v = JSON.parse(localStorage.getItem("pm_customer") || "{}");
  } catch {}
  return Object.fromEntries(CUSTOMER_FIELDS.map((k) => [k, typeof v?.[k] === "string" ? v[k] : ""])) as Customer;
}

export const customerName = () => savedCustomer().name;

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Register this phone's notification subscription for every order it placed. */
export async function subscribeAllOrders(sub: PushSubscription, extraToken?: string) {
  const body = JSON.stringify(sub);
  const tokens = new Set(savedOrders().map((o) => o.t));
  if (extraToken) tokens.add(extraToken);
  await Promise.all(
    [...tokens].map((t) => ({ t })).map((o) =>
      fetch(`/api/track/${o.t}/push`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).catch(() => null),
    ),
  );
}

/**
 * Wait until the service worker is running. (serviceWorker.ready never resolves on pages outside
 * the worker's /track scope, e.g. the home page, which left the «نعم» button stuck on «لحظة…».)
 */
async function activeWorker(reg: ServiceWorkerRegistration): Promise<void> {
  if (reg.active) return;
  const w = reg.installing ?? reg.waiting;
  if (!w) return;
  await new Promise<void>((done) => {
    const t = setTimeout(done, 8000);
    w.addEventListener("statechange", () => w.state === "activated" && (clearTimeout(t), done()));
  });
}

/** This phone's anonymous id for the notifications question (no personal data). */
function deviceId(): string {
  try {
    let id = localStorage.getItem("pm_dev");
    if (!id) {
      const a = new Uint8Array(16);
      crypto.getRandomValues(a);
      id = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("pm_dev", id);
    }
    return id;
  } catch {
    return "";
  }
}
const platformName = () => (isIos() ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "other");

/** Tell the store this phone's answer (and its subscription when it said yes), so the developer sees the counts. */
export function reportNotifAnswer(answer: "yes" | "no" | "denied" | "ios" | "unsupported", sub?: PushSubscription) {
  const device = deviceId();
  if (!device) return Promise.resolve();
  return fetch("/api/notify-optin", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ device, answer, platform: platformName(), sub: sub ? sub.toJSON() : undefined }),
  })
    .then(() => undefined)
    .catch(() => undefined);
}

/** Ask for notifications (after the customer said «نعم») and subscribe. */
export async function enableNotifications(vapidKey: string, token?: string): Promise<"on" | "denied" | "ios-install" | "unsupported" | "off"> {
  if (!("serviceWorker" in navigator) || !vapidKey) return "unsupported";
  if (!("PushManager" in window) || !("Notification" in window)) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  // the permission question first, straight from the tap (iPhone ignores it after other waiting)
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/track" }).catch(() => null);
  if (!reg) return "unsupported";
  await activeWorker(reg);
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
  await subscribeAllOrders(sub, token);
  // every phone with notifications on also gets the store's offers (developer's «إرسال إشعار»)
  await reportNotifAnswer("yes", sub);
  return "on";
}
