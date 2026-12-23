"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { cartTotals, parseCartEntries, SAVED_COOKIE, SAVED_ID } from "@/lib/cart";
import {
  bundleLive, customOrderable, customSubtotalCents, DELIVERY_ZONES, deliveryFeeCents, formatMoney, isZone, liveOffers,
  orderingOpen, rackOrderable, rackSubtotalCents, storefrontCheckoutSettings, toCents, whatsappOrderLines, zoneFee,
  type CustomProduct, type ProductContent, type RackContent, type StoreSettings,
} from "@/lib/content";
import { createOrder, getBundle, getOffers, getSettings, getStoreProducts, type CartLine } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { ipKey } from "@/lib/ip";
import { rateLimited, settleSaved } from "@/lib/ops";
import { notifyAdmins } from "@/lib/push";
import { cleanPhone, normalizeDigits, validateOrder, type FieldErrors, type OrderInput } from "@/lib/validation";

export type OrderState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: FieldErrors; values?: Partial<Record<keyof OrderInput, string>> }
  | {
      status: "success";
      ref: string;
      total: string;
      quantity: number;
      color: string;
      name: string;
      phone: string;
      /** wa.me link with the order pre-written, to the store's WhatsApp number (empty if none is set). */
      whatsappUrl: string;
      /** secret part of the customer's tracking page link */
      track: string;
      /** short tracking link code (/t/<code>) */
      short: string;
    };

// Throttle against scripted spam: 30 orders per 10 minutes from one IP (many phones on one mobile
// network share an IP, so a low limit would turn real customers away). Checked in this
// process first (fast), then in the database so every server instance shares the count.
const recent = new Map<string, number[]>();
async function throttled(): Promise<boolean> {
  const key = ipKey(await headers());
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  recent.set(key, list);
  if (recent.size > 5000) recent.clear();
  if (list.length > 30) return true;
  return rateLimited(`order:${key}`, 30, 10 * 60_000).catch(() => false);
}

function whatsappOrderLink(number: string, text: string): string {
  const digits = number.replace(/[^\d]/g, "");
  if (digits.length < 8) return "";
  // api.whatsapp.com keeps emoji intact; the wa.me redirect turns them into "�" on some phones
  return `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(text)}`;
}

type Values = Partial<Record<keyof OrderInput, string>>;
/** What every kind of order needs: the form as typed, its key, and the store's settings. */
type Ctx = { input: OrderInput; values: Values; idempotencyKey: string; settings: StoreSettings };

