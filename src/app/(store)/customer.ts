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

export function rememberName(name: string) {
  try {
    localStorage.setItem("pm_customer", JSON.stringify({ name: name.trim().slice(0, 80) }));
  } catch {}
}

export function customerName(): string {
  try {
    return String(JSON.parse(localStorage.getItem("pm_customer") || "{}").name ?? "");
  } catch {
    return "";
  }
}

export function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Register this phone's notification subscription for every order it placed. */
export async function subscribeAllOrders(sub: PushSubscription) {
  const body = JSON.stringify(sub);
  await Promise.all(
    savedOrders().map((o) =>
      fetch(`/api/track/${o.t}/push`, { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => null),
    ),
  );
}

/** Ask for notifications (after the customer said «نعم») and subscribe. */
export async function enableNotifications(vapidKey: string): Promise<"on" | "denied" | "ios-install" | "unsupported" | "off"> {
  if (!("serviceWorker" in navigator) || !vapidKey) return "unsupported";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/track" }).catch(() => null);
  if (!reg || !("PushManager" in window) || !("Notification" in window)) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  await navigator.serviceWorker.ready.catch(() => null);
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
  await subscribeAllOrders(sub);
  return "on";
}
