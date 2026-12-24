"use server";

import { pushSub } from "@/lib/request";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  actorOf,
  authConfigProblem,
  checkPasswordLogin,
  clientKey,
  currentStaff,
  endSession,
  endAllSessions,
  requirePerm,
  requireStaff,
  startSession,
} from "@/lib/auth";
import { audit, createSiteMessage, deletePushStats, deleteSiteMessages, endSiteMessage, extendSiteMessage, savePushStat } from "@/lib/ops";
import { DELAY_SECS, MAX_VIEWS, SHOW_SECS, SITE_MINUTES, TTL_HOURS, minutesLabel } from "@/lib/notify-options";
import { changeStatus, pushNote } from "@/lib/orderflow";
import { homeFor } from "@/lib/roles";
import { findDuplicateGroups } from "@/lib/duplicates";
import {
  countLiveVisitors,
  deletePushSubFor,
  hasPushSub,
  deleteOrders,
  latestOrderId,
  ordersAfter,
  savePushSub,
  clearLoginFailures,
  getProduct,
  getSettings,
  recordLoginFailure,
  saveProduct,
  saveOffers,
  saveSettings,
  tooManyLoginFailures,
  getOrder,
  getRack,
  saveRack,
  saveBundle,
  getCustomProducts,
  saveCustomProducts,
  getShelf,
  saveShelf,
  saveMedia,
  deleteMedia,
} from "@/lib/db";
import {
  cleanEnd,
  cleanOffers,
  oldPrice,
  isStatus,
  isValidCurrency,
  type Availability,
  type FaqItem,
  type ProductContent,
  type StoreSettings,
  formatMoney,
  type RackContent,
  type BundleContent,
  type CustomProduct,
  type ProductImage,
  cleanImages,
  isBuiltin,
  MAX_CUSTOM_PRODUCTS,
  MAX_PRODUCT_IMAGES,
} from "@/lib/content";
import { randomBytes } from "node:crypto";
import { notifyAdmins, notifyAllCustomers, notifyUser, vapidPublicKey } from "@/lib/push";

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string> };

const s = (fd: FormData, k: string, max = 2000) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

function num(fd: FormData, k: string, errors: Record<string, string>, opts: { min?: number; max?: number; int?: boolean } = {}) {
  const raw = s(fd, k, 30).replace(",", ".");
  if (raw === "") return 0;
  const n = Number(raw);
  const min = opts.min ?? 0;
  const max = opts.max ?? 10_000_000;
  if (!Number.isFinite(n) || n < min || n > max || (opts.int && !Number.isInteger(n))) {
    errors[k] = `أدخل رقماً ${opts.int ? "صحيحاً " : ""}بين ${min} و ${max}.`;
    return 0;
  }
  return Math.round(n * 100) / 100;
}

const lines = (v: string, maxItems = 20) =>
  v
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((l) => l.slice(0, 200));

/* ------------------------------- auth ---------------------------------- */

export async function login(_prev: FormState, fd: FormData): Promise<FormState> {
  const problem = authConfigProblem();
  if (problem) return { message: `تسجيل الدخول غير مُعدّ بعد: ${problem}` };

  const key = await clientKey();
  if (await tooManyLoginFailures(key)) {
    return { message: "محاولات خاطئة كثيرة. انتظر 15 دقيقة ثم حاول مجدداً." };
  }
  const password = typeof fd.get("password") === "string" ? String(fd.get("password")) : "";
  const bot = typeof fd.get("username_hp") === "string" && String(fd.get("username_hp")) !== "";
  const staff = bot || !password || password.length > 200 ? null : await checkPasswordLogin(password);
  if (!staff) {
    await recordLoginFailure(key);
    await audit({ id: 0, name: "—", role: "", ip: key }, "login.failed", "");
    // slow every wrong guess down a little
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 500));
    return { message: "كلمة المرور غير صحيحة." };
  }
  await clearLoginFailures(key);
  await startSession(staff);
  await audit({ id: staff.id, name: staff.name, role: staff.role, ip: key }, "login", staff.username);
  const home = homeFor(staff.role);
  redirect(`${home}?welcome=1`); // every account is greeted (person 2026-12-22)
}