const DOWN = "الخدمة غير متاحة حالياً. حاول بعد قليل.";
const GONE_OFFER = "هذا العرض لم يعد متاحاً. اختر من جديد.";
const fail = (message: string, values?: Values, fieldErrors?: FieldErrors): OrderState => ({ status: "error", message, fieldErrors, values });
const fixFields = (errors: FieldErrors, values: Values) => fail("يرجى تصحيح الحقول المشار إليها.", values, errors);
const tooMany = (values: Values) => fail("طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values);
const times = (title: string, n: number) => (n > 1 ? `${title} × ${n}` : title);
const zoneOf = ({ input, settings }: Ctx) => (settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside");

/**
 * Saves the order in the admin, tells the admins, and answers the customer with the
 * WhatsApp link. The WhatsApp text is the EXACT format the owner asked for
 * (2026-11-23 and again 2026-11-26), always in Arabic: do not add lines.
 */
async function finish(
  { input, values, idempotencyKey, settings }: Ctx,
  o: { title: string; productName: string; color: string; quantity: number; unitCents: number; feeCents: number; totalCents: number; notify: string; cartItems?: (CartLine & { priceCents: number })[] },
): Promise<OrderState> {
  const zone = zoneOf({ input, values, idempotencyKey, settings });
  const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
  const area = input.area.trim();
  const customer = { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim() };
  const waText = whatsappOrderLines(o.title, { ...customer, totalCents: o.totalCents }, area, zoneLabel).join("\n");
  const usesWhatsapp = settings.whatsappCheckout;
  try {
    const { order, duplicate } = await createOrder({
      ...customer,
      idempotencyKey,
      area: [zoneLabel, area].filter(Boolean).join(" · "),
      note: input.note.trim(),
      color: o.color,
      quantity: o.quantity,
      unitPriceCents: o.unitCents,
      deliveryFeeCents: o.feeCents,
      totalCents: o.totalCents,
      currency: settings.currencyCode,
      productName: o.productName,
      waText,
      waTrack: usesWhatsapp && whatsappOrderLink(settings.whatsappNumber, "") !== "",
      cartItems: o.cartItems,
    });
    if (!duplicate) {
      // sent after the customer gets their confirmation, so ordering never waits on push
      after(() =>
        notifyAdmins({
          title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
          body: [`${order.customerName} · ${order.phone}`, o.notify, order.area].join("\n"),
          url: `/admin/orders/${order.id}`,
          tag: order.ref,
        }),
      );
    }
    // no «لم تكمل طلبك؟» to someone who just ordered
    const phone = (await cookies()).get(SAVED_COOKIE)?.value ?? "";
    if (SAVED_ID.test(phone)) await settleSaved(phone).catch(() => {});
    const { td, locale } = await getI18n();
    return {
      status: "success",
      ref: order.ref,
      total: formatMoney(order.totalCents, order.currency, locale),
      quantity: order.quantity,
      color: td(order.color),
      name: order.customerName,
      phone: order.phone,
      track: order.trackToken,
      short: order.shortCode,
      whatsappUrl: usesWhatsapp ? whatsappOrderLink(settings.whatsappNumber, order.waText || waText) : "",
    };
  } catch (err) {
    console.error("placeOrder: insert failed", err);
    return fail("تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values);
  }
}

function str(fd: FormData, k: string): string {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
}

export async function placeOrder(_prev: OrderState, fd: FormData): Promise<OrderState> {
  // Honeypot: real people never fill this hidden field.
  if (str(fd, "website")) return { status: "error", message: "تعذّر إرسال الطلب." };

  const idempotencyKey = str(fd, "idempotencyKey");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(idempotencyKey)) {
    return { status: "error", message: "حدث خطأ في النموذج. حدّث الصفحة وحاول مرة أخرى." };
  }

  const values = {
    name: str(fd, "name"),
    phone: str(fd, "phone"),
    address: str(fd, "address"),
    area: str(fd, "area"),
    note: str(fd, "note"),
    color: str(fd, "color"),
    quantity: str(fd, "quantity"),
    zone: str(fd, "zone"),
  };

  const input: OrderInput = {
    ...values,
    quantity: Number(normalizeDigits(values.quantity)),
  };

  let store, settings, offers, bundle;
  try {
    [store, settings, offers, bundle] = await Promise.all([getStoreProducts(10 * 60_000), getSettings().then(storefrontCheckoutSettings), getOffers(), getBundle()]);
  } catch (err) {
    console.error("placeOrder: load failed", err);
    return fail(DOWN, values);
  }
  const { product, rack, extras } = store;
  const ctx: Ctx = { input, values, idempotencyKey, settings };
  const item = str(fd, "item");

  if (item === "cart") return placeCartOrder(ctx, str(fd, "cart"), product, rack, extras);
  if (item === "rack") {
    if (!rackOrderable(rack, settings)) return fail("طلب المنشر غير متاح حالياً. تواصل معنا للمساعدة.", values);
    // delivery is inside the price, so it is charged once: extra racks cost less
    return placeSingleOrder(ctx, { ...rack, title: rack.whatsappTitle, subtotal: rackSubtotalCents(rack, settings, input.quantity) });
  }
  if (item.startsWith("x:")) {
    const extra = extras.find((p) => p.id === item.slice(2));
    if (!extra) return fail("هذا المنتج لم يعد متاحاً. اختر من جديد.", values);
    if (!customOrderable(extra, settings)) return fail("طلب هذا المنتج غير متاح حالياً. تواصل معنا للمساعدة.", values);
    return placeSingleOrder(ctx, { ...extra, title: customTitle(extra), subtotal: customSubtotalCents(extra, settings, input.quantity) });
  }

  if (!orderingOpen(product, settings)) return fail("الطلب غير متاح حالياً. تواصل معنا للمساعدة.", values);

  const availableColors = product.colors.filter((c) => c.available);
  const colors = availableColors.map((c) => c.key);
  const label = (k: string) => availableColors.find((c) => c.key === k)!.label;

  if (item === "bundle") {
    if (!rackOrderable(rack, settings) || !bundleLive(bundle)) return fail(GONE_OFFER, values);
    const errors = validateOrder({ ...input, quantity: 1 }, { maxPerOrder: 1, colors });
    if (Object.keys(errors).length) return fixFields(errors, values);
    if (await throttled()) return tooMany(values);
    const color = label(input.color);
    const subtotal = toCents(bundle.price);
    const fee = bundle.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zoneOf(ctx));
    return finish(ctx, {
      title: `${rack.whatsappTitle} + ماكنه سلطه ${color}`,
      productName: `${bundle.title} · ${rack.name} + ${product.name}`,
      color,
      quantity: 1,
      unitCents: subtotal,
      feeCents: fee,
      totalCents: subtotal + fee,
      notify: `${rack.name} + ماكنة السلطة ${color}`,
    });
  }

  // An active offer always applies: the one the customer picked, or the first one.
  const live = liveOffers(offers);
  const offerId = str(fd, "offer") || live[0]?.id || "";
  const offer = offerId ? live.find((o) => o.id === offerId) : undefined;
  if (offerId && !offer) return fail(GONE_OFFER, values);
  if (offer) input.quantity = offer.quantity;
  const errors = validateOrder(input, { maxPerOrder: offer ? offer.quantity : product.maxPerOrder, colors });
  // an offer picks a color for each device
  const unitColors = [input.color];
  for (let i = 2; offer && i <= offer.quantity; i++) {
    const c = str(fd, `color_${i}`) || input.color;
    if (!colors.some((k) => k === c)) errors.color = "اختر لون كل قطعة.";
    unitColors.push(c);
  }
  if (Object.keys(errors).length) return fixFields(errors, values);
  if (await throttled()) return tooMany(values);

  const counts = new Map<string, number>();
  for (const c of unitColors) counts.set(c, (counts.get(c) ?? 0) + 1);
  const color = [...counts].map(([k, n]) => (counts.size === 1 ? label(k) : `${n} ${label(k)}`)).join(" + ");
  const subtotal = offer ? toCents(offer.price) : toCents(product.price) * input.quantity;
  const fee = offer?.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zoneOf(ctx));
  return finish(ctx, {
    title: `ماكنه سلطه ${color}`,
    productName: offer ? `${product.name} · ${offer.title}` : product.name,
    color,
    quantity: input.quantity,
    unitCents: Math.round(subtotal / input.quantity),
    feeCents: fee,
    totalCents: subtotal + fee,
    notify: `${offer ? offer.title + " · " : ""}${input.quantity} × ${color}`,
  });
}

