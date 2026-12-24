// Shapes and defaults for the owner-editable content (Admin → Product / Store Settings).
// Default product copy is taken only from the owner's own box and poster artwork.
// Business facts the owner has not given yet (price, currency, delivery, returns,
// phone) start empty: the storefront hides them or shows "to be confirmed".

import { SHOP_TZ } from "./shoptime";

export type FaqItem = { q: string; a: string };

export type StoreSettings = {
  storeName: string;
  tagline: string;
  supportPhone: string;
  whatsappNumber: string;
  supportHours: string;
  currencyCode: string; // ISO 4217, e.g. "EGP", "SAR", "AED", "MAD", "IQD"
  deliveryFee: number; // major units, delivery inside (الداخل)
  deliveryFeeWestBank: number; // major units, delivery to the West Bank (الضفة)
  freeDeliveryFrom: number; // order subtotal for free delivery; 0 = never
  serviceArea: string;
  deliveryEstimate: string;
  returnsPolicy: string;
  policyDelivery: string; // the three parts of /policies; a part left empty is not shown
  policyWarranty: string;
  policyPrivacy: string;
  announcement: string;
  accentColor: string; // hex
  showWhatsappButton: boolean; // floating WhatsApp contact button on the store
  whatsappCheckout: boolean; // after an order, open WhatsApp with the order message
  westBankEnabled: boolean; // show the الضفة delivery choice at checkout
  priceIncludesDelivery: boolean; // product price already covers delivery inside (الداخل)
  displayPrice: number; // price shown in the hero and compared against offers; 0 = product price
  priceLabel: string; // small text above the hero price
  showOfferDiscount: boolean; // offer cards show "خصم X" and the struck regular price
  cartReminder: boolean; // one notification to a phone that left products in its cart
  eveningSummary: boolean; // the owner's evening notification with the day's order counts
  googleCode: string; // proves to Google Search Console that the store is theirs
};

export type Availability = "in_stock" | "sold_out";

type ColorOption = {
  key: "black" | "beige";
  label: string;
  available: boolean;
};

export type ProductContent = {
  name: string;
  modelNumber: string;
  headline: string;
  subheadline: string;
  keyBenefit: string;
  price: number; // major units; 0 = not set yet → ordering closed
  compareAtPrice: number; // 0 = none
  availability: Availability;
  maxPerOrder: number;
  colors: ColorOption[];
  story: string;
  benefits: string[];
  functions: string[];
  uses: string[];
  included: string[];
  faqs: FaqItem[];
  enabled: boolean; // shown on the store (person 2026-12-22: every product can be hidden)
  images: ProductImage[]; // photos of its page; empty = the photos shipped with the site
  warranty: string; // e.g. "سنة", shown as «كفالة سنة»; empty = not shown
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "Pro Max",
  tagline: "قطاعة السلطات 7 في 1",
  supportPhone: "",
  whatsappNumber: "",
  supportHours: "",
  currencyCode: "ILS",
  deliveryFee: 50,
  deliveryFeeWestBank: 70,
  freeDeliveryFrom: 0,
  serviceArea: "",
  deliveryEstimate: "",
  returnsPolicy: "",
  policyDelivery: "",
  policyWarranty: "",
  policyPrivacy: "",
  announcement: "",
  accentColor: "#f26722",
  showWhatsappButton: true,
  whatsappCheckout: true,
  westBankEnabled: true,
  priceIncludesDelivery: true,
  displayPrice: 0,
  priceLabel: "السعر الطبيعي · سعر القطعة مع التوصيل",
  showOfferDiscount: false,
  cartReminder: true,
  eveningSummary: true,
  googleCode: "",
};

export const DEFAULT_PRODUCT: ProductContent = {
  name: "قطاعة السلطات Pro Max",
  modelNumber: "PR-067",
  headline: "قطاعة السلطات 7 في 1",
  subheadline: "لتقطيع البصل والخيار والجزر والملفوف والسلطة العربية.",
  keyBenefit: "مناسبة لجميع أنواع السلطات، ومثالية للاستخدام المنزلي.",
  price: 0,
  compareAtPrice: 0,
  availability: "in_stock",
  maxPerOrder: 5,
  colors: [
    { key: "black", label: "أسود", available: true },
    { key: "beige", label: "بيج", available: true },
  ],
  story:
    "جهاز واحد بأقراص قابلة للتبديل: شرائح، بشر، جوليان، تقطيع مموّج وفرم. ركّب القرص المناسب، أدخل الخضار من الفتحة الواسعة، ودع Pro Max يتولّى التقطيع.",
  benefits: [
    "ملحقات متعددة الوظائف",
    "علبة عملية لحفظ الشفرات",
    "قفل أمان للحماية",
    "فتحة تغذية واسعة",
    "أرجل مطاطية مانعة للانزلاق",
    "تقطيع وفرم بكفاءة",
  ],
  functions: [
    "تقطيع شرائح",
    "بشر خشن / ناعم",
    "برش",
    "جوليان خشن / ناعم",
    "شرائح مموّجة",
    "فرم",
  ],
  uses: ["البصل", "الخيار", "الجزر", "الملفوف", "السلطة العربية", "جميع أنواع السلطات"],
  included: [],
  faqs: [
    {
      q: "كيف أدفع ثمن الطلب؟",
      a: "الدفع نقداً عند الاستلام. لا نطلب أي بيانات بطاقة على الموقع.",
    },
    {
      q: "ما الألوان المتوفرة؟",
      a: "لونان: الأسود والبيج. اختر اللون الذي يناسب مطبخك في نموذج الطلب.",
    },
    {
      q: "هل ستتواصلون معي قبل الشحن؟",
      a: "نعم، سنتصل بك على الرقم الذي تكتبه لتأكيد الطلب والعنوان قبل الشحن.",
    },
  ],
  enabled: true,
  images: [],
  warranty: "",
};

/**
 * WhatsApp step at checkout (green notice, reminder pop-up, the 7-line message to the admin).
 * Turned off and then back on by the person on 2026-12-06; the admin switch applies.
 */