export async function logoutEverywhere() {
  const me = await requirePerm("accounts.all");
  await audit(await actorOf(me), "sessions.revokeAll");
  await endAllSessions();
  redirect("/admin/login");
}

export async function logout() {
  const me = await currentStaff().catch(() => null);
  if (me) await audit(await actorOf(me), "logout", me.username);
  await endSession();
  redirect("/admin/login");
}

/* ------------------------------- orders -------------------------------- */

export async function setOrderStatus(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("orders.status");
  const id = Number(fd.get("id"));
  const status = fd.get("status");
  if (!Number.isInteger(id) || id < 1 || !isStatus(status)) return { message: "تحديث غير صالح." };
  const o = await getOrder(id);
  if (!o) return { message: "هذا الطلب لم يعد موجوداً." };
  const actor = await actorOf(me);
  const message = s(fd, "customerMessage", 400);
  const failReason = s(fd, "failReason", 400);
  if (status === "failed" && !failReason) return { message: "اكتب سبب فشل التوصيل.", errors: { failReason: "اكتب السبب." } };
  let told = "";
  if (status !== o.status || message) {
    const { phones } = await changeStatus(o, status, actor, { message, failReason });
    if (status !== "new" || message) told = " " + pushNote(phones);
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${id}`);
  return { ok: true, message: "تم تحديث الطلب." + told };
}

/** Delete the extra copies of duplicate orders (keeps the first order of each group). */
export async function removeDuplicateOrders(fd: FormData) {
  // permanent deletion: developer only
  const me = await requirePerm("orders.delete");
  const only = String(fd.get("key") ?? "");
  const groups = await findDuplicateGroups();
  const extra = groups.filter((g) => !only || g.key === only).flatMap((g) => g.extra);
  const ids = extra.map((o) => o.id);
  for (let i = 0; i < ids.length; i += 100) await deleteOrders(ids.slice(i, i + 100));
  const { deleteOrderEvents } = await import("@/lib/ops");
  await deleteOrderEvents(ids);
  if (ids.length) await audit(await actorOf(me), "order.deleteDuplicates", extra.map((o) => o.ref).join(", "), JSON.stringify(extra).slice(0, 4000));
  revalidatePath("/admin");
  revalidatePath("/admin/orders/duplicates");
}

/* ------------------------------- product ------------------------------- */

export async function updateProduct(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("products.manage");
  const errors: Record<string, string> = {};
  const current = await getProduct();

  const faqs: FaqItem[] = s(fd, "faqs", 8000)
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length >= 2)
    .slice(0, 15)
    .map(([q, ...a]) => ({ q: q.slice(0, 200), a: a.join(" ").slice(0, 800) }));

  const availability = s(fd, "availability") as Availability;
  const next: ProductContent = {
    name: s(fd, "name", 120) || current.name,
    modelNumber: s(fd, "modelNumber", 40),
    headline: s(fd, "headline", 120) || current.headline,
    subheadline: s(fd, "subheadline", 300),
    keyBenefit: s(fd, "keyBenefit", 300),
    price: num(fd, "price", errors),
    compareAtPrice: num(fd, "compareAtPrice", errors),
    availability: availability === "sold_out" ? "sold_out" : "in_stock",
    maxPerOrder: num(fd, "maxPerOrder", errors, { min: 1, max: 50, int: true }) || 1,
    colors: current.colors.map((c) => ({
      ...c,
      label: s(fd, `color_${c.key}_label`, 40) || c.label,
      available: fd.get(`color_${c.key}_available`) === "on",
    })),
    story: s(fd, "story", 1200),
    benefits: lines(s(fd, "benefits", 4000)),
    functions: lines(s(fd, "functions", 4000)),
    uses: lines(s(fd, "uses", 2000)),
    included: lines(s(fd, "included", 4000)),
    faqs,
    enabled: fd.get("enabled") === "on",
    images: postedImages(fd) ?? current.images,
    warranty: s(fd, "warranty", 40),
  };
  checkOldPrice(next.price, next.compareAtPrice, errors);
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة باللون الأحمر.", errors };

  await saveProduct(next);
  await saveShelfFields("salad", fd);
  await dropPhotos(current.images, next.images);
  await audit(await actorOf(me), "product.save", "ماكنة السلطة", `السعر ${next.price} · ${next.availability}`);
  revalidatePath("/", "layout");
  return { ok: true, message: "تم حفظ المنتج وتحديث صفحة المتجر." };
}

/** The fields every product without colours has: the drying rack and the products added from the admin. */
function productFields(fd: FormData, errors: Record<string, string>) {
  const price = num(fd, "price", errors);
  const compareAtPrice = num(fd, "compareAtPrice", errors);
  checkOldPrice(price, compareAtPrice, errors);
  return {
    enabled: fd.get("enabled") === "on",
    price,
    compareAtPrice,
    includesDelivery: fd.get("includesDelivery") === "on",
    badge: s(fd, "badge", 60),
    availability: (s(fd, "availability") === "sold_out" ? "sold_out" : "in_stock") as Availability,
    maxPerOrder: num(fd, "maxPerOrder", errors, { min: 1, max: 50, int: true }) || 1,
    featuresTitle: s(fd, "featuresTitle", 80),
    features: lines(s(fd, "features", 3000)),
    warranty: s(fd, "warranty", 40),
  };
}
function checkOldPrice(price: number, old: number, errors: Record<string, string>) {
  if (old && old <= price) errors.compareAtPrice = "السعر قبل الخصم يجب أن يكون أعلى من السعر الحالي، أو اتركه فارغاً.";
}

export async function updateRack(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("products.manage");
  const errors: Record<string, string> = {};
  const current = await getRack();
  const next: RackContent = {
    ...productFields(fd, errors),
    name: s(fd, "name", 120) || current.name,
    whatsappTitle: s(fd, "whatsappTitle", 120) || current.whatsappTitle,
    headline: s(fd, "headline", 200),
    intro: s(fd, "intro", 600),
    outro: s(fd, "outro", 300),
    images: postedImages(fd) ?? current.images,
  };
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة باللون الأحمر.", errors };
  await saveRack(next);
  await saveShelfFields("rack", fd);
  await dropPhotos(current.images, next.images);
  await audit(await actorOf(me), "product.save", next.name, `السعر ${next.price} · ${next.availability}`);
  revalidatePath("/", "layout");
  return { ok: true, message: "تم حفظ المنشر وتحديث صفحة المتجر." };
}

/* ------------------------------- settings ------------------------------ */

export async function updateSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("settings.manage");
  const errors: Record<string, string> = {};
  const current = await getSettings();

  const currencyCode = s(fd, "currencyCode", 3).toUpperCase();
  if (currencyCode && !isValidCurrency(currencyCode)) errors.currencyCode = "استخدم رمز عملة من 3 أحرف مثل ILS.";


  const phone = s(fd, "supportPhone", 30);
  if (phone && !/^\+?[\d\s()-]{6,24}$/.test(phone)) errors.supportPhone = "استخدم الأرقام والمسافات و + و - فقط.";

  const whatsapp = s(fd, "whatsappNumber", 30);
  if (whatsapp && !/^\+?[\d\s()-]{6,24}$/.test(whatsapp)) errors.whatsappNumber = "اكتب الرقم الدولي كاملاً، أرقام فقط.";

  const accent = s(fd, "accentColor", 7);
  if (accent && !/^#[0-9a-fA-F]{6}$/.test(accent)) errors.accentColor = "استخدم لوناً بصيغة hex مثل #f26722.";

  // the whole <meta> line from Google is fine too: only its code is kept
  const typed = s(fd, "googleCode", 300);
  const google = typed.match(/content=["']([^"']+)/)?.[1] ?? typed.replace(/^google-site-verification=/, "");
  if (google && !/^[\w-]{20,100}$/.test(google)) errors.googleCode = "انسخ السطر كاملاً من جوجل والصقه كما هو.";

  const next: StoreSettings = {
    storeName: s(fd, "storeName", 60) || current.storeName,
    tagline: s(fd, "tagline", 120),
    supportPhone: phone,
    whatsappNumber: whatsapp,
    supportHours: s(fd, "supportHours", 120),
    currencyCode,
    deliveryFee: num(fd, "deliveryFee", errors),
    deliveryFeeWestBank: num(fd, "deliveryFeeWestBank", errors),
    freeDeliveryFrom: num(fd, "freeDeliveryFrom", errors),
    serviceArea: s(fd, "serviceArea", 300),
    deliveryEstimate: s(fd, "deliveryEstimate", 120),
    returnsPolicy: s(fd, "returnsPolicy", 1500),
    policyDelivery: s(fd, "policyDelivery", 1500),
    policyWarranty: s(fd, "policyWarranty", 1500),
    policyPrivacy: s(fd, "policyPrivacy", 1500),
    announcement: s(fd, "announcement", 160),
    accentColor: accent || current.accentColor,
    showWhatsappButton: fd.get("showWhatsappButton") === "on",
    whatsappCheckout: fd.get("whatsappCheckout") === "on",
    westBankEnabled: fd.get("westBankEnabled") === "on",
    priceIncludesDelivery: fd.get("priceIncludesDelivery") === "on",
    displayPrice: num(fd, "displayPrice", errors),
    priceLabel: s(fd, "priceLabel", 80),
    showOfferDiscount: false,
    cartReminder: fd.get("cartReminder") === "on",
    eveningSummary: fd.get("eveningSummary") === "on",
    googleCode: me.role === "developer" ? google : current.googleCode,
  };
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة باللون الأحمر.", errors };

  await saveSettings(next);
  await audit(await actorOf(me), "settings.save", "إعدادات المتجر");
  revalidatePath("/", "layout");
  return { ok: true, message: "تم حفظ الإعدادات وتحديث صفحة المتجر." };
}

/* ---------------------------- notifications ---------------------------- */

export async function getPushKey(): Promise<string> {
  await requireStaff();
  return vapidPublicKey();
}

export async function subscribePush(sub: string): Promise<boolean> {
  const me = await requireStaff();
  let parsed: unknown;
  try {
    parsed = JSON.parse(sub);
  } catch {
    return false;
  }
  const phone = pushSub(parsed);
  if (!phone) return false;
  await savePushSub(phone.endpoint, JSON.stringify(phone), me.main ? "" : String(me.id));
  return true;
}

/** Turns alerts off for the signed-in account only; other accounts on this phone keep theirs. */
export async function unsubscribePush(endpoint: string): Promise<void> {
  const me = await requireStaff();
  if (typeof endpoint === "string" && endpoint.length <= 1000) await deletePushSubFor(endpoint, me.main ? "" : String(me.id));
}

/** Is THIS account's alerts on for this phone? */
export async function pushStatus(endpoint: string): Promise<boolean> {
  const me = await requireStaff();
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  return hasPushSub(endpoint, me.main ? "" : String(me.id));
}

export type NewOrderAlert = { id: number; ref: string; name: string; summary: string };

/** Live alerts while the admin is open: orders created after `afterId`. Pass 0 to just get the current latest id. */
export async function liveVisitors(): Promise<{ total: number; ordering: number }> {
  await requirePerm("orders.view"); // the employee sees these two numbers too (person 2026-12-22)
  try {
    return await countLiveVisitors();
  } catch (err) {
    console.error("liveVisitors failed", String((err as Error)?.message ?? err).slice(0, 200));
    return { total: 0, ordering: 0 };
  }
}

export async function checkNewOrders(afterId: number): Promise<{ latest: number; orders: NewOrderAlert[] }> {
  await requirePerm("orders.view");
  if (!Number.isInteger(afterId) || afterId < 1) return { latest: await latestOrderId(), orders: [] };
  const rows = await ordersAfter(afterId);
  return {
    latest: rows.length ? rows[rows.length - 1].id : afterId,
    orders: rows.map((o) => ({
      id: o.id,
      ref: o.ref,
      name: o.customerName,
      summary: `${o.quantity} × ${o.color} · ${formatMoney(o.totalCents, o.currency)}`,
    })),
  };
}

export async function updateOffers(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("products.manage");
  let parsed: unknown;
  try {
    parsed = JSON.parse(s(fd, "offers", 20000) || "[]");
  } catch {
    return { ok: false, message: "تعذّر قراءة العروض. حدّث الصفحة وحاول مرة أخرى." };
  }
  const offers = cleanOffers(parsed);
  const bad = offers.findIndex((o) => o.active && (!o.title || o.price <= 0));
  if (bad >= 0) return { ok: false, message: `العرض رقم ${bad + 1}: اكتب اسم العرض وسعره قبل تفعيله.` };
  try {
    await saveOffers(offers);
    await audit(await actorOf(me), "offers.save", "العروض", `${offers.filter((o) => o.active).length} مفعّل`);
  } catch {
    return { ok: false, message: "تعذّر الحفظ الآن. حاول مرة أخرى بعد قليل." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: offers.some((o) => o.active) ? "تم حفظ العروض وهي تظهر الآن في المتجر." : "تم الحفظ. لا يوجد عرض مفعّل حالياً." };
}

/** Admin → Settings: send a test notification to every device with alerts on. */
export async function sendTestPush(): Promise<string> {
  const me = await requireStaff();
  const r = await notifyUser(me.id, {
    title: "✅ الإشعارات تعمل",
    body: "هكذا سيصلك تنبيه كل طلب جديد.",
    url: "/admin",
    tag: "test",
  });
  if (!r.devices) return "لا يوجد جهاز مفعّل. افتح التطبيق من الشاشة الرئيسية واضغط زر الجرس 🔔 ثم اسمح بالإشعارات.";
  if (r.sent) return `تم الإرسال إلى ${r.sent} ${r.sent === 1 ? "جهاز" : "أجهزة"}.${r.failed ? ` تعذّر الإرسال إلى ${r.failed}.` : ""}`;
  if (r.removed) return "انتهت صلاحية تفعيل الإشعارات على جهازك. اضغط زر الجرس 🔔 مرة أخرى لتفعيلها.";
  return "تعذّر إرسال الإشعار الآن. حاول مرة أخرى بعد قليل.";
}

export type BroadcastResult = { ok: boolean; msg: string; sent?: number; removed?: number; failed?: number; admins?: number };

/**
 * Developer only: send what was typed as a phone notification (customers who allowed notifications),
 * as a message inside the store for people browsing it, or both (person 2026-12-17).
 */
export async function broadcastToCustomers(fd: FormData): Promise<BroadcastResult> {
  const me = await requireStaff();
  if (me.role !== "developer") return { ok: false, msg: "هذه الميزة للمطوّر فقط." };
  const title = String(fd.get("title") ?? "").trim().slice(0, 60);
  const body = String(fd.get("body") ?? "").trim().slice(0, 180);
  const link = String(fd.get("url") ?? "/").trim();
  const url = /^\/(\?p=[A-Za-z0-9_-]{1,40})?$/.test(link) ? link : "/";
  const mode = fd.get("mode") === "site" ? "site" : fd.get("mode") === "both" ? "both" : "push";
  const minutes = SITE_MINUTES.includes(Number(fd.get("minutes"))) ? Number(fd.get("minutes")) : 60;
  const pick = (k: string, allowed: number[], def: number) => (allowed.includes(Number(fd.get(k))) ? Number(fd.get(k)) : def);
  const look = {
    showSecs: pick("showSecs", SHOW_SECS, 12),
    maxViews: pick("maxViews", MAX_VIEWS, 1),
    delaySecs: pick("delaySecs", DELAY_SECS, 0),
    place: fd.get("place") === "bottom" ? ("bottom" as const) : ("top" as const),
    theme: fd.get("theme") === "xmas" ? ("xmas" as const) : fd.get("theme") === "newyear" ? ("newyear" as const) : ("plain" as const),
  };
  const ttlHours = pick("ttlHours", TTL_HOURS, 24);
  const toAdmins = fd.get("admins") !== "0";
  if (!title) return { ok: false, msg: "اكتب العنوان." };
  if (!body) return { ok: false, msg: "اكتب النص." };
  const parts: string[] = [];
  let ok = false;

  if (mode !== "push") {
    try {
      const online = (await countLiveVisitors().catch(() => ({ total: 0 }))).total;
      await createSiteMessage({ title, body, url, ...look }, minutes, online);
      ok = true;
      parts.push(`الرسالة ظهرت الآن داخل الموقع (${online} ${online === 1 ? "زائر" : "زوار"} على الموقع)، وتظهر لكل من يدخل خلال ${minutesLabel(minutes)}.`);
      await audit(await actorOf(me), "site.message", url, `${title} | ${body} | ${minutes} min | ${look.showSecs}s x${look.maxViews} +${look.delaySecs}s ${look.place} ${look.theme} | online ${online}`);
    } catch {
      parts.push("تعذّر نشر الرسالة داخل الموقع.");
    }
  }

  if (mode !== "site") {
    const payload = { title, body, url, tag: `promo-${Date.now()}` };
    const opts = { ttl: ttlHours * 3600 };
    const r = await notifyAllCustomers(payload, opts);
    // the person 2026-12-11: the admin accounts get the same notification too (switchable 2026-12-18)
    const a = toAdmins ? await notifyAdmins(payload, true, opts) : { devices: 0, sent: 0, removed: 0, failed: 0 };
    const note = [r.error && "تعذّر قراءة أجهزة الزبائن", a.error && "تعذّر قراءة أجهزة لوحة التحكم", !toAdmins && "بدون لوحة التحكم"].filter(Boolean).join(" · ");
    await savePushStat(payload.tag, { title, body, url, ttlHours }, r.devices + a.devices, r.sent + a.sent, {
      custDevices: r.devices, adminDevices: a.devices, failed: r.failed + a.failed, removed: r.removed + a.removed, note,
    }).catch((err) => console.error("push stat failed", String((err as Error)?.message ?? err).slice(0, 200)));
    await audit(await actorOf(me), "customers.broadcast", url, `${title} | ${body} | customers ${r.sent}/${r.devices} | admins ${a.sent}/${a.devices}`);
    const adm = a.sent ? ` و${a.sent} ${a.sent === 1 ? "جهاز" : "أجهزة"} في لوحة التحكم` : "";
    if (r.error) parts.push("تعذّر قراءة قائمة أجهزة الزبائن الآن. حاول مرة أخرى بعد دقيقة.");
    else if (!r.devices) parts.push(`لا يوجد زبائن فعّلوا الإشعارات بعد${adm ? `، وأُرسل إلى${adm.slice(1)}` : ""}.`);
    else if (!r.sent) parts.push(`تعذّر إرسال الإشعار للهواتف الآن.${adm ? ` أُرسل إلى${adm.slice(1)}.` : ""}`);
    else parts.push(`الإشعار أُرسل إلى ${r.sent} ${r.sent === 1 ? "هاتف زبون" : "هواتف زبائن"}${adm}.`);
    if (r.removed + a.removed) parts.push(`${r.removed + a.removed} ${r.removed + a.removed === 1 ? "هاتف ألغى" : "هواتف ألغت"} الإشعارات فحُذفت من القائمة.`);
    ok = ok || r.sent > 0 || a.sent > 0;
  }
  return { ok, msg: parts.join(" ") };
}

/** Developer: the message showing now lasts this long from now. */
export async function extendSiteMessageAction(id: string, minutes: number): Promise<void> {
  const me = await requireStaff();
  if (me.role !== "developer" || !/^site-\d{10,16}$/.test(id) || !SITE_MINUTES.includes(minutes)) return;
  await extendSiteMessage(id, minutes);
  await audit(await actorOf(me), "site.message.extend", id, `${minutes} min`);
  revalidatePath("/admin/notify");
}

/** Developer: remove entries from the notifications history ("all" clears it). A site message that is on stops. */
export async function deleteNotifyHistory(items: { kind: "push" | "site"; id: string }[] | "all"): Promise<void> {
  const me = await requireStaff();
  if (me.role !== "developer") return;
  if (items === "all") {
    await deletePushStats("all");
    await deleteSiteMessages("all");
  } else {
    await deletePushStats(items.filter((i) => i.kind === "push" && /^promo-\d{10,16}$/.test(i.id)).map((i) => i.id));
    await deleteSiteMessages(items.filter((i) => i.kind === "site" && /^site-\d{10,16}$/.test(i.id)).map((i) => i.id));
  }
  await audit(await actorOf(me), "notify.history.delete", items === "all" ? "all" : items.map((i) => i.id).join(","), "");
  revalidatePath("/admin/notify");
}

/** Developer: stop the message shown inside the store now. */
export async function stopSiteMessage(id: string): Promise<void> {
  const me = await requireStaff();
  if (me.role !== "developer" || !/^site-\d{10,16}$/.test(id)) return;
  await endSiteMessage(id);
  await audit(await actorOf(me), "site.message.stop", id, "");
  revalidatePath("/admin/notify");
}

/** Developer: who is on the store now, for the notify page (refreshes every few seconds). */
export async function liveNow(): Promise<{ total: number; ordering: number }> {
  const me = await requireStaff();
  if (me.role !== "developer") return { total: 0, ordering: 0 };
  return countLiveVisitors().catch(() => ({ total: 0, ordering: 0 }));
}

/** Admin → Offers: the rack + salad maker bundle. */
export async function updateBundle(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("products.manage");
  const errors: Record<string, string> = {};
  const next: BundleContent = {
    active: fd.get("active") === "on",
    title: s(fd, "title", 80),
    price: num(fd, "price", errors),
    includesDelivery: fd.get("includesDelivery") === "on",
    badge: s(fd, "badge", 30),
    ...cleanEnd(s(fd, "endsAt", 10), s(fd, "endsTime", 5)),
    was: 0,
  };
  next.was = oldPrice(s(fd, "was", 12), next.price);
  if (next.active && !next.title) errors.title = "اكتب اسم العرض.";
  if (next.active && next.price <= 0) errors.price = "اكتب سعر العرض.";
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة باللون الأحمر.", errors };
  try {
    await saveBundle(next);
    await audit(await actorOf(me), "offers.save", next.title || "عرض المنشر + ماكنة السلطة", next.active ? "مفعّل" : "متوقف");
  } catch {
    return { ok: false, message: "تعذّر الحفظ الآن. حاول مرة أخرى بعد قليل." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: next.active ? "تم حفظ عرض المنشر + ماكنة السلطة وهو يظهر في المتجر." : "تم الحفظ. العرض متوقف." };
}

/* ------------------------- products added by the owner ------------------------- */

/** Photos posted by the image picker; null when the form has none (keeps what is saved). */
function postedImages(fd: FormData, field = "images"): ProductImage[] | null {
  const raw = s(fd, field, 20000);
  if (!raw) return null;
  try {
    return cleanImages(JSON.parse(raw)).slice(0, MAX_PRODUCT_IMAGES);
  } catch {
    return null;
  }
}

/** Photos taken off a product are deleted from the database. */
async function dropPhotos(before: ProductImage[], after: ProductImage[]) {
  const keep = new Set(after.flatMap((i) => [i.full, i.thumb]));
  const gone = before.flatMap((i) => [i.full, i.thumb]).filter((x) => !keep.has(x));
  if (gone.length) await deleteMedia(gone).catch(() => {});
}

/** Category, banner words and banner switch, sent by every product form. */
async function saveShelfFields(key: string, fd: FormData) {
  if (!fd.has("cat")) return;
  const shelf = await getShelf();
  shelf.cat[key] = s(fd, "cat", 24);
  const phrase = s(fd, "phrase", 24);
  if (phrase) shelf.phrase[key] = phrase;
  else delete shelf.phrase[key];
  shelf.noBanner = shelf.noBanner.filter((k) => k !== key);
  if (fd.get("banner") !== "on") shelf.noBanner.push(key);
  await saveShelf(shelf);
}

const IMAGE_TYPES: Record<string, (b: Buffer) => boolean> = {
  "image/webp": (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  "image/png": (b) => b.subarray(1, 4).toString("ascii") === "PNG",
};

const newId = (n = 12) => randomBytes(n).toString("hex").slice(0, n * 2);

async function storeImage(f: FormDataEntryValue | null, maxBytes: number): Promise<string | null> {
  if (!f || typeof f === "string" || f.size === 0 || f.size > maxBytes) return null;
  const check = IMAGE_TYPES[f.type];
  const buf = Buffer.from(await f.arrayBuffer());
  if (!check || !check(buf)) return null;
  const id = newId();
  // iPhones can only send background-free photos as heavy PNG: stored as light WebP instead
  if (f.type === "image/png") {
    try {
      const { default: sharp } = await import("sharp");
      const webp = await sharp(buf).webp({ quality: 88, alphaQuality: 92, effort: 4 }).toBuffer();
      await saveMedia(id, "image/webp", webp.toString("base64"));
      return id;
    } catch (err) {
      console.warn("png not converted, stored as it is", (err as Error)?.message);
    }
  }
  await saveMedia(id, f.type, buf.toString("base64"));
  return id;
}

/** One photo from the product form: the phone shrinks it first and sends a large and a small copy. */
export async function uploadProductImage(fd: FormData): Promise<{ ok: true; image: ProductImage } | { ok: false; message: string }> {
  await requirePerm("products.manage");
  try {
    const full = await storeImage(fd.get("full"), 3_000_000);
    if (!full) return { ok: false, message: "الصورة غير صالحة أو كبيرة جداً. جرّب صورة أخرى." };
    const thumb = (await storeImage(fd.get("thumb"), 1_000_000)) ?? full;
    const w = Math.round(Number(fd.get("w"))) || 1000;
    const h = Math.round(Number(fd.get("h"))) || 1000;
    return { ok: true, image: { full, thumb, w, h } };
  } catch (err) {
    console.error("uploadProductImage", err);
    return { ok: false, message: "تعذّر رفع الصورة الآن. حاول مرة أخرى." };
  }
}

export async function saveCustomProduct(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePerm("products.manage");
  const errors: Record<string, string> = {};
  const list = await getCustomProducts();
  const id = s(fd, "id", 30);
  const existing = id ? list.find((p) => p.id === id) : undefined;
  if (id && !existing) return { message: "هذا المنتج لم يعد موجوداً. حدّث الصفحة." };
  if (!existing && list.length >= MAX_CUSTOM_PRODUCTS) return { message: `يمكن إضافة ${MAX_CUSTOM_PRODUCTS} منتجات كحد أقصى.` };

  const next: CustomProduct = {
    ...productFields(fd, errors),
    id: existing?.id ?? `p${newId(3)}`,
    name: s(fd, "name", 120),
    whatsappTitle: s(fd, "whatsappTitle", 120),
    intro: s(fd, "intro", 1200),
    images: postedImages(fd) ?? existing?.images ?? [],
    cut: postedImages(fd, "cut")?.[0] ?? null,
    rev: 2,
    addedAt: existing ? existing.addedAt : Date.now(),
  };
  if (!next.name) errors.name = "اكتب اسم المنتج.";
  if (next.price <= 0 && !errors.price) errors.price = "اكتب سعر المنتج.";
  if (!next.images.length) errors.images = "أضف صورة واحدة على الأقل.";
  if (Object.keys(errors).length) return { message: "صحّح الحقول المحددة باللون الأحمر.", errors };

  const saved = existing ? list.map((p) => (p.id === existing.id ? next : p)) : [...list, next];
  try {
    await saveCustomProducts(saved);
    await saveShelfFields(next.id, fd);
    await audit(await actorOf(me), existing ? "product.save" : "product.add", next.name, `السعر ${next.price} · ${next.availability}`);
  } catch {
    return { ok: false, message: "تعذّر الحفظ الآن. حاول مرة أخرى بعد قليل." };
  }
  if (existing) await dropPhotos([...existing.images, ...(existing.cut ? [existing.cut] : [])], [...next.images, ...(next.cut ? [next.cut] : [])]);
  revalidatePath("/", "layout");
  if (!existing) redirect(`/admin/products?added=${next.id}`);
  return { ok: true, message: next.enabled ? "تم الحفظ، والمنتج يظهر الآن في المتجر." : "تم الحفظ. المنتج مخفي عن المتجر." };
}

export async function deleteCustomProduct(fd: FormData) {
  const me = await requirePerm("products.manage");
  const id = String(fd.get("id") ?? "");
  const list = await getCustomProducts();
  const p = list.find((x) => x.id === id);
  // built-in products would come back by themselves: they are hidden instead
  if (p && !isBuiltin(id)) {
    await saveCustomProducts(list.filter((x) => x.id !== id));
    await audit(await actorOf(me), "product.delete", p.name);
    const shelf = await getShelf();
    const own = shelf.banner.img[id];
    if (own) {
      delete shelf.banner.img[id];
      await saveShelf(shelf);
    }
    await dropPhotos([...p.images, ...(p.cut ? [p.cut] : []), ...(own ? [own] : [])], []);
    revalidatePath("/", "layout");
  }
  redirect("/admin/products");
}