const customTitle = (p: CustomProduct) => p.whatsappTitle.trim() || p.name.trim();

/** One product that has one model and no colours: the drying rack, or a product added from the admin. */
async function placeSingleOrder(
  ctx: Ctx,
  p: { name: string; title: string; price: number; maxPerOrder: number; includesDelivery: boolean; subtotal: number },
): Promise<OrderState> {
  const { input, values, settings } = ctx;
  const errors = validateOrder({ ...input, color: "one" }, { maxPerOrder: p.maxPerOrder, colors: ["one"] });
  if (Object.keys(errors).length) return fixFields(errors, values);
  if (await throttled()) return tooMany(values);
  const fee = p.includesDelivery ? 0 : deliveryFeeCents(settings, p.subtotal, zoneOf(ctx));
  return finish(ctx, {
    title: times(p.title, input.quantity),
    productName: p.name,
    color: "—",
    quantity: input.quantity,
    unitCents: toCents(p.price),
    feeCents: fee,
    totalCents: p.subtotal + fee,
    notify: `${input.quantity} × ${p.name}`,
  });
}

/** «سلتي»: several products in one order, delivery charged once (person 2026-12-06). */
async function placeCartOrder(ctx: Ctx, cart: string, product: ProductContent, rack: RackContent, extras: CustomProduct[]): Promise<OrderState> {
  const { input, values, settings } = ctx;
  const entries = parseCartEntries(cart);
  if (!entries) return fail("السلة فارغة أو غير صالحة. أضف المنتجات من جديد.", values);
  const errors = validateOrder({ ...input, color: "one", quantity: 1 }, { maxPerOrder: 1, colors: ["one"] });
  if (Object.keys(errors).length) return fixFields(errors, values);

  type Resolved = { line: CartLine; title: string; priceCents: number; incl: boolean; inclAll: boolean; max: number };
  const lines: Resolved[] = [];
  const gone = (name: string) => fail(`«${name}» لم يعد متاحاً. احذفه من السلة وأكمل الطلب.`, values);
  for (const e of entries) {
    if (e.k === "salad") {
      const c = product.colors.find((x) => x.key === e.c && x.available) ?? product.colors.find((x) => x.available);
      if (!c || !orderingOpen(product, settings)) return gone(product.name);
      lines.push({
        line: { key: `salad:${c.key}`, name: `${product.name} · ${c.label}`, qty: e.q, color: c.label },
        title: `ماكنه سلطه ${c.label}`,
        priceCents: toCents(product.price),
        incl: settings.priceIncludesDelivery,
        inclAll: false,
        max: product.maxPerOrder,
      });
      continue;
    }
    const x = e.k === "rack" ? undefined : extras.find((p) => p.id === e.k);
    const p = e.k === "rack" ? rack : x;
    if (!p || !(x ? customOrderable(x, settings) : rackOrderable(rack, settings))) return gone(p?.name ?? "منتج");
    lines.push({
      line: { key: x ? `x:${x.id}` : "rack", name: p.name, qty: e.q, color: "" },
      title: x ? customTitle(x) : rack.whatsappTitle || rack.name,
      priceCents: toCents(p.price),
      incl: p.includesDelivery,
      inclAll: p.includesDelivery,
      max: p.maxPerOrder,
    });
  }
  // one line per product + colour
  const merged: Resolved[] = [];
  for (const l of lines) {
    const m = merged.find((x) => x.line.key === l.line.key);
    if (m) m.line.qty += l.line.qty;
    else merged.push(l);
  }
  const over = merged.find((l) => l.line.qty > l.max);
  if (over) return fail(`الحد الأقصى من ${over.line.name} هو ${over.max}.`, values);
  if (await throttled()) return tooMany(values);

  const totals = cartTotals(
    merged.map((l) => ({ qty: l.line.qty, priceCents: l.priceCents, incl: l.incl, inclAll: l.inclAll })),
    toCents(settings.deliveryFee),
    zoneFee(settings, zoneOf(ctx)),
    toCents(settings.freeDeliveryFrom),
  );
  const names = merged.map((l) => times(l.line.name, l.line.qty)).join(" + ");
  return finish(ctx, {
    // the same fixed 7 lines; the first line lists every product in the cart
    title: merged.map((l) => times(l.title, l.line.qty)).join(" + "),
    productName: names.slice(0, 480),
    color: merged.map((l) => l.line.color).filter(Boolean).join(" + ") || "—",
    quantity: totals.units,
    unitCents: merged[0].priceCents,
    feeCents: totals.deliveryCents,
    totalCents: totals.totalCents,
    notify: names,
    cartItems: merged.map((l) => ({ ...l.line, priceCents: l.priceCents })),
  });
}