export function storefrontCheckoutSettings(settings: StoreSettings): StoreSettings {
  return {
    ...settings,
    deliveryFee: 0,
    deliveryFeeWestBank: 0,
    priceIncludesDelivery: true,
    freeDeliveryFrom: 0,
    whatsappCheckout: true,
  };
}

export const ORDER_STATUSES = ["new", "confirmed", "preparing", "shipped", "delayed", "delivered", "failed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "جديد",
  confirmed: "مؤكَّد",
  preparing: "قيد التجهيز",
  shipped: "في الطريق",
  delayed: "متأخر",
  delivered: "تم التوصيل",
  failed: "فشل التوصيل",
  cancelled: "ملغي",
};

/** The normal path of an order, for the progress line (delayed / failed / cancelled are side states). */
export const STATUS_FLOW: OrderStatus[] = ["new", "confirmed", "preparing", "shipped", "delivered"];

/** Where a side state sits on the progress line. */
export function flowStep(s: OrderStatus): number {
  if (s === "delayed" || s === "failed") return STATUS_FLOW.indexOf("shipped");
  return STATUS_FLOW.indexOf(s);
}

/** What the customer sees (and is notified with) when their order reaches a status. */
export const STATUS_CUSTOMER_TEXT: Record<OrderStatus, string> = {
  new: "استلمنا طلبك وسنؤكده قريباً.",
  confirmed: "تم قبول طلبك ✅",
  preparing: "طلبك قيد التجهيز الآن.",
  shipped: "طلبك في الطريق إليك 🚚",
  delayed: "نعتذر، تأخر طلبك قليلاً وسيصلك قريباً.",
  delivered: "تم توصيل طلبك. شكراً لك!",
  failed: "تعذّر توصيل طلبك. سنتواصل معك لترتيب موعد جديد.",
  cancelled: "تم إلغاء طلبك.",
};

/** Orders the «كل الطلبات ← في الطريق» button moves (finished / already shipped ones stay as they are). */
export const BULK_SHIP_FROM: OrderStatus[] = ["new", "confirmed", "preparing", "delayed", "failed"];

/** Statuses a driver may set on an order assigned to them. */
export const DRIVER_STATUSES: OrderStatus[] = ["preparing", "shipped", "delayed", "delivered", "failed", "cancelled"];

export function isStatus(v: unknown): v is OrderStatus {
  return typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);
}

/** Merge stored JSON over defaults so new fields never crash old rows. */
export function withDefaults<T extends object>(defaults: T, stored: unknown): T {
  if (!stored || typeof stored !== "object") return structuredClone(defaults);
  const out = structuredClone(defaults) as Record<string, unknown>;
  for (const key of Object.keys(defaults)) {
    const v = (stored as Record<string, unknown>)[key];
    const d = (defaults as Record<string, unknown>)[key];
    if (v === undefined || v === null) continue;
    if (Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d) out[key] = v;
  }
  return out as T;
}

export function toCents(major: number): number {
  return Math.round(major * 100);
}

export function isValidCurrency(code: string): boolean {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: code });
    return true;
  } catch {
    return false;
  }
}

export function formatMoney(cents: number, currency: string, locale = "ar-u-nu-latn"): string {
  const amount = cents / 100;
  if (!isValidCurrency(currency)) return amount.toFixed(amount % 1 === 0 ? 0 : 2);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export const DELIVERY_ZONES = [
  { key: "inside", label: "الداخل" },
  { key: "westbank", label: "الضفة" },
] as const;
export type DeliveryZone = (typeof DELIVERY_ZONES)[number]["key"];
export function isZone(v: unknown): v is DeliveryZone {
  return DELIVERY_ZONES.some((z) => z.key === v);
}
export function zoneFee(settings: StoreSettings, zone: DeliveryZone): number {
  const fee = toCents(zone === "westbank" ? settings.deliveryFeeWestBank : settings.deliveryFee);
  // when the price already includes delivery inside, only the difference for other areas is added
  return settings.priceIncludesDelivery ? Math.max(0, fee - toCents(settings.deliveryFee)) : fee;
}

/** Delivery fee in cents for a zone and subtotal (cents). */
export function deliveryFeeCents(settings: StoreSettings, subtotalCents: number, zone: DeliveryZone): number {
  const fee = zoneFee(settings, zone);
  const freeFrom = toCents(settings.freeDeliveryFrom);
  if (freeFrom > 0 && subtotalCents >= freeFrom) return 0;
  return Math.max(0, fee);
}

/** Ordering is open only once the owner has set a price and currency and the product is in stock. */
export function orderingOpen(p: ProductContent, s: StoreSettings): boolean {
  return (
    p.enabled &&
    p.availability === "in_stock" &&
    p.price > 0 &&
    isValidCurrency(s.currencyCode) &&
    p.colors.some((c) => c.available)
  );
}

/* ---------------------------- offers / bundles ---------------------------- */

/** «كريسماس» puts the products in the holiday picture (person 2026-12-24, in place of Black Friday). */
export type OfferTheme = "standard" | "christmas";
/** The holiday picture of an offer: the rack with the salad maker, two salad makers, or one. */
export const offerScene = (kind: "bundle" | "offer", quantity = 1) => ({ src: `/season/offer-${kind === "bundle" ? "bundle" : quantity > 1 ? "duo" : "one"}.webp`, w: 1280, h: 793 });

const CHRISTMAS_END = "2026-12-26";
/** A Black Friday offer saved before becomes the Christmas one: same price and products, its own words and end. One that had already ended waits, switched off. */
function toChristmas<T extends { title: string; badge: string; active: boolean; endsAt: string; endsTime: string }>(o: T): T & { theme: OfferTheme } {
  const words = (s: string) => s.replace(/الجمعة السوداء|black\s*friday/gi, "الكريسماس");
  const badge = words(o.badge);
  const over = offerEndMs(o) <= Date.now();
  return { ...o, title: words(o.title), badge: badge === "الكريسماس" ? "عرض الكريسماس" : badge, active: o.active && !over, ...(over || !o.endsAt ? { endsAt: CHRISTMAS_END, endsTime: "" } : {}), theme: "christmas" };
}

export type Offer = {
  id: string;
  title: string; // e.g. "عرض القطعتين"
  quantity: number; // devices in the bundle
  price: number; // major units, the whole bundle
  includesDelivery: boolean; // true = no delivery fee on top
  badge: string; // short ribbon text, e.g. "الأكثر طلباً"
  active: boolean;
  theme: OfferTheme;
  endsAt: string; // "" or YYYY-MM-DD: shows a countdown and hides the offer after that day
  endsTime: string; // "" (the whole last day) or HH:MM, shop time
  was: number; // old price shown struck through, typed by the admin; 0 = hidden
};

export const MAX_OFFERS = 6;

export const DEFAULT_OFFERS: Offer[] = [
  { id: "duo", title: "عرض القطعتين", quantity: 2, price: 270, includesDelivery: true, badge: "عرض خاص", active: true, theme: "standard", endsAt: "", endsTime: "", was: 0 },
  {
    id: "christmas",
    title: "عرض الكريسماس",
    quantity: 2,
    price: 250,
    includesDelivery: true,
    badge: "عرض خاص",
    active: false,
    theme: "christmas",
    endsAt: CHRISTMAS_END,
    endsTime: "",
    was: 0,
  },
];

/** The last day of an offer and, when the admin chose one, the hour it ends. */
export function cleanEnd(day: unknown, time: unknown): { endsAt: string; endsTime: string } {
  const endsAt = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
  return { endsAt, endsTime: endsAt && typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "" };
}

/** Clean whatever is stored (or posted) into a safe list of offers. */
export function cleanOffers(raw: unknown): Offer[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Offer[] = [];
  for (const r of raw.slice(0, MAX_OFFERS)) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    let id = typeof o.id === "string" && /^[a-z0-9-]{1,24}$/.test(o.id) ? o.id : "";
    if (!id || seen.has(id)) id = `o${Date.now().toString(36)}${out.length}`;
    seen.add(id);
    const quantity = Math.round(Number(o.quantity));
    const price = Math.round(Number(o.price) * 100) / 100;
    const offer: Offer = {
      id,
      title: String(o.title ?? "").trim().slice(0, 60),
      quantity: Number.isFinite(quantity) ? Math.min(Math.max(quantity, 1), 10) : 1,
      price: Number.isFinite(price) && price > 0 ? Math.min(price, 1_000_000) : 0,
      includesDelivery: o.includesDelivery === true,
      badge: String(o.badge ?? "").trim().slice(0, 30),
      active: o.active === true,
      theme: o.theme === "christmas" ? "christmas" : "standard",
      ...cleanEnd(o.endsAt, o.endsTime),
      was: oldPrice(o.was, price),
    };
    out.push(o.theme === "blackfriday" ? toChristmas(offer) : offer);
  }
  return out;
}

