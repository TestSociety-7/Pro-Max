"use server";

import { headers } from "next/headers";
import { createOrder, type NewOrder, type Order, getBundle, getCustomProducts, getOffers, getProduct, getRack, getSettings } from "@/lib/db";
import { notifyAdmins } from "@/lib/push";
import { after } from "next/server";
import { bundleLive, DELIVERY_ZONES, deliveryFeeCents, formatMoney, isZone, liveOffers, orderingOpen, rackOrderable, rackSubtotalCents, toCents, type RackContent, type StoreSettings, whatsappOrderLines, checkoutUsesWhatsapp, customOrderable, customSubtotalCents, type CustomProduct } from "@/lib/content";
import { cartTotals, parseCartEntries } from "@/lib/cart";
import type { CartLine } from "@/lib/db";
import { storefrontCheckoutSettings, zoneFee } from "@/lib/content";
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

// Light per-process throttle against scripted spam. Serverless instances do not
// share this, so treat it as a speed bump, not a guarantee.
const recent = new Map<string, number[]>();
function throttled(key: string): boolean {
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  recent.set(key, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 8;
}

function whatsappOrderLink(number: string, text: string): string {
  const digits = number.replace(/[^\d]/g, "");
  if (digits.length < 8) return "";
  // api.whatsapp.com keeps emoji intact; the wa.me redirect turns them into "�" on some phones
  return `https://api.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(text)}`;
}

/** Orders are saved in the admin and also sent on WhatsApp (owner chose both, 2026-12-04). */
async function recordOrder(_settings: StoreSettings, o: NewOrder): Promise<{ order: Order; duplicate: boolean }> {
  return createOrder(o);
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

  let product, settings, offers, rack, bundle;
  try {
    [product, settings, offers, rack, bundle] = await Promise.all([getProduct(), getSettings().then(storefrontCheckoutSettings), getOffers(), getRack(), getBundle()]);
  } catch (err) {
    console.error("placeOrder: load failed", err);
    return { status: "error", message: "الخدمة غير متاحة حالياً. حاول بعد قليل.", values };
  }

  if (str(fd, "item") === "cart") return placeCartOrder(fd, input, values, idempotencyKey, product, rack, settings);
  if (str(fd, "item") === "rack") return placeRackOrder(input, values, idempotencyKey, rack, settings);
  if (str(fd, "item").startsWith("x:")) {
    const id = str(fd, "item").slice(2);
    let extra: CustomProduct | undefined;
    try {
      extra = (await getCustomProducts()).find((p) => p.id === id);
    } catch (err) {
      console.error("placeOrder: products load failed", err);
      return { status: "error", message: "الخدمة غير متاحة حالياً. حاول بعد قليل.", values };
    }
    if (!extra) return { status: "error", message: "هذا المنتج لم يعد متاحاً. اختر من جديد.", values };
    return placeCustomOrder(input, values, idempotencyKey, extra, settings);
  }

  if (!orderingOpen(product, settings)) {
    return { status: "error", message: "الطلب غير متاح حالياً. تواصل معنا للمساعدة.", values };
  }

  const availableColors = product.colors.filter((c) => c.available);
  if (str(fd, "item") === "bundle") {
    if (!rackOrderable(rack, settings) || !bundleLive(bundle)) {
      return { status: "error", message: "هذا العرض لم يعد متاحاً. اختر من جديد.", values };
    }
    const errs = validateOrder({ ...input, quantity: 1 }, { maxPerOrder: 1, colors: availableColors.map((c) => c.key) });
    if (Object.keys(errs).length) return { status: "error", message: "يرجى تصحيح الحقول المشار إليها.", fieldErrors: errs, values };
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
    if (throttled(ip)) return { status: "error", message: "طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values };
    const zone = settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside";
    const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
    const colorLabel = availableColors.find((c) => c.key === input.color)!.label;
    const subtotal = toCents(bundle.price);
    const fee = bundle.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zone);
    // same format as the single products, both devices on the first line
    const waText = whatsappOrderLines(
      `${rack.whatsappTitle} + ماكنه سلطه ${colorLabel}`,
      { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim(), totalCents: subtotal + fee },
      input.area.trim(),
      zoneLabel,
    ).join("\n");
    try {
      const { order, duplicate } = await recordOrder(settings, {
        idempotencyKey,
        customerName: input.name.trim(),
        phone: cleanPhone(input.phone),
        address: input.address.trim(),
        area: [zoneLabel, input.area.trim()].filter(Boolean).join(" · "),
        note: input.note.trim(),
        color: colorLabel,
        quantity: 1,
        unitPriceCents: subtotal,
        deliveryFeeCents: fee,
        totalCents: subtotal + fee,
        currency: settings.currencyCode,
        productName: `${bundle.title} · ${rack.name} + ${product.name}`,
        waText,
      waTrack: checkoutUsesWhatsapp(settings) && settings.whatsappNumber.replace(/[^\d]/g, "").length >= 8,
      });
      if (!duplicate) {
        after(() =>
          notifyAdmins({
            title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
            body: [`${order.customerName} · ${order.phone}`, `${rack.name} + ماكنة السلطة ${order.color}`, order.area].join("\n"),
            url: `/admin/orders/${order.id}`,
            tag: order.ref,
          }),
        );
      }
      return {
        status: "success",
        ref: order.ref,
        total: formatMoney(order.totalCents, order.currency),
        quantity: 1,
        color: order.color,
        name: order.customerName,
        phone: order.phone,
        track: order.trackToken,
        short: order.shortCode,
        whatsappUrl: !checkoutUsesWhatsapp(settings) ? "" : whatsappOrderLink(settings.whatsappNumber, order.waText || waText),
      };
    } catch (err) {
      console.error("placeOrder: bundle insert failed", err);
      return { status: "error", message: "تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values };
    }
  }

  // An active offer always applies: the one the customer picked, or the first one.
  const live = liveOffers(offers);
  const offerId = str(fd, "offer") || live[0]?.id || "";
  const offer = offerId ? live.find((o) => o.id === offerId) : undefined;
  if (offerId && !offer) {
    return { status: "error", message: "هذا العرض لم يعد متاحاً. اختر من جديد.", values };
  }
  if (offer) input.quantity = offer.quantity;
  const fieldErrors = validateOrder(input, {
    maxPerOrder: offer ? offer.quantity : product.maxPerOrder,
    colors: availableColors.map((c) => c.key),
  });
  // an offer picks a color for each device
  const unitColors = [input.color];
  if (offer) {
    for (let i = 2; i <= offer.quantity; i++) {
      const c = str(fd, `color_${i}`) || input.color;
      if (!availableColors.some((a) => a.key === c)) fieldErrors.color = "اختر لون كل قطعة.";
      unitColors.push(c);
    }
  }
  if (Object.keys(fieldErrors).length) {
    return { status: "error", message: "يرجى تصحيح الحقول المشار إليها.", fieldErrors, values };
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (throttled(ip)) {
    return { status: "error", message: "طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values };
  }

  const zone = settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside";
  const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
  const label = (k: string) => availableColors.find((c) => c.key === k)!.label;
  let unit: number, subtotal: number, fee: number, colorLabel: string;
  if (offer) {
    subtotal = toCents(offer.price);
    unit = Math.round(subtotal / offer.quantity);
    fee = offer.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zone);
    const counts = new Map<string, number>();
    for (const c of unitColors) counts.set(c, (counts.get(c) ?? 0) + 1);
    colorLabel = [...counts].map(([k, n]) => (counts.size === 1 ? label(k) : `${n} ${label(k)}`)).join(" + ");
  } else {
    unit = toCents(product.price);
    subtotal = unit * input.quantity;
    fee = deliveryFeeCents(settings, subtotal, zone);
    colorLabel = label(input.color);
  }
  // EXACT format the owner asked for (2026-11-23 and again 2026-11-26) — do not add lines
  const waText = whatsappOrderLines(
    `ماكنه سلطه ${colorLabel}`,
    { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim(), totalCents: subtotal + fee },
    input.area.trim(),
    zoneLabel,
  ).join("\n");

  try {
    const { order, duplicate } = await recordOrder(settings, {
      idempotencyKey,
      customerName: input.name.trim(),
      phone: cleanPhone(input.phone),
      address: input.address.trim(),
      area: [zoneLabel, input.area.trim()].filter(Boolean).join(" · "),
      note: input.note.trim(),
      color: colorLabel,
      quantity: input.quantity,
      unitPriceCents: unit,
      deliveryFeeCents: fee,
      totalCents: subtotal + fee,
      currency: settings.currencyCode,
      productName: offer ? `${product.name} · ${offer.title}` : product.name,
      waText,
      waTrack: checkoutUsesWhatsapp(settings) && settings.whatsappNumber.replace(/[^\d]/g, "").length >= 8,
    });
    if (!duplicate) {
      // send after the customer gets their confirmation, so ordering never waits on push
      after(() =>
        notifyAdmins({
          title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
          body: [
            `${order.customerName} · ${order.phone}`,
            `${offer ? offer.title + " · " : ""}${order.quantity} × ${order.color}`,
            order.area,
          ].join("\n"),
          url: `/admin/orders/${order.id}`,
          tag: order.ref,
        }),
      );
    }
    return {
      status: "success",
      ref: order.ref,
      total: formatMoney(order.totalCents, order.currency),
      quantity: order.quantity,
      color: order.color,
      name: order.customerName,
      phone: order.phone,
      track: order.trackToken,
      short: order.shortCode,
      // Short format the owner asked for, e.g. "ماكنه سلطه بيج" then name / phone / town / address.
      whatsappUrl: !checkoutUsesWhatsapp(settings) ? "" : whatsappOrderLink(settings.whatsappNumber, order.waText || waText),
    };
  } catch (err) {
    console.error("placeOrder: insert failed", err);
    return { status: "error", message: "تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values };
  }
}

/** Order for the electric drying rack: one model, no colors, no offers. */
async function placeRackOrder(
  input: OrderInput,
  values: Partial<Record<keyof OrderInput, string>>,
  idempotencyKey: string,
  rack: RackContent,
  settings: StoreSettings,
): Promise<OrderState> {
  if (!rackOrderable(rack, settings)) {
    return { status: "error", message: "طلب المنشر غير متاح حالياً. تواصل معنا للمساعدة.", values };
  }
  const fieldErrors = validateOrder({ ...input, color: "rack" }, { maxPerOrder: rack.maxPerOrder, colors: ["rack"] });
  if (Object.keys(fieldErrors).length) {
    return { status: "error", message: "يرجى تصحيح الحقول المشار إليها.", fieldErrors, values };
  }
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (throttled(ip)) {
    return { status: "error", message: "طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values };
  }

  const zone = settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside";
  const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
  const unit = toCents(rack.price);
  // delivery is inside the price, so it is charged once: extra racks cost less
  const subtotal = rackSubtotalCents(rack, settings, input.quantity);
  const fee = rack.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zone);
  // same five lines as the salad maker, with the rack's name on the first line
  const waText = whatsappOrderLines(
    input.quantity > 1 ? `${rack.whatsappTitle} × ${input.quantity}` : rack.whatsappTitle,
    { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim(), totalCents: subtotal + fee },
    input.area.trim(),
    zoneLabel,
  ).join("\n");
  try {
    const { order, duplicate } = await recordOrder(settings, {
      idempotencyKey,
      customerName: input.name.trim(),
      phone: cleanPhone(input.phone),
      address: input.address.trim(),
      area: [zoneLabel, input.area.trim()].filter(Boolean).join(" · "),
      note: input.note.trim(),
      color: "—",
      quantity: input.quantity,
      unitPriceCents: unit,
      deliveryFeeCents: fee,
      totalCents: subtotal + fee,
      currency: settings.currencyCode,
      productName: rack.name,
      waText,
      waTrack: checkoutUsesWhatsapp(settings) && settings.whatsappNumber.replace(/[^\d]/g, "").length >= 8,
    });
    if (!duplicate) {
      after(() =>
        notifyAdmins({
          title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
          body: [`${order.customerName} · ${order.phone}`, `${order.quantity} × ${rack.name}`, order.area].join("\n"),
          url: `/admin/orders/${order.id}`,
          tag: order.ref,
        }),
      );
    }
    return {
      status: "success",
      ref: order.ref,
      total: formatMoney(order.totalCents, order.currency),
      quantity: order.quantity,
      color: order.color,
      name: order.customerName,
      phone: order.phone,
      track: order.trackToken,
      short: order.shortCode,
      whatsappUrl: !checkoutUsesWhatsapp(settings) ? "" : whatsappOrderLink(settings.whatsappNumber, order.waText || waText),
    };
  } catch (err) {
    console.error("placeOrder: rack insert failed", err);
    return { status: "error", message: "تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values };
  }
}

/** Order for a product added from the admin: one model, no colors, same rules as the rack. */
async function placeCustomOrder(
  input: OrderInput,
  values: Partial<Record<keyof OrderInput, string>>,
  idempotencyKey: string,
  p: CustomProduct,
  settings: StoreSettings,
): Promise<OrderState> {
  if (!customOrderable(p, settings)) {
    return { status: "error", message: "طلب هذا المنتج غير متاح حالياً. تواصل معنا للمساعدة.", values };
  }
  const fieldErrors = validateOrder({ ...input, color: "one" }, { maxPerOrder: p.maxPerOrder, colors: ["one"] });
  if (Object.keys(fieldErrors).length) {
    return { status: "error", message: "يرجى تصحيح الحقول المشار إليها.", fieldErrors, values };
  }
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (throttled(ip)) {
    return { status: "error", message: "طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values };
  }

  const zone = settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside";
  const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
  const subtotal = customSubtotalCents(p, settings, input.quantity);
  const fee = p.includesDelivery ? 0 : deliveryFeeCents(settings, subtotal, zone);
  const title = p.whatsappTitle.trim() || p.name.trim();
  // the same 7 lines as the other products, with this product's name on the first line
  const waText = whatsappOrderLines(
    input.quantity > 1 ? `${title} × ${input.quantity}` : title,
    { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim(), totalCents: subtotal + fee },
    input.area.trim(),
    zoneLabel,
  ).join("\n");
  try {
    const { order, duplicate } = await recordOrder(settings, {
      idempotencyKey,
      customerName: input.name.trim(),
      phone: cleanPhone(input.phone),
      address: input.address.trim(),
      area: [zoneLabel, input.area.trim()].filter(Boolean).join(" · "),
      note: input.note.trim(),
      color: "—",
      quantity: input.quantity,
      unitPriceCents: toCents(p.price),
      deliveryFeeCents: fee,
      totalCents: subtotal + fee,
      currency: settings.currencyCode,
      productName: p.name,
      waText,
      waTrack: checkoutUsesWhatsapp(settings) && settings.whatsappNumber.replace(/[^\d]/g, "").length >= 8,
    });
    if (!duplicate) {
      after(() =>
        notifyAdmins({
          title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
          body: [`${order.customerName} · ${order.phone}`, `${order.quantity} × ${p.name}`, order.area].join("\n"),
          url: `/admin/orders/${order.id}`,
          tag: order.ref,
        }),
      );
    }
    return {
      status: "success",
      ref: order.ref,
      total: formatMoney(order.totalCents, order.currency),
      quantity: order.quantity,
      color: order.color,
      name: order.customerName,
      phone: order.phone,
      track: order.trackToken,
      short: order.shortCode,
      whatsappUrl: !checkoutUsesWhatsapp(settings) ? "" : whatsappOrderLink(settings.whatsappNumber, order.waText || waText),
    };
  } catch (err) {
    console.error("placeOrder: custom product insert failed", err);
    return { status: "error", message: "تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values };
  }
}

/** «سلتي»: several products in one order, delivery charged once (person 2026-12-06). */
async function placeCartOrder(
  fd: FormData,
  input: OrderInput,
  values: Partial<Record<keyof OrderInput, string>>,
  idempotencyKey: string,
  product: Awaited<ReturnType<typeof getProduct>>,
  rack: RackContent,
  settings: StoreSettings,
): Promise<OrderState> {
  const entries = parseCartEntries(str(fd, "cart"));
  if (!entries) return { status: "error", message: "السلة فارغة أو غير صالحة. أضف المنتجات من جديد.", values };
  let extras: CustomProduct[] = [];
  try {
    extras = await getCustomProducts();
  } catch (err) {
    console.error("placeCartOrder: products load failed", err);
    return { status: "error", message: "الخدمة غير متاحة حالياً. حاول بعد قليل.", values };
  }
  const fieldErrors = validateOrder({ ...input, color: "one", quantity: 1 }, { maxPerOrder: 1, colors: ["one"] });
  if (Object.keys(fieldErrors).length) return { status: "error", message: "يرجى تصحيح الحقول المشار إليها.", fieldErrors, values };

  type Resolved = { line: CartLine; title: string; priceCents: number; incl: boolean; inclAll: boolean; colorLabel: string };
  const lines: Resolved[] = [];
  const gone = (name: string) => ({ status: "error" as const, message: `«${name}» لم يعد متاحاً. احذفه من السلة وأكمل الطلب.`, values });
  for (const e of entries) {
    if (e.k === "salad") {
      if (!orderingOpen(product, settings)) return gone(product.name);
      const c = product.colors.find((x) => x.key === e.c && x.available) ?? product.colors.find((x) => x.available);
      if (!c) return gone(product.name);
      if (e.q > product.maxPerOrder) return { status: "error", message: `الحد الأقصى من ${product.name} هو ${product.maxPerOrder}.`, values };
      lines.push({
        line: { key: `salad:${c.key}`, name: `${product.name} · ${c.label}`, qty: e.q, color: c.label },
        title: `ماكنه سلطه ${c.label}`,
        priceCents: toCents(product.price),
        incl: settings.priceIncludesDelivery,
        inclAll: false,
        colorLabel: c.label,
      });
    } else if (e.k === "rack") {
      if (!rackOrderable(rack, settings)) return gone(rack.name);
      if (e.q > rack.maxPerOrder) return { status: "error", message: `الحد الأقصى من ${rack.name} هو ${rack.maxPerOrder}.`, values };
      lines.push({ line: { key: "rack", name: rack.name, qty: e.q, color: "" }, title: rack.whatsappTitle || rack.name, priceCents: toCents(rack.price), incl: rack.includesDelivery, inclAll: rack.includesDelivery, colorLabel: "" });
    } else {
      const x = extras.find((p) => p.id === e.k);
      if (!x || !customOrderable(x, settings)) return gone(x?.name ?? "منتج");
      if (e.q > x.maxPerOrder) return { status: "error", message: `الحد الأقصى من ${x.name} هو ${x.maxPerOrder}.`, values };
      lines.push({ line: { key: `x:${x.id}`, name: x.name, qty: e.q, color: "" }, title: x.whatsappTitle.trim() || x.name.trim(), priceCents: toCents(x.price), incl: x.includesDelivery, inclAll: x.includesDelivery, colorLabel: "" });
    }
  }
  // one line per product + colour
  const merged: Resolved[] = [];
  for (const l of lines) {
    const m = merged.find((x) => x.line.key === l.line.key);
    if (m) m.line.qty += l.line.qty;
    else merged.push({ ...l, line: { ...l.line } });
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (throttled(ip)) return { status: "error", message: "طلبات كثيرة خلال وقت قصير. حاول بعد دقائق أو اتصل بنا.", values };

  const zone = settings.westBankEnabled && isZone(input.zone) ? input.zone : "inside";
  const zoneLabel = DELIVERY_ZONES.find((z) => z.key === zone)!.label;
  const totals = cartTotals(
    merged.map((l) => ({ qty: l.line.qty, priceCents: l.priceCents, incl: l.incl, inclAll: l.inclAll })),
    toCents(settings.deliveryFee),
    zoneFee(settings, zone),
    toCents(settings.freeDeliveryFrom),
  );
  const times = (t: string, q: number) => (q > 1 ? `${t} × ${q}` : t);
  // the same fixed 7 lines; the first line lists every product in the cart
  const waText = whatsappOrderLines(
    merged.map((l) => times(l.title, l.line.qty)).join(" + "),
    { customerName: input.name.trim(), phone: cleanPhone(input.phone), address: input.address.trim(), totalCents: totals.totalCents },
    input.area.trim(),
    zoneLabel,
  ).join("\n");
  const productName = merged.map((l) => times(l.line.name, l.line.qty)).join(" + ");
  const colors = merged.filter((l) => l.colorLabel).map((l) => l.colorLabel);
  try {
    const { order, duplicate } = await recordOrder(settings, {
      idempotencyKey,
      customerName: input.name.trim(),
      phone: cleanPhone(input.phone),
      address: input.address.trim(),
      area: [zoneLabel, input.area.trim()].filter(Boolean).join(" · "),
      note: input.note.trim(),
      color: colors.length ? colors.join(" + ") : "—",
      quantity: totals.units,
      unitPriceCents: merged[0].priceCents,
      deliveryFeeCents: totals.deliveryCents,
      totalCents: totals.totalCents,
      currency: settings.currencyCode,
      productName: productName.slice(0, 480),
      waText,
      waTrack: checkoutUsesWhatsapp(settings) && settings.whatsappNumber.replace(/[^\d]/g, "").length >= 8,
      cartItems: merged.map((l) => ({ ...l.line, priceCents: l.priceCents })),
    });
    if (!duplicate) {
      after(() =>
        notifyAdmins({
          title: `🛒 طلب جديد ${order.ref} · ${formatMoney(order.totalCents, order.currency)}`,
          body: [`${order.customerName} · ${order.phone}`, productName, order.area].join("\n"),
          url: `/admin/orders/${order.id}`,
          tag: order.ref,
        }),
      );
    }
    return {
      status: "success",
      ref: order.ref,
      total: formatMoney(order.totalCents, order.currency),
      quantity: order.quantity,
      color: order.color,
      name: order.customerName,
      phone: order.phone,
      track: order.trackToken,
      short: order.shortCode,
      whatsappUrl: !checkoutUsesWhatsapp(settings) ? "" : whatsappOrderLink(settings.whatsappNumber, order.waText || waText),
    };
  } catch (err) {
    console.error("placeOrder: cart insert failed", err);
    return { status: "error", message: "تعذّر حفظ الطلب. حاول مرة أخرى بعد قليل.", values };
  }
}
