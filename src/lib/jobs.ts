import "server-only";
import { parseCartEntries } from "./cart";
import { customOrderable, orderingOpen, photoPic, productPic, RACK_PHOTOS, rackOrderable, SALAD_PHOTOS, storefrontCheckoutSettings, type StoreSettings } from "./content";
import { getSettings, getStoreProducts } from "./db";
import { isLang, translate } from "./i18n/core";
import { dictOf } from "./i18n/server";
import { claimCart, claimDay, listAllCustomerSubs, orderCounts, waitingCarts } from "./ops";
import { notifyDevice, notifyRole, type Payload } from "./push";
import { ordersVisibleSince } from "./roles";
import { SHOP_TZ, shopDayStart } from "./shoptime";

// What the store sends by itself (person 2026-12-23). The schedule in vercel.json runs this every
// 15 minutes from 10:00 to 21:45, shop time. Running it twice sends nothing twice.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const REMIND_FROM = 10;
const REMIND_UNTIL = 21;
const SUMMARY_HOUR = 21;

export async function runJobs(now = new Date()) {
  const settings = await getSettings();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: SHOP_TZ, hour: "2-digit", hourCycle: "h23" }).format(now));
  const jobs = [
    settings.cartReminder && hour >= REMIND_FROM && hour < REMIND_UNTIL ? remindCarts(settings, now.getTime()) : 0,
    settings.eveningSummary && hour >= SUMMARY_HOUR ? sendEveningSummary(now) : 0,
  ];
  // one job that fails does not stop the other
  const [carts, summary] = await Promise.allSettled(jobs);
  for (const r of [carts, summary]) if (r.status === "rejected") console.error("job failed", r.reason);
  return { carts: carts.status === "fulfilled" ? carts.value : 0, summary: summary.status === "fulfilled" ? summary.value : 0 };
}

/** «لم تكمل طلبك؟»: one notification, two hours after the cart was left, at most one in three days. */
async function remindCarts(raw: StoreSettings, now: number): Promise<number> {
  const iso = (ago: number) => new Date(now - ago).toISOString();
  const quiet = iso(3 * DAY);
  // up to 36 hours back, so a cart left at night is reminded the next morning
  const carts = await waitingCarts(iso(36 * HOUR), iso(2 * HOUR), quiet);
  if (!carts.length) return 0;
  const settings = storefrontCheckoutSettings(raw);
  const [{ product, rack, extras }, subs] = await Promise.all([getStoreProducts(), listAllCustomerSubs()]);
  const phones = new Map(subs.map((s) => [s.endpoint, s]));
  const items = new Map<string, { name: string; image: string }>();
  if (orderingOpen(product, settings)) items.set("salad", { name: product.name, image: photoPic(product.images[0] ?? SALAD_PHOTOS[0]).src });
  if (rackOrderable(rack, settings)) items.set("rack", { name: rack.name, image: photoPic(rack.images[0] ?? RACK_PHOTOS[0]).src });
  for (const x of extras) if (customOrderable(x, settings)) items.set(x.id, { name: x.name, image: x.images[0] ? photoPic(x.images[0]).src : productPic(x).src });

  let sent = 0;
  for (const c of carts) {
    const phone = phones.get(c.endpoint);
    let entries: { k: string }[] = [];
    let lang: unknown;
    try {
      entries = parseCartEntries(JSON.stringify(JSON.parse(c.data).cart)) ?? [];
      lang = phone && JSON.parse(phone.data).lang;
    } catch {}
    const left = [...new Set(entries.map((e) => e.k))].flatMap((k) => items.get(k) ?? []);
    if (!phone || !left.length || !(await claimCart(c.id, quiet))) continue;
    const dict = await dictOf(isLang(lang) ? lang : "ar");
    const payload: Payload = {
      title: translate(dict, "لم تكمل طلبك؟"),
      body: translate(dict, left.length > 1 ? "«{0}» ومنتجات أخرى بانتظارك في السلة. الدفع عند الاستلام." : "«{0}» بانتظارك في السلة. الدفع عند الاستلام.", [left[0].name]),
      url: "/?open=cart",
      tag: "cart",
      image: left[0].image,
    };
    // a phone that is off gets it within three hours or not at all
    sent += (await notifyDevice(phone, payload, { ttl: 3 * 3600 })).sent;
  }
  return sent;
}

const orders = (n: number) => (n === 1 ? "طلب واحد" : n === 2 ? "طلبان" : `${n} ${n <= 10 ? "طلبات" : "طلباً"}`);

/** The owner's evening: how many orders came today, how many are confirmed, how many are left. Never money. */
async function sendEveningSummary(now: Date): Promise<number> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TZ }).format(now);
  if (!(await claimDay("evening", day))) return 0;
  const [today, open] = await Promise.all([orderCounts(shopDayStart(0, now)), orderCounts(ordersVisibleSince("owner", now) ?? shopDayStart(1, now))]);
  const total = Object.values(today).reduce((a, b) => a + b, 0);
  const cancelled = today.cancelled ?? 0;
  const confirmed = total - cancelled - (today.new ?? 0);
  const waiting = open.new ?? 0;
  const lines = [
    total ? `تأكد منها ${confirmed}${cancelled ? `، وأُلغي ${cancelled}` : ""}.` : "",
    waiting ? `بانتظار التأكيد: ${orders(waiting)}.` : "لا يوجد طلب بانتظار التأكيد.",
  ];
  const r = await notifyRole("owner", {
    title: total ? `ملخص اليوم: ${orders(total)}` : "ملخص اليوم: لا طلبات جديدة",
    body: lines.filter(Boolean).join("\n"),
    url: "/admin/today",
    tag: `evening-${day}`,
  });
  return r.sent;
}