/** Offers a customer can actually pick. */
export function liveOffers(offers: Offer[], now = Date.now()): Offer[] {
  return offers.filter((o) => o.active && o.price > 0 && o.title && !(offerEndMs(o) <= now));
}

/** When an offer ends (ms). Without an hour it is the end of its last day; Infinity = no end. */
export function offerEndMs({ endsAt, endsTime }: { endsAt: string; endsTime?: string }): number {
  if (!endsAt) return Infinity;
  if (!endsTime) return Date.parse(`${endsAt}T23:59:59+02:00`);
  return Date.parse(`${endsAt}T${endsTime}:00${shopOffset(new Date(`${endsAt}T12:00:00Z`))}`);
}

/** The shop's clock on a day: +02:00 in winter, +03:00 in summer. */
function shopOffset(day: Date): string {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: SHOP_TZ, timeZoneName: "longOffset" }).formatToParts(day).find((x) => x.type === "timeZoneName")?.value ?? "";
  return /[+-]\d{2}:\d{2}/.exec(name)?.[0] ?? "+02:00";
}

/* ---------------------------- quick discounts ---------------------------- */

/**
 * A lower price for a while (Admin → العروض → «تخفيض سريع», person 2026-12-22), kept beside the
 * product and never written into it: when the time is up the normal price is simply back.
 */
export type Discount = { price: number; endsAt: number };
export type Discounts = Record<string, Discount>;

export function cleanDiscounts(raw: unknown): Discounts {
  const out: Discounts = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw).slice(0, MAX_CUSTOM_PRODUCTS + 2)) {
    const d = v as Partial<Discount> | null;
    const price = Math.round(Number(d?.price) * 100) / 100;
    const endsAt = Math.round(Number(d?.endsAt));
    if (/^[a-z0-9-]{1,40}$/i.test(key) && price > 0 && price <= 1_000_000 && endsAt > 0) out[key] = { price, endsAt };
  }
  return out;
}

/** A price after a percent off, in whole shekels. */
export const salePrice = (price: number, percent: number) => Math.max(1, Math.round(price * (1 - percent / 100)));

/** The discount running on a product now, or null. */
export function liveDiscount(d: Discount | undefined, price: number, now = Date.now()): Discount | null {
  return d && now < d.endsAt && d.price < price ? d : null;
}

/** The product as customers buy it: the discount price, with the normal price as the old one. */
export function discounted<T extends { price: number; compareAtPrice?: number }>(p: T, d: Discount | undefined, now?: number): T & { saleEnds: number } {
  const live = liveDiscount(d, p.price, now);
  return live ? { ...p, price: live.price, compareAtPrice: Math.max(p.price, oldPrice(p.compareAtPrice, p.price)), saleEnds: live.endsAt } : { ...p, saleEnds: 0 };
}

/* --------------------------- second product ---------------------------- */

/** The electric clothes-drying rack, sold next to the salad maker. Copy is the owner's own text. */
export type RackContent = {
  enabled: boolean; // shown on the store
  name: string;
  whatsappTitle: string; // first line of the WhatsApp order message
  price: number; // major units; 0 = not set yet → section shows, ordering closed
  compareAtPrice: number; // old price shown struck through (person 2026-12-17); 0 = hidden
  includesDelivery: boolean; // price already covers delivery to every area
  badge: string; // small tag over the price, e.g. "عرض لفترة محدودة"; empty = hidden
  availability: Availability;
  maxPerOrder: number;
  headline: string;
  intro: string;
  featuresTitle: string;
  features: string[];
  outro: string;
  images: ProductImage[]; // photos of its page; empty = the photos shipped with the site
  warranty: string; // "" = not shown
};

export const DEFAULT_RACK: RackContent = {
  enabled: true,
  name: "منشر الغسيل الكهربائي",
  whatsappTitle: "منشر الغسيل الكهربائي",
  price: 350,
  compareAtPrice: 0,
  includesDelivery: true,
  badge: "عرض لفترة محدودة",
  availability: "in_stock",
  maxPerOrder: 3,
  headline: "🔥 ودّع نشر الغسيل التقليدي مع منشر الغسيل الكهربائي! 🔥",
  intro: "وفّر وقتك وجهدك مع الحل العملي لتجفيف الملابس، بقوة 230 واط واستهلاك موفّر للكهرباء.",
  featuresTitle: "المميزات:",
  features: [
    "⚡ قدرة تشغيل 230 واط موفّرة للكهرباء.",
    "👕 يتحمّل من 15 إلى 20 كيلو من الملابس.",
    "💧 مقاوم للماء.",
    "🛠 هيكل ألمنيوم متين.",
    "🌡 غطاء حراري يساعد على زيادة سرعة التجفيف.",
    "🌧 مناسب للاستخدام داخل وخارج المنزل، ومصمم لتحمّل المطر.",
  ],
  outro: "✨ وداعاً لانتظار الغسيل لساعات طويلة!",
  images: [],
  warranty: "",
};

/** Price of each rack after the first: when the price includes delivery, delivery (inside fee) is charged once per order. */
export function rackExtraUnitCents(r: RackContent, s: StoreSettings): number {
  const unit = toCents(r.price);
  return r.includesDelivery ? Math.max(0, unit - toCents(s.deliveryFee)) : unit;
}

/** Racks subtotal: the first at the full price, each extra one at rackExtraUnitCents. */
export function rackSubtotalCents(r: RackContent, s: StoreSettings, qty: number): number {
  return toCents(r.price) + rackExtraUnitCents(r, s) * Math.max(0, qty - 1);
}

export function rackOrderable(r: RackContent, s: StoreSettings): boolean {
  return r.enabled && r.availability === "in_stock" && r.price > 0 && isValidCurrency(s.currencyCode);
}

/* ------------------------ bundle: rack + salad maker -------------------- */

/** One price for the drying rack and the salad maker together (2026-11-27; Christmas since 2026-12-24). */
export type BundleContent = {
  theme: OfferTheme;
  active: boolean;
  title: string;
  price: number; // major units, both devices together
  includesDelivery: boolean;
  badge: string;
  endsAt: string; // "" or YYYY-MM-DD
  endsTime: string; // "" or HH:MM
  was: number; // old price shown struck through; 0 = hidden
};

export const DEFAULT_BUNDLE: BundleContent = {
  theme: "christmas",
  active: true,
  title: "عرض الكريسماس: المنشر + ماكنة السلطة",
  price: 600,
  includesDelivery: true,
  badge: "عرض الكريسماس",
  endsAt: CHRISTMAS_END,
  endsTime: "",
  was: 0,
};

export function cleanBundle(raw: unknown): BundleContent {
  // saved before offers had a holiday look: the Black Friday one becomes the Christmas one
  const old = !!raw && typeof raw === "object" && !("theme" in raw);
  const b = withDefaults(old ? { ...DEFAULT_BUNDLE, theme: "standard" as const, endsAt: "", title: "عرض الجمعة السوداء: المنشر + ماكنة السلطة", badge: "Black Friday" } : DEFAULT_BUNDLE, raw);
  return old && /الجمعة السوداء|black\s*friday/i.test(`${b.title} ${b.badge}`) ? toChristmas(b) : b;
}

export function bundleLive(b: BundleContent, now = Date.now()): boolean {
  return b.active && b.price > 0 && !!b.title.trim() && now < offerEndMs(b);
}

/* -------------------- products added from the admin --------------------- */

/** One photo of an added product: a large and a small copy, both kept in the database. */
export type ProductImage = { full: string; thumb: string; w: number; h: number };

/**
 * A product the owner adds from Admin → المنتج → «إضافة منتج». It gets its own page
 * in the same style as the drying rack, a tab in the top switch, and a choice at checkout.
 */
export type CustomProduct = {
  id: string; // short slug, used in the address (?p=<id>)
  enabled: boolean; // shown on the store
  name: string;
  whatsappTitle: string; // first line of the WhatsApp order message ("" = the name)
  price: number; // major units; 0 = ordering closed
  compareAtPrice?: number; // old price shown struck through (person 2026-12-17); 0 = hidden
  includesDelivery: boolean; // price already covers delivery
  badge: string; // small tag over the price; empty = hidden
  availability: Availability;
  maxPerOrder: number;
  intro: string; // the description under the name
  featuresTitle: string;
  features: string[];
  images: ProductImage[]; // first = main photo
  /**
   * The product alone, with no background: only when the admin asked for it, shown on the store's
   * dark stage. null = the main photo fills the card, which is how every product looks by default.
   */
  cut?: ProductImage | null;
  /** 2 = saved with the new editor, so its own text and photos win over the built-in ones */
  rev?: number;
  warranty?: string; // e.g. "3 سنوات", shown as «كفالة 3 سنوات»; empty = not shown
  addedAt?: number; // when it was added: «جديد» shows for three weeks
};

const NEW_MS = 21 * 86_400_000;
export const isNewProduct = (p: Pick<CustomProduct, "addedAt">, now: number) => !!p.addedAt && now - p.addedAt < NEW_MS;

export const MAX_CUSTOM_PRODUCTS = 80;
export const MAX_PRODUCT_IMAGES = 8;
export const MEDIA_ID = /^[a-z0-9]{8,40}$/;
/** Photos shipped with the site (built-in products), e.g. /product/vacuum/studio-720.webp */
const STATIC_IMG = /^\/product\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.webp$/;
const imgId = (v: unknown): v is string => typeof v === "string" && (MEDIA_ID.test(v) || STATIC_IMG.test(v));

export function newCustomProduct(): CustomProduct {
  return {
    id: "",
    enabled: true,
    name: "",
    whatsappTitle: "",
    price: 0,
    compareAtPrice: 0,
    includesDelivery: true,
    badge: "",
    availability: "in_stock",
    maxPerOrder: 3,
    intro: "",
    featuresTitle: "المميزات:",
    features: [],
    images: [],
    cut: null,
    rev: 0,
    warranty: "",
    addedAt: 0,
  };
}

export function cleanImages(raw: unknown): ProductImage[] {
  if (!Array.isArray(raw)) return [];
  const out: ProductImage[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (!imgId(o.full)) continue;
    const thumb = imgId(o.thumb) ? o.thumb : o.full;
    const w = Math.round(Number(o.w));
    const h = Math.round(Number(o.h));
    out.push({ full: o.full, thumb, w: w > 0 && w < 10000 ? w : 1000, h: h > 0 && h < 10000 ? h : 1000 });
    if (out.length >= MAX_PRODUCT_IMAGES) break;
  }
  return out;
}

/** Clean whatever is stored into a safe list of added products. */
export function cleanCustomProducts(raw: unknown): CustomProduct[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(["salad", "rack", "bundle"]);
  const out: CustomProduct[] = [];
  for (const r of raw.slice(0, MAX_CUSTOM_PRODUCTS)) {
    if (!r || typeof r !== "object") continue;
    const p = withDefaults(newCustomProduct(), r);
    if (!/^[a-z0-9-]{2,24}$/.test(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    p.images = cleanImages((r as Record<string, unknown>).images);
    p.cut = cleanImages([(r as Record<string, unknown>).cut])[0] ?? null;
    p.rev = (r as Record<string, unknown>).rev === 2 ? 2 : 0;
    p.features = p.features.filter((f) => typeof f === "string").slice(0, 20);
    p.availability = p.availability === "sold_out" ? "sold_out" : "in_stock";
    p.maxPerOrder = Math.min(Math.max(Math.round(p.maxPerOrder) || 1, 1), 50);
    p.price = Number.isFinite(p.price) && p.price > 0 ? Math.min(p.price, 1_000_000) : 0;
    p.compareAtPrice = oldPrice(p.compareAtPrice, p.price);
    out.push(p);
  }
  return out;
}

/** The struck "was" price: shown only when it is above the current price, else 0. */
export function oldPrice(was: unknown, price: number): number {
  const n = Math.round(Number(was) * 100) / 100;
  return Number.isFinite(n) && n > price && price > 0 ? Math.min(n, 1_000_000) : 0;
}

/** Percent saved, for the small «-28%» tag; 0 when there is no old price. */
export function percentOff(was: number, price: number): number {
  return was > price && price > 0 ? Math.round((1 - price / was) * 100) : 0;
}

export const mediaUrl = (id: string) => (id.startsWith("/") ? id : `/media/${id}`);

/**
 * The Pro Max 2500W vacuum cleaner (person 2026-12-07): shipped with the site like
 * the rack, but stored and edited like a product added from the admin. Shown first.
 */
export const VACUUM_ID = "vacuum";
const vimg = (n: string, w: number, h: number): ProductImage => ({ full: `/product/vacuum/${n}-1122.webp`, thumb: `/product/vacuum/${n}-720.webp`, w, h });
const BUILTIN_VACUUM: CustomProduct = {
  id: VACUUM_ID,
  enabled: true,
  name: "مكنسة كهربائية Pro Max 2500W",
  whatsappTitle: "مكنسة كهربائية",
  price: 270,
  includesDelivery: true,
  badge: "عرض لفترة محدودة",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "قوة شفط عالية 2500 واط، تشغيل بزر واحد، وتتحوّل لمكنسة يدوية للكنب والزوايا.",
  featuresTitle: "المميزات:",
  features: [
    "قوة 2500 واط وشفط عالي",
    "تشغيل بزر واحد",
    "خزان غبار شفاف سهل التفريغ",
    "تتحوّل لمكنسة يدوية للكنب والسيارة",
    "فرشاة أرضيات + فرشاة للكنب + رأس للزوايا",
    "حامل للحائط لتعليقها بسهولة",
  ],
  images: [vimg("studio", 1122, 1402), vimg("poster", 1122, 1402), vimg("carpet", 1122, 1402), vimg("handheld", 1122, 1402), vimg("home", 1122, 1402), vimg("crevice", 1122, 1402)],
};

/**
 * The ProMax air fryer (person 2026-12-09): built in like the vacuum, the person's own
 * text (touch screen, 18 programs, healthy cooking). 420 ₪ including delivery (person chose).
 */
export const FRYER_ID = "fryer";
const fimg = (n: string): ProductImage => ({ full: `/product/fryer/${n}-1122.webp`, thumb: `/product/fryer/${n}-720.webp`, w: 1122, h: 1402 });
const BUILTIN_FRYER: CustomProduct = {
  id: FRYER_ID,
  enabled: true,
  name: "مقلى صحي ProMax",
  whatsappTitle: "مقلى صحي ProMax",
  price: 420,
  includesDelivery: true,
  badge: "",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "استمتعوا بأكل زاكي وخفيف، بشاشة لمس سهلة الاستخدام و18 برنامج لتحضير أكلاتكم المفضلة بكل سهولة.",
  featuresTitle: "المميزات:",
  features: [
    "شاشة لمس سهلة الاستخدام",
    "18 برنامج لتحضير أكلاتكم المفضلة",
    "وصفات متنوعة بطريقة صحية",
    "⏱️ طبخ أسرع وأسهل كل يوم",
  ],
  images: [fimg("kitchen"), fimg("basket"), fimg("shrimp"), fimg("serve")],
};

/**
 * The Pro Max slow juicer (person 2026-12-09): built in like the air fryer, the person's
 * own text (oranges, lemons, pomegranates). 370 ₪ including delivery to all areas.
 */
export const JUICER_ID = "juicer";
const jimg = (n: string): ProductImage => ({ full: `/product/juicer/${n}-1122.webp`, thumb: `/product/juicer/${n}-720.webp`, w: 1122, h: 1402 });
const BUILTIN_JUICER: CustomProduct = {
  id: JUICER_ID,
  enabled: true,
  name: "عصارة بطيئة Pro Max",
  whatsappTitle: "عصارة بطيئة Pro Max",
  price: 370,
  includesDelivery: true,
  badge: "",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "حضّروا عصيركم بالبيت بكل سهولة واستمتعوا بطعم الفواكه الطبيعي! مناسبة لعصر البرتقال والليمون والرمان.",
  featuresTitle: "المميزات:",
  features: [
    "عصير فواكه طازج بالبيت بكل سهولة",
    "مناسبة لعصر البرتقال والليمون والرمان",
    "طعم الفواكه الطبيعي",
    "⏱️ عصير طازج ولذيذ بأي وقت",
  ],
  images: [jimg("pour"), jimg("tropical"), jimg("press"), jimg("kitchen"), jimg("carrot"), jimg("beet")],
};

/**
 * The single-burner electric cooker (person 2026-12-09): built in like the juicer, the person's
 * own text and 4 features. 190 ₪ including delivery. Name shown without the ⚡ (person: no emojis).
 */
export const COOKER_ID = "cooker";
const cimg = (n: string): ProductImage => ({ full: `/product/cooker/${n}-1122.webp`, thumb: `/product/cooker/${n}-720.webp`, w: 941, h: 1672 });
const BUILTIN_COOKER: CustomProduct = {
  id: COOKER_ID,
  enabled: true,
  name: "غاز كهربائي رأس واحد",
  whatsappTitle: "غاز كهربائي رأس واحد",
  price: 190,
  includesDelivery: true,
  badge: "",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "حل عملي وسهل للبيت أو المكتب! بشغّل على الكهرباء وبساعدك تحضّر أكلك بكل سهولة.",
  featuresTitle: "المميزات:",
  features: ["قوة 3200 واط", "سطح زجاج حراري", "لون أسود أنيق وسهل التنظيف", "خفيف وسهل الاستخدام"],
  images: [cimg("glow"), cimg("wok"), cimg("pan"), cimg("pot"), cimg("hot"), cimg("box")],
};

/**
 * The Pro Max meat mincer (person 2026-12-09): built in like the cooker, the person's own text
 * and 5 features. 520 ₪ including delivery to all areas. Name without the 🥩 (no emojis).
 */
export const MINCER_ID = "mincer";
const mimg = (n: string): ProductImage => ({ full: `/product/mincer/${n}-1122.webp`, thumb: `/product/mincer/${n}-720.webp`, w: 1122, h: 1402 });
const BUILTIN_MINCER: CustomProduct = {
  id: MINCER_ID,
  enabled: true,
  name: "مفرمة اللحمة برو ماكس",
  whatsappTitle: "مفرمة اللحمة برو ماكس",
  price: 520,
  includesDelivery: true,
  badge: "",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "فرّمي اللحمة وحضّري الكبة والبرغل بالبيت بكل سهولة! قوة وأداء عملي لمساعدتك بتحضير أكلاتك المفضلة.",
  featuresTitle: "المميزات:",
  features: ["قوة 2000 واط", "هيكل من الستانلس ستيل", "عدة رؤوس للفرم الناعم والخشن", "سرعات متعددة", "مناسبة للحمة والبرغل وتحضير الكبة"],
  images: [mimg("meat"), mimg("kibbeh"), mimg("kofta"), mimg("bulgur"), mimg("chicken")],
};

/**
 * The 4-burner built-in gas hob (person 2026-12-11). The person first added it from the admin
 * («إضافة منتج», id pc5fb56); it keeps that id so its stored name, price, text, photos and any
 * admin edits stay, and now gets its own 3D like the other built-ins. 1000 ₪ including delivery.
 */
export const HOB_ID = "pc5fb56";
const himg = (n: string, w: number): ProductImage => ({ full: `/product/hob/${n}-1122.webp`, thumb: `/product/hob/${n}-720.webp`, w, h: 1672 });
const BUILTIN_HOB: CustomProduct = {
  id: HOB_ID,
  enabled: true,
  name: "غاز للمطبخ",
  whatsappTitle: "",
  price: 1000,
  includesDelivery: true,
  badge: "",
  availability: "in_stock",
  maxPerOrder: 3,
  intro: "غاز 4 عيون بتصميم عصري يضيف لمسة فخامة لمطبخك، بجودة وأمان بأعلى المواصفات.",
  featuresTitle: "المميزات:",
  features: [
    "سطح زجاج مط حراري عالي المقاومة للحرارة والكسر",
    "أربعة رؤوس من النحاس الأصلي 100%",
    "أربعة حساسات أمان، حساس مستقل لكل رأس يقطع الغاز عند انطفاء الشعلة",
    "مساكب حديد ثقيلة ومتينة، وزن كل مسكب 1.5 كيلوغرام",
    "شعلة قوية وتوزيع ممتاز للحرارة",
    "إشعال ذاتي بواسطة البطارية",
    "سهل التنظيف والاستخدام",
    "مرفق معه كامل الملحقات: ساعة غاز، نربيج غاز، بطارية",
    "كفالة لمدة 3 سنوات",
  ],
  warranty: "3 سنوات",
  images: [himg("pan", 941), himg("pots", 940), himg("cook", 941)],
};

/** Photos shipped with the site for the salad maker and the rack, until the admin uploads others. */
const still = (n: string, w: number, h: number, small = 720): ProductImage => ({ full: `/product/${n}-${w}.webp`, thumb: `/product/${n}-${small}.webp`, w, h });
export const SALAD_PHOTOS: ProductImage[] = [still("black", 1122, 1402, 480), still("beige", 1122, 1402, 480), still("duo", 788, 670, 480), still("poster-ar", 1122, 1402, 480)];
export const RACK_PHOTOS: ProductImage[] = [still("rack/open", 1400, 901), still("rack/covered", 1400, 901)];

/** The stored list, with the built-in vacuum, air fryer and slow juicer first when the admin has not saved them yet. */
export function withBuiltins(list: CustomProduct[]): CustomProduct[] {
  const pull = (b: CustomProduct): CustomProduct => {
    const i = list.findIndex((p) => p.id === b.id);
    if (i < 0) return b;
    const v = list[i];
    list = list.filter((_, k) => k !== i);
    return v.images.length ? v : { ...v, images: b.images };
  };
  const vac = pull(BUILTIN_VACUUM);
  const fry = pull(BUILTIN_FRYER);
  const juice = pull(BUILTIN_JUICER);
  const cooker = pull(BUILTIN_COOKER);
  const mincer = pull(BUILTIN_MINCER);
  // gas hob (person 2026-12-11): their full text and the 3 new photos replace the text and old photos
  // saved from the admin form; name, price and the rest still come from the admin entry
  const h = pull(BUILTIN_HOB);
  // (an admin save from the new editor wins, person 2026-12-22)
  const hob = h.rev === 2 ? h : { ...h, warranty: h.warranty || BUILTIN_HOB.warranty, intro: BUILTIN_HOB.intro, featuresTitle: BUILTIN_HOB.featuresTitle, features: BUILTIN_HOB.features, images: BUILTIN_HOB.images };
  return [vac, fry, juice, cooker, mincer, hob, ...list];
}

/* ------------------- how the products are laid out ---------------------- */

export type ProductPic = { /** for cards */ src: string; /** for the banner and the product page */ full: string; w: number; h: number; cut: boolean };

/** The picture that stands for a product everywhere (person 2026-12-22: real photos, no 3D): its main photo. */
export const photoPic = (i: ProductImage): ProductPic => ({ src: mediaUrl(i.thumb), full: mediaUrl(i.full), w: i.w, h: i.h, cut: false });
export function productPic(p: Pick<CustomProduct, "images" | "cut">): ProductPic {
  if (p.cut) return { ...photoPic(p.cut), src: mediaUrl(p.cut.full), cut: true };
  return p.images[0] ? photoPic(p.images[0]) : { src: "", full: "", w: 1, h: 1, cut: false };
}

/** Products shipped with the site: they can be hidden, but not deleted (they would come back). */
export const isBuiltin = (id: string) => BUILTIN_ORDER.includes(id);

export const CATEGORY_ICONS = ["kitchen", "clean", "laundry", "home", "electric", "beauty", "kids", "tools", "gift", "tag"] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export type Category = { id: string; name: string; icon: CategoryIcon };
export const MAX_CATEGORIES = 12;

/** Order, categories and banner choices for every product, kept apart from the products themselves. */
export type Shelf = {
  order: string[]; // product keys, first = first everywhere
  cats: Category[];
  cat: Record<string, string>; // product key → category id
  noBanner: string[]; // products left out of the big banner
  phrase: Record<string, string>; // short banner words per product ("" = its name)
  promo: Promo;
  banner: BannerSet;
};

/** The big banner, set by the admin (person 2026-12-23): hidden or not, its own order (products not in it follow, in the store's order) and its own photos. */
export type BannerSet = { off: boolean; order: string[]; img: Record<string, ProductImage> };

/** How many products the big banner shows at most. */
export const MAX_BANNER = 10;

/** Words over the banner photos of the first products, until the admin types others; a new product shows its name. */
export const BANNER_PHRASE: Record<string, string> = { salad: "سلطة أطيب.", [VACUUM_ID]: "بيت أنظف.", [FRYER_ID]: "أكل أخف.", [JUICER_ID]: "عصير طازج.", [COOKER_ID]: "طبخ أسهل.", [MINCER_ID]: "كبة بالبيت.", [HOB_ID]: "لهبة زرقاء.", rack: "غسيل أسرع." };

/** The one wide picture between the categories and the products, written by the admin. */
export type Promo = { on: boolean; img: ProductImage | null; title: string; line: string; /** a product key or "cat:<id>" ("" = all products) */ to: string };

const BUILTIN_ORDER = ["salad", VACUUM_ID, FRYER_ID, JUICER_ID, COOKER_ID, MINCER_ID, HOB_ID, "rack"];

export const DEFAULT_SHELF: Shelf = {
  order: [],
  cats: [
    { id: "kitchen", name: "المطبخ", icon: "kitchen" },
    { id: "clean", name: "التنظيف والغسيل", icon: "clean" },
  ],
  cat: { salad: "kitchen", [FRYER_ID]: "kitchen", [JUICER_ID]: "kitchen", [COOKER_ID]: "kitchen", [MINCER_ID]: "kitchen", [HOB_ID]: "kitchen", [VACUUM_ID]: "clean", rack: "clean" },
  noBanner: [],
  phrase: {},
  promo: { on: true, img: fimg("serve"), title: "غداء اليوم أسهل", line: "أكل خفيف ومقرمش مع المقلى الصحي", to: FRYER_ID },
  banner: { off: false, order: [], img: {} },
};

const KEY = /^[a-z0-9-]{2,24}$/;

function cleanPromo(raw: unknown): Promo {
  if (!raw || typeof raw !== "object") return structuredClone(DEFAULT_SHELF.promo);
  const o = raw as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const to = text(o.to, 30);
  return { on: o.on === true, img: cleanImages([o.img])[0] ?? null, title: text(o.title, 40), line: text(o.line, 90), to: KEY.test(to.replace(/^cat:/, "")) ? to : "" };
}

function cleanBanner(raw: unknown, keys: (v: unknown) => string[]): BannerSet {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const img: BannerSet["img"] = {};
  for (const [k, v] of Object.entries(o.img && typeof o.img === "object" ? o.img : {}).slice(0, 200)) {
    const photo = KEY.test(k) && cleanImages([v])[0];
    if (photo) img[k] = photo;
  }
  return { off: o.off === true, order: keys(o.order), img };
}

export function cleanShelf(raw: unknown): Shelf {
  if (!raw || typeof raw !== "object") return structuredClone(DEFAULT_SHELF);
  const o = raw as Record<string, unknown>;
  const keys = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && KEY.test(k)))].slice(0, 200) : []);
  const pairs = (v: unknown, ok: (x: string) => boolean, max: number) =>
    Object.fromEntries(
      Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})
        .filter((e): e is [string, string] => KEY.test(e[0]) && typeof e[1] === "string" && ok(e[1]))
        .slice(0, 200)
        .map(([k, x]) => [k, x.trim().slice(0, max)]),
    );
  const cats: Category[] = [];
  if (Array.isArray(o.cats))
    for (const c of o.cats as Record<string, unknown>[]) {
      const id = typeof c?.id === "string" && KEY.test(c.id) ? c.id : "";
      const name = typeof c?.name === "string" ? c.name.trim().slice(0, 30) : "";
      if (!id || !name || cats.some((x) => x.id === id)) continue;
      cats.push({ id, name, icon: CATEGORY_ICONS.find((i) => i === c.icon) ?? "tag" });
      if (cats.length >= MAX_CATEGORIES) break;
    }
  return {
    order: keys(o.order),
    cats,
    // built-in products keep their first category until the admin picks another ("" = none)
    cat: { ...DEFAULT_SHELF.cat, ...pairs(o.cat, (x) => x === "" || KEY.test(x), 24) },
    noBanner: keys(o.noBanner),
    phrase: pairs(o.phrase, (x) => !!x.trim(), 24),
    promo: cleanPromo(o.promo),
    banner: cleanBanner(o.banner, keys),
  };
}

/** Sort products by the admin's order; ones it does not know yet follow (built-ins first, then new ones). */
export function shelfSort<T extends { key: string }>(list: T[], shelf: Shelf): T[] {
  const known = [...shelf.order, ...BUILTIN_ORDER.filter((k) => !shelf.order.includes(k))];
  const at = (k: string) => (known.includes(k) ? known.indexOf(k) : known.length);
  return [...list].sort((a, b) => at(a.key) - at(b.key));
}

/** A product's place in the banner; the ones the admin has not placed there come last. */
export const bannerPlace = (shelf: Shelf, key: string) => (shelf.banner.order.includes(key) ? shelf.banner.order.indexOf(key) : shelf.banner.order.length);

/** A product's category, only when that category still exists. */
export const shelfCat = (shelf: Shelf, key: string) => (shelf.cats.some((c) => c.id === shelf.cat[key]) ? shelf.cat[key] : "");

export function customOrderable(p: CustomProduct, s: StoreSettings): boolean {
  return p.enabled && p.availability === "in_stock" && p.price > 0 && !!p.name.trim() && isValidCurrency(s.currencyCode);
}

/** Same quantity rule as the rack: when the price includes delivery, delivery is charged once per order. */
export function customExtraUnitCents(p: CustomProduct, s: StoreSettings): number {
  const unit = toCents(p.price);
  return p.includesDelivery ? Math.max(0, unit - toCents(s.deliveryFee)) : unit;
}

export function customSubtotalCents(p: CustomProduct, s: StoreSettings, qty: number): number {
  return toCents(p.price) + customExtraUnitCents(p, s) * Math.max(0, qty - 1);
}

/* -------------------- the WhatsApp order message ------------------------ */

/**
 * The owner's FIXED 7-line WhatsApp order message (2026-11-27). Used for the
 * checkout link and for the admin's copy button, so both are always identical.
 * Do not add, remove or reword lines.
 */
export function whatsappOrderLines(first: string, o: { customerName: string; phone: string; address: string; totalCents: number }, town: string, zoneLabel: string): string[] {
  return [
    first,
    `👤 الاسم: ${o.customerName}`,
    `📞 الهاتف: ${o.phone}`,
    `🏙 المدينة / البلدة: ${town}`,
    `📍 العنوان: ${o.address}`,
    `السعر : ${o.totalCents / 100} شامل التوصيل`,
    zoneLabel,
  ];
}

/**
 * The WhatsApp message of an order, for the admin's copy button. New orders keep
 * the exact text sent at checkout; for older ones it is rebuilt the same way.
 */
export function orderWhatsappText(
  o: { waText: string; productName: string; color: string; quantity: number; area: string; customerName: string; phone: string; address: string; totalCents: number },
  rack: { name: string; whatsappTitle: string },
  extras: { name: string; whatsappTitle: string }[] = [],
): string {
  if (o.waText) return o.waText;
  // area is saved as "<zone> · <town>"
  const parts = o.area.split(" · ");
  const isZoneLabel = DELIVERY_ZONES.some((z) => z.label === parts[0]);
  const zoneLabel = isZoneLabel ? parts[0] : DELIVERY_ZONES[0].label;
  const town = (isZoneLabel ? parts.slice(1) : parts).join(" · ");
  const times = (t: string) => (o.quantity > 1 ? `${t} × ${o.quantity}` : t);
  const extra = extras.find((x) => x.name === o.productName);
  let first: string;
  if (extra) first = times(extra.whatsappTitle.trim() || extra.name);
  else if (o.color === "—") first = times(o.productName === rack.name ? rack.whatsappTitle : o.productName);
  else if (o.productName.includes(" + ")) first = `${rack.whatsappTitle} + ماكنه سلطه ${o.color}`;
  else first = `ماكنه سلطه ${o.color}`;
  return whatsappOrderLines(first, o, town, zoneLabel).join("\n");
}

/** The ready message staff send to the customer from the order (person 2026-12-22): the same order lines, asking to confirm. */
export function customerWhatsappText(o: { ref: string; customerName: string }, orderText: string): string {
  return `مرحباً ${o.customerName}، هذه تفاصيل طلبك من برو ماكس رقم ${o.ref}:\n\n${orderText}\n\nإذا كل التفاصيل صحيحة، رد علينا بكلمة «تأكيد».`;
}

/** Did the order's WhatsApp message reach the shop? Marked by hand on the orders page ("" = not marked yet). */
export type WaMark = "" | "yes" | "no";
export function isWaMark(v: unknown): v is WaMark {
  return v === "" || v === "yes" || v === "no";
}

/** «اطلب مرة ثانية» shows on orders that ended, or are older than 3 days, so nobody repeats today's order by mistake. */
export const canOrderAgain = (status: string, createdAt: string, now = Date.now()) =>
  ["delivered", "cancelled", "failed"].includes(status) || now - Date.parse(createdAt) > 3 * 86_400_000;
