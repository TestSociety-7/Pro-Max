import type { Metadata, ResolvingMetadata } from "next";
import { randomUUID } from "node:crypto";
import { noEmojiDeep } from "@/lib/noemoji";
import { getBundle, getCustomProducts, getOffers, getProduct, getRack, getSeason, getSettings, getShelf, getStoreProducts } from "@/lib/db";
import { BANNER_PHRASE, COOKER_ID, MINCER_ID, HOB_ID, FRYER_ID, JUICER_ID, VACUUM_ID, RACK_PHOTOS, SALAD_PHOTOS, customExtraUnitCents, customOrderable, isNewProduct, mediaUrl, photoPic, productPic, bannerPlace, shelfCat, shelfSort, type CustomProduct, type ProductImage, type Shelf, bundleLive, DEFAULT_BUNDLE, DEFAULT_PRODUCT, DEFAULT_RACK, DEFAULT_SETTINGS, DEFAULT_SHELF, offerScene, rackExtraUnitCents, rackOrderable, DELIVERY_ZONES, formatMoney as money, liveOffers, offerEndMs, type Offer, orderingOpen, toCents, zoneFee, storefrontCheckoutSettings, oldPrice, percentOff } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { bestSellerKey, emptyKeys } from "@/lib/stock";
import { MyOrdersLink, WelcomeBack } from "../CustomerApp";
import { Wordmark } from "../StoreTop";
import { SeasonLights } from "../season";
import { AppBar } from "../appbar";
import { Catalog, type CatalogItem, type PromoView } from "../catalog";
import type { DealView } from "../deals";
import { CartLayer, TopCart, type CartInfo } from "../cartui";
import { OrderForm } from "../OrderForm";
import { RevealController } from "../client";
import type { BundleView, OfferView } from "../offers";
import { iconFor } from "../FeatureIcon";
import type { Photo, ProductView, Video } from "../product";
import { LangRow, LangSwitch } from "../lang";
import { ThemeSwitch } from "../theme";
import { getI18n } from "@/lib/i18n/server";
import { langHref } from "@/lib/i18n/core";
import { hasPolicies } from "../policies/parts";
import { DEFAULT_SEASON, seasonEnd, seasonNow } from "@/lib/season";
import { holidayYear, isHoliday, type HolidayKind } from "@/lib/holiday";
import { can, currentStaff } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";
import { ProductPages } from "../shop";
import { CallIcon, CashIcon, PhoneIcon } from "../icons";

const LIMITED_OFFER = "عرض لفترة محدودة";
const SHARE_IMAGES: Record<string, string> = {
  [VACUUM_ID]: "/share/vacuum.jpg",
  [FRYER_ID]: "/share/fryer.jpg",
  [JUICER_ID]: "/share/juicer.jpg",
  [COOKER_ID]: "/share/cooker.jpg",
  [MINCER_ID]: "/share/mincer.jpg",
  [HOB_ID]: "/share/hob.jpg",
};

/** Videos that can be shared on their own (?p=<product>&v=<n>). */
const SHARE_VIDEOS: Record<string, { title: string }> = {
  "salad-1": { title: "فيديو: طريقة تركيب واستخدام قطاعة السلطات" },
  "salad-2": { title: "فيديو: مثال تحضير سلطة بقطاعة السلطات" },
  [`${VACUUM_ID}-1`]: { title: "فيديو: المكنسة على الطبيعة" },
};

type Query = Promise<{ [key: string]: string | string[] | undefined }>;

/** Each product and category link carries its own title, text and photo, for messaging apps and for Google. */
export async function generateMetadata({ searchParams }: { searchParams: Query }, parent: ResolvingMetadata): Promise<Metadata> {
  const { p, v, cat } = await searchParams;
  const { t, lang } = await getI18n();
  const og = (await parent).openGraph;
  // `path` is the one address Google keeps for this page; the same page in the other languages is named next to it
  const make = (title: string, description: string, path: string, images: NonNullable<Metadata["openGraph"]>["images"]): Metadata => ({
    title,
    description,
    alternates: { canonical: langHref(path, lang), languages: { ar: path, he: langHref(path, "he"), en: langHref(path, "en"), "x-default": path } },
    openGraph: { ...og, title, description, url: langHref(path, lang), images },
  });
  const cash = t("الدفع عند الاستلام.");
  const text = (...parts: string[]) => parts.filter(Boolean).map((x) => t(x)).join(" ");
  try {
    const [settings, shelf] = await Promise.all([getSettings(), getShelf()]);
    const store = t(settings.storeName);
    const video = typeof p === "string" && typeof v === "string" ? SHARE_VIDEOS[`${p}-${v}`] : undefined;
    // a shared video link shows that video's picture and title, not the product's
    if (video) return { ...make(`${t(video.title)} | ${store}`, `${t("شاهد الفيديو على الموقع.")} ${cash}`, `/?p=${p}`, [{ url: `/share/video-${p}-${v}.jpg`, width: 1200, height: 630, alt: t(video.title) }]) };
    if (p === "salad") {
      const x = await getProduct();
      return make(`${t(x.name)} | ${store}`, `${text(x.subheadline, x.keyBenefit)} ${cash}`, "/?p=salad", ["/og.jpg"]);
    }
    if (p === "rack") {
      const x = await getRack();
      return make(`${t(x.name)} | ${store}`, `${text(x.intro)} ${cash}`, "/?p=rack", ["/og-rack.jpg"]);
    }
    const x = typeof p === "string" ? (await getCustomProducts()).find((i) => i.id === p && i.enabled) : undefined;
    if (x) {
      const img = Object.hasOwn(SHARE_IMAGES, x.id) ? [{ url: SHARE_IMAGES[x.id], width: 1200, height: 630, alt: t(x.name) }] : x.images[0] ? [{ url: mediaUrl(x.images[0].full), width: x.images[0].w, height: x.images[0].h, alt: t(x.name) }] : og?.images;
      return make(`${t(x.name)} | ${store}`, `${text(x.intro)} ${cash}`, `/?p=${x.id}`, img);
    }
    const c = typeof cat === "string" ? shelf.cats.find((i) => i.id === cat) : undefined;
    const home = [{ url: "/og-home.jpg", width: 1200, height: 630, alt: t("برو ماكس") }];
    if (c) return make(`${t(c.name)} | ${t("برو ماكس")}`, `${t("كل منتجات {0} من برو ماكس.", c.name)} ${cash}`, `/?cat=${c.id}`, home);
    // the home link shows the store logo, not one product
    return make(`${t("برو ماكس")}${lang === "en" ? "" : " Pro Max"} | ${t("أجهزة المطبخ والبيت")}`, `${t("أجهزة للمطبخ والتنظيف والغسيل، مع توصيل للداخل والضفة.")} ${cash}`, "/", home);
  } catch {
    return { title: t("برو ماكس") };
  }
}

const photosOf = (list: ProductImage[]): Photo[] => list.map((i) => ({ full: mediaUrl(i.full), thumb: mediaUrl(i.thumb), w: i.w, h: i.h }));

/** Short names under the round tabs of the main products; the others show their full name. */
const TAB_LABEL: Record<string, string> = { [VACUUM_ID]: "المكنسة", [FRYER_ID]: "المقلى", [JUICER_ID]: "العصارة", [COOKER_ID]: "الغاز", [MINCER_ID]: "المفرمة" };

/** The person's own product videos (?p=<product>&v=<n> opens one). */
const VIDEOS: Record<string, Video[]> = {
  salad: [
    { n: 1, title: "طريقة تركيب واستخدام قطاعة السلطات", src: "/product/video/how-to-use.mp4", poster: "/product/video/how-to-use-poster.webp", w: 720, h: 1280 },
    { n: 2, title: "مثال: تحضير سلطة", src: "/product/video/salad-example.mp4", poster: "/product/video/salad-example-poster.webp", w: 464, h: 832 },
  ],
  rack: [{ n: 1, title: "منشر الغسيل الكهربائي", src: "/product/rack/video.mp4", poster: "/product/rack/video-poster.webp", w: 464, h: 832 }],
  [VACUUM_ID]: [{ n: 1, title: "المكنسة على الطبيعة", src: "/product/vacuum/video.mp4", poster: "/product/vacuum/video-poster.webp", w: 352, h: 624 }],
};

/** «2500 واط», «18 برنامج»… taken out of the texts and shown big, so the customer gets it at a glance. */
const FACT = /(\d+(?:[.,]\d+)?(?:\s*(?:إلى|-|–)\s*\d+)?)\s*(واط|برنامجاً|برنامج|برامج|كيلوغرام|كيلو|لتر|سرعات|رؤوس|عيون|في 1|%)/;
function factsOf(lines: string[]) {
  const out: { n: string; unit: string }[] = [];
  for (const line of lines) {
    const m = line.match(FACT);
    if (m && !out.some((x) => x.unit === m[2])) out.push({ n: m[1].replace(/\s*(إلى|-|–)\s*/, "–"), unit: m[2] });
    if (out.length === 3) break;
  }
  return out;
}

export default async function Home({ searchParams }: { searchParams: Query }) {
  const [{ p: requestedProduct, cat: requestedCat, season: requestedSeason, offers: requestedOffers }, vapidKey, { t, td, lang, locale }] = await Promise.all([searchParams, vapidPublicKey().catch(() => ""), getI18n()]);
  const formatMoney = (cents: number, currency: string) => money(cents, currency, locale);
  let product = { ...DEFAULT_PRODUCT, saleEnds: 0 };
  let settings = DEFAULT_SETTINGS;
  let offers: Offer[] = [];
  let rack = { ...DEFAULT_RACK, saleEnds: 0 };
  let bundle = DEFAULT_BUNDLE;
  let extras: (CustomProduct & { saleEnds: number })[] = [];
  let shelf: Shelf = DEFAULT_SHELF;
  let holiday: HolidayKind | null = null;
  let onHoliday = new Set<string>();
  let dbError = false;
  // ?offers=christmas|newyear: the developer and the owner see a holiday's prices before switching it on
  const manager = isHoliday(requestedOffers) ? await currentStaff().catch(() => null) : null;
  const previewed = isHoliday(requestedOffers) && manager && can(manager, "products.manage") ? requestedOffers : null;
  try {
    [{ product, rack, extras, holiday, onHoliday }, settings, offers, bundle, shelf] = await Promise.all([getStoreProducts(0, previewed), getSettings().then(storefrontCheckoutSettings), getOffers(), getBundle(), getShelf().catch(() => DEFAULT_SHELF)]);
    // product texts without emojis; features get line icons instead (person 2026-12-09)
    [product, offers, rack, bundle, extras] = [noEmojiDeep(product), noEmojiDeep(offers), noEmojiDeep(rack), noEmojiDeep(bundle), noEmojiDeep(extras)];
  } catch (err) {
    console.error("storefront: could not load content:", (err as Error)?.message ?? err);
    dbError = true;
  }

  // «وضع الأعياد»; ?season=christmas|newyear shows a look before it is switched on (the link in the admin)
  const seen = requestedSeason === "christmas" || requestedSeason === "newyear" ? requestedSeason : null;
  const season = seasonNow(seen ? { ...DEFAULT_SEASON, mode: seen, until: seasonEnd(seen) } : await getSeason().catch(() => DEFAULT_SEASON));

  const saladPhotos = product.images.length ? product.images : SALAD_PHOTOS;
  const rackPhotos = rack.images.length ? rack.images : RACK_PHOTOS;
  const SALAD_PIC = photoPic(saladPhotos[0]);
  const RACK_PIC = photoPic(rackPhotos[0]);
  // the salad maker's photo in each colour; the first colour is its main photo
  const colorPic = (key: string) => (key === product.colors[0]?.key ? { src: SALAD_PIC.full, w: SALAD_PIC.w, h: SALAD_PIC.h } : { src: `/product/${key}-1122.webp`, w: 1122, h: 1402 });

  // «الأكثر مبيعاً»: the product with the most real orders this week (person 2026-12-17)
  // products the warehouse has none left of leave the banner by themselves (person 2026-12-23)
  const [hot, empty] = dbError ? ["", new Set<string>()] : await Promise.all([bestSellerKey().catch(() => ""), emptyKeys().catch(() => new Set<string>())]);
  const saladOpen = !dbError && orderingOpen(product, settings);
  const rackOpen = !dbError && rackOrderable(rack, settings);
  const showRack = !dbError && rack.enabled;
  const showSalad = dbError || product.enabled;
  // old price, struck through, and how much is saved; "" when the admin left it empty
  const discount = (was: number | undefined, now: number) => {
    const old = oldPrice(was ?? 0, now);
    return old && settings.currencyCode
      ? { was: formatMoney(toCents(old), settings.currencyCode), save: formatMoney(toCents(old) - toCents(now), settings.currencyCode), off: percentOff(old, now) }
      : { was: "", save: "", off: 0 };
  };
  const endMs = (o: { endsAt: string; endsTime: string }) => (o.endsAt ? offerEndMs(o) : 0);
  // products added from the admin that are shown on the store (need a name and a photo)
  const shownExtras = dbError ? [] : extras.filter((x) => x.enabled && x.name.trim() && (x.images.length || x.cut));
  const extraViews = shownExtras.map((x) => ({
    x,
    pic: productPic(x),
    open: customOrderable(x, settings),
    price: x.price > 0 && settings.currencyCode ? formatMoney(toCents(x.price), settings.currencyCode) : "",
    ...discount(x.compareAtPrice, x.price),
  }));
  // the order form is open when any product can be ordered
  const open = saladOpen || rackOpen || extraViews.some((v) => v.open);
  // rack + salad maker together, only when both can be ordered
  const bundleView: BundleView | null =
    saladOpen && rackOpen && bundleLive(bundle)
      ? {
          // one name for the salad maker across the store
          title: bundle.title.replace("ماكنة السلطة", "قطاعة السلطات"),
          priceCents: toCents(bundle.price),
          includesDelivery: true,
          wasCents: toCents(oldPrice(bundle.was, bundle.price)),
          badge: bundle.badge,
          endsAt: endMs(bundle),
          imgs: [RACK_PIC.src, SALAD_PIC.src],
        }
      : null;
  const rackPrice = rack.price > 0 && settings.currencyCode ? formatMoney(toCents(rack.price), settings.currencyCode) : "";
  const rackOff = discount(rack.compareAtPrice, rack.price);
  const priceSet = product.price > 0 && settings.currencyCode;
  // the admin can show a different "regular" price in the hero (e.g. price incl. delivery)
  const shownPrice = settings.displayPrice > 0 && !product.saleEnds ? settings.displayPrice : product.price;
  let price = priceSet ? formatMoney(toCents(shownPrice), settings.currencyCode) : "";
  let compare =
    priceSet && product.compareAtPrice > shownPrice
      ? formatMoney(toCents(product.compareAtPrice), settings.currencyCode)
      : "";
  const zones = DELIVERY_ZONES.filter((z) => z.key === "inside" || settings.westBankEnabled).map((z) => ({ key: z.key, label: z.label, feeCents: zoneFee(settings, z.key) }));
  const offerViews: OfferView[] = saladOpen
    ? liveOffers(offers).map((o) => ({
        id: o.id,
        title: o.title,
        quantity: o.quantity,
        priceCents: toCents(o.price),
        includesDelivery: true,
        badge: o.badge,
        theme: o.theme,
        endsAt: endMs(o),
        wasCents: toCents(oldPrice(o.was, o.price)),
      }))
    : [];
  // when an offer is on, the salad maker hero shows the offer price only
  const heroOffer = offerViews[0];
  if (heroOffer) {
    price = formatMoney(heroOffer.priceCents, settings.currencyCode);
    compare = "";
  }
  // the salad maker's old price: the offer's own while one is on, else the product's
  const saladOff = heroOffer ? discount(heroOffer.wasCents / 100, heroOffer.priceCents / 100) : compare ? discount(product.compareAtPrice, shownPrice) : { was: "", save: "", off: 0 };

  const saladEnds = heroOffer ? heroOffer.endsAt : product.saleEnds;

  const phone = settings.supportPhone.trim();
  const whatsapp = settings.whatsappNumber.replace(/[^\d]/g, "");
  const accent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : DEFAULT_SETTINGS.accentColor;

  const now = Date.now();
  // «عروض الأعياد»: the products on a holiday price carry its name (the salad maker's own offer wins over it)
  const holidayTag = holiday === "christmas" ? t("عرض الكريسماس") : holiday ? t("عرض سنة جديدة {0}", holidayYear(holiday, now)) : "";
  const holidayTitle = holiday === "christmas" ? t("عروض الكريسماس") : holiday ? t("عروض سنة جديدة {0}", holidayYear(holiday, now)) : "";
  const isHolidayPrice = (key: string) => onHoliday.has(key) && !(key === "salad" && heroOffer);
  const card = (key: string, x: { name: string; line: string }, pic: ReturnType<typeof photoPic>) => ({
    key,
    ...x,
    img: pic.src,
    full: pic.full,
    imageSize: [pic.w, pic.h] as const,
    cut: pic.cut,
    cat: shelfCat(shelf, key),
    banner: !shelf.banner.off && !shelf.noBanner.includes(key) && !empty.has(key),
    bannerAt: bannerPlace(shelf, key),
    bannerPic: shelf.banner.img[key] ? photoPic(shelf.banner.img[key]) : null,
    phrase: shelf.phrase[key] || BANNER_PHRASE[key] || x.name,
    hot: key === hot,
    holiday: isHolidayPrice(key),
  });
  // the home page: every product as a card, in the admin's own order (person 2026-12-22)
  const arItems: Omit<CatalogItem, "find">[] = shelfSort<Omit<CatalogItem, "find">>(
    [
      ...(dbError || !showSalad
        ? []
        : [{ ...card("salad", { name: product.name, line: product.subheadline }, SALAD_PIC), price, amount: heroOffer ? heroOffer.priceCents / 100 : priceSet ? shownPrice : 0, badge: isHolidayPrice("salad") ? holidayTag : LIMITED_OFFER, free: true, open: saladOpen, soldOut: product.availability === "sold_out", color: product.colors.find((c) => c.available)?.key ?? "", max: product.maxPerOrder, direct: !!heroOffer, was: saladOff.was, off: saladOff.off, save: saladOff.save, endsAt: saladEnds }]),
      ...(showRack ? [{ ...card("rack", { name: rack.name, line: rack.intro }, RACK_PIC), price: rackPrice, amount: rack.price, badge: isHolidayPrice("rack") ? holidayTag : rack.badge, free: true, open: rackOpen, soldOut: rack.availability === "sold_out", color: "", max: rack.maxPerOrder, was: rackOff.was, off: rackOff.off, save: rackOff.save, endsAt: rack.saleEnds }] : []),
      ...extraViews.map((v) => ({ ...card(v.x.id, { name: v.x.name, line: v.x.intro }, v.pic), price: v.price, amount: v.x.price, badge: isHolidayPrice(v.x.id) ? holidayTag : v.x.badge, free: v.x.includesDelivery, open: v.open, soldOut: v.x.availability === "sold_out", color: "", max: v.x.maxPerOrder, was: v.was, off: v.off, save: v.save, endsAt: v.x.saleEnds, isNew: isNewProduct(v.x, now) })),
    ],
    shelf,
  );
  // the search finds a product by its Arabic name in every language
  const catalogItems: CatalogItem[] = arItems.map((i) => ({ ...td(i), find: lang === "ar" ? "" : `${i.name} ${i.line}` }));
  // one simple page per product, all built the same way
  const feats = (list: string[]) => list.map((text) => ({ icon: iconFor(text), text }));
  const productViews: ProductView[] = td(
    shelfSort<ProductView>(
      [
        ...(showSalad
          ? [{
              key: "salad", name: product.name, tab: t("قطاعة السلطات"), intro: product.keyBenefit || product.subheadline, price, was: saladOff.was, save: saladOff.save, endsAt: saladEnds, badge: isHolidayPrice("salad") ? holidayTag : LIMITED_OFFER, hot: hot === "salad", isNew: false, soldOut: product.availability === "sold_out", open: saladOpen && !heroOffer, max: product.maxPerOrder,
              pic: SALAD_PIC, photos: photosOf(saladPhotos), videos: VIDEOS.salad, features: feats(product.benefits), facts: factsOf([...product.benefits, product.headline]), warranty: product.warranty,
              colors: product.colors.map((c) => ({ key: c.key, label: c.label, available: c.available, ...colorPic(c.key) })),
              offers: offerViews, bundle: bundleView, faqs: product.faqs,
            }]
          : []),
        ...(showRack
          ? [{
              key: "rack", name: rack.name, tab: t("منشر الغسيل"), intro: rack.intro, price: rackPrice, was: rackOff.was, save: rackOff.save, endsAt: rack.saleEnds, badge: isHolidayPrice("rack") ? holidayTag : rack.badge || LIMITED_OFFER, hot: hot === "rack", isNew: false, soldOut: rack.availability === "sold_out", open: rackOpen, max: rack.maxPerOrder,
              pic: RACK_PIC, photos: photosOf(rackPhotos), videos: VIDEOS.rack, features: feats(rack.features), facts: factsOf([...rack.features, rack.intro]), warranty: rack.warranty,
              colors: [], offers: [], bundle: bundleView, faqs: [],
            }]
          : []),
        ...extraViews.map((v) => ({
          key: v.x.id, name: v.x.name, tab: TAB_LABEL[v.x.id] ?? v.x.name, intro: v.x.intro, price: v.price, was: v.was, save: v.save, endsAt: v.x.saleEnds, badge: isHolidayPrice(v.x.id) ? holidayTag : v.x.badge || LIMITED_OFFER, hot: hot === v.x.id, isNew: isNewProduct(v.x, now), soldOut: v.x.availability === "sold_out", open: v.open, max: v.x.maxPerOrder,
          pic: v.pic, photos: photosOf(v.x.images), videos: VIDEOS[v.x.id] ?? [], features: feats(v.x.features), facts: factsOf([...v.x.features, v.x.intro, v.x.name]), warranty: v.x.warranty ?? "",
          colors: [], offers: [], bundle: null, faqs: [],
        })),
      ],
      shelf,
    ),
  );
  // «عروض اليوم» on the home page: the salad maker offers and the rack + salad bundle
  const saladPics = product.colors.map((c) => colorPic(c.key));
  const offerOff = (o: { priceCents: number; wasCents: number }) => {
    const { was, save } = discount(o.wasCents / 100, o.priceCents / 100);
    return { was, save };
  };
  const deals: DealView[] = td([
    ...(bundleView
      ? [{ key: "bundle", kind: "bundle" as const, title: bundleView.title, price: formatMoney(bundleView.priceCents, settings.currencyCode), ...offerOff(bundleView), badge: bundleView.badge, scene: bundle.theme === "christmas" ? offerScene("bundle") : null, imgs: [RACK_PIC, SALAD_PIC].map(({ src, w, h }) => ({ src, w, h })), endsAt: bundleView.endsAt }]
      : []),
    ...offerViews.map((o) => ({ key: o.id, kind: "offer" as const, title: o.title, price: formatMoney(o.priceCents, settings.currencyCode), ...offerOff(o), badge: o.badge, scene: o.theme === "christmas" ? offerScene("offer", o.quantity) : null, imgs: saladPics.slice(0, Math.min(Math.max(o.quantity, 1), 2)), endsAt: o.endsAt })),
  ]);
  const cats = td(shelf.cats);
  const openCat = typeof requestedCat === "string" && catalogItems.some((i) => i.cat === requestedCat) ? requestedCat : "";
  const pr = shelf.promo;
  const promo: PromoView | null = pr.on && pr.img ? td({ img: mediaUrl(pr.img.full), w: pr.img.w, h: pr.img.h, title: pr.title, line: pr.line, to: pr.to.startsWith("cat:") || catalogItems.some((i) => i.key === pr.to) ? pr.to : "" }) : null;
  const requestedView = typeof requestedProduct === "string" ? requestedProduct : "";
  const validProductViews = new Set(productViews.map((v) => v.key));
  const initialView = validProductViews.has(requestedView) ? requestedView : catalogItems.length ? "home" : (productViews[0]?.key ?? "");
  const saladOwn = discount(product.compareAtPrice, product.price);
  // «سلتي»: what the cart needs to price each product on the phone (same rule as the server)
  const cartInfo: CartInfo = td({
    currency: settings.currencyCode,
    insideCents: toCents(settings.deliveryFee),
    zoneFeeCents: zones[0]?.feeCents ?? 0,
    freeFromCents: toCents(settings.freeDeliveryFrom),
    products: {
      ...(showRack ? { rack: { name: rack.name, img: RACK_PIC.src, cut: false, priceCents: toCents(rack.price), was: rackOff.was, wasCents: toCents(rackOff.was ? rack.compareAtPrice : 0), incl: true, inclAll: true, max: rack.maxPerOrder, orderable: rackOpen, colors: [] } } : {}),
      ...(dbError || !showSalad ? {} : { salad: { name: product.name, img: SALAD_PIC.src, cut: false, priceCents: toCents(product.price), was: saladOwn.was, wasCents: toCents(saladOwn.was ? product.compareAtPrice : 0), incl: true, inclAll: true, max: product.maxPerOrder, orderable: saladOpen, colors: product.colors.filter((c) => c.available).map((c) => ({ key: c.key, label: c.label })) } }),
      ...Object.fromEntries(extraViews.map((v) => [v.x.id, { name: v.x.name, img: v.pic.src, cut: v.pic.cut, priceCents: toCents(v.x.price), was: v.was, wasCents: toCents(v.was ? (v.x.compareAtPrice ?? 0) : 0), incl: true, inclAll: true, max: v.x.maxPerOrder, orderable: v.open, colors: [] }])),
    },
  });

  // what Google shows under a result: the product's name, photo, price and whether it is in stock
  const abs = (u: string) => (u.startsWith("/") ? SITE_URL + u : u);
  const offerLd = (i: CatalogItem) => ({
    "@type": "Offer",
    url: SITE_URL + langHref(`/?p=${i.key}`, lang),
    price: i.amount,
    priceCurrency: settings.currencyCode,
    availability: `https://schema.org/${i.soldOut ? "OutOfStock" : "InStock"}`,
    itemCondition: "https://schema.org/NewCondition",
  });
  const shownItem = catalogItems.find((i) => i.key === initialView);
  const shownView = productViews.find((v) => v.key === initialView);
  const jsonLd = shownItem && shownView
    ? [
        {
          "@context": "https://schema.org",
          "@type": "Product",
          name: shownItem.name,
          description: [shownView.intro, ...shownView.features.map((f) => f.text)].map((x) => x.trim().replace(/[.。]+$/, "")).filter(Boolean).join(". "),
          image: [shownView.pic.full, ...shownView.photos.map((x) => x.full)].filter((x, i, all) => x && all.indexOf(x) === i).map(abs),
          brand: { "@type": "Brand", name: t("برو ماكس") },
          ...(shownItem.amount ? { offers: offerLd(shownItem) } : {}),
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: t("برو ماكس"), item: SITE_URL + langHref("/", lang) },
            ...cats.filter((c) => c.id === shownItem.cat).map((c) => ({ "@type": "ListItem", position: 2, name: c.name, item: SITE_URL + langHref(`/?cat=${c.id}`, lang) })),
            { "@type": "ListItem", position: shownItem.cat ? 3 : 2, name: shownItem.name },
          ],
        },
      ]
    : [
        { "@context": "https://schema.org", "@type": "OnlineStore", name: t(settings.storeName), alternateName: ["برو ماكس", "פרו מקס", "Pro Max"], url: SITE_URL, logo: `${SITE_URL}/icon-512.png`, image: `${SITE_URL}/og-home.jpg`, sameAs: ["https://www.instagram.com/p.max.co00/"], ...(phone ? { telephone: phone } : {}) },
        { "@context": "https://schema.org", "@type": "WebSite", name: t(settings.storeName), alternateName: ["برو ماكس", "פרו מקס", "Pro Max"], url: `${SITE_URL}/` },
        { "@context": "https://schema.org", "@type": "ItemList", itemListElement: catalogItems.map((i, k) => ({ "@type": "ListItem", position: k + 1, url: SITE_URL + langHref(`/?p=${i.key}`, lang), name: i.name })) },
      ];

  return (
    <div style={{ ["--accent" as string]: accent }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <a className="skip" href="#order">
        {t("انتقل إلى نموذج الطلب")}
      </a>
      <RevealController />

      {settings.announcement && <div className="announce">{t(settings.announcement)}</div>}

      <header className="topbar topbar-app">
        <div className="tb-side tb-start">
          <LangSwitch>
            <ThemeSwitch row />
          </LangSwitch>
          <ThemeSwitch />
          <MyOrdersLink />
          {phone && (
            <a className="topbar-phone" href={`tel:${phone}`}>
              <PhoneIcon />
              <span dir="ltr">{phone}</span>
            </a>
          )}
        </div>
        <Wordmark season={season} />
        <div className="tb-side tb-end">
          <TopCart />
          <a className="btn btn-small btn-primary tb-order" href="#order">
            {t("اطلب الآن")}
          </a>
        </div>
        {season && <SeasonLights kind={season.kind} />}
      </header>
      <WelcomeBack />
      <AppBar />
      <CartLayer info={cartInfo} />

      <main id="top">
        {previewed && (
          <p className="hp-note" role="status">
            {t("معاينة لك فقط: الزبائن لا يرون هذه الأسعار، والطلب يُحسب بالسعر الحالي.")}
          </p>
        )}
        <ProductPages initial={initialView} products={productViews} currency={settings.currencyCode} anyOpen={open} home={catalogItems.length ? <Catalog items={catalogItems} deals={deals} cats={cats} promo={promo} season={season} holiday={holidayTitle} cat={openCat} /> : undefined} />

        {/* Order */}
        <div className="order-bg" data-close-sheet aria-hidden />
        <section className="order" id="order" aria-labelledby="order-title" role="dialog">
          <div className="order-head">
            <span className="oh-grip" aria-hidden />
            <div>
              <h2 id="order-title" tabIndex={-1}>{t("أكمل طلبك")}</h2>
              <p className="oh-points">
                <CashIcon />{" "}{t("الدفع عند الاستلام")}{" "}<span aria-hidden>·</span> <CallIcon /> {whatsapp.length >= 8 ? t("أكّد طلبك عبر واتساب") : t("نتصل لتأكيد الطلب")}
              </p>
            </div>
            <button type="button" className="oh-close" data-close-sheet aria-label={t("إغلاق")}>
              ×
            </button>
          </div>
          <div className="order-card">
            {dbError ? (
              <div className="order-closed" role="alert">
                <h3>{t("تعذّر تحميل نموذج الطلب")}</h3>
                <p>{t("حدّث الصفحة بعد قليل")}{phone ? <>{" "}{t("أو اتصل بنا على")}{" "}<a href={`tel:${phone}`} dir="ltr">{phone}</a></> : ""}.</p>
              </div>
            ) : (
              <OrderForm
                idempotencyKey={randomUUID()}
                open={open}
                unitCents={toCents(product.price)}
                currency={settings.currencyCode}
                zones={td(zones)}
                freeDeliveryFromCents={toCents(settings.freeDeliveryFrom)}
                maxPerOrder={product.maxPerOrder}
                colors={td(product.colors)}
                supportPhone={phone}
                deliveryEstimate={t(settings.deliveryEstimate)}
                offers={td(offerViews)}
                pickOrder={catalogItems.map((c) => c.key)}
                saladShown={showSalad}
                saladOpen={saladOpen}
                saladWas={saladOff.was}
                rack={showRack ? { name: t(rack.name), priceCents: toCents(rack.price), extraCents: rackExtraUnitCents(rack, settings), maxPerOrder: rack.maxPerOrder, orderable: rackOpen, includesDelivery: true, was: rackOff.was } : null}
                whatsappCheckout={settings.whatsappCheckout && whatsapp.length >= 8}
                vapidKey={vapidKey}
                cart={cartInfo}
                bundle={bundleView ? { title: t(bundleView.title), badge: t(bundleView.badge), scene: bundle.theme === "christmas" ? offerScene("bundle").src : null, priceCents: bundleView.priceCents, wasCents: bundleView.wasCents, includesDelivery: bundleView.includesDelivery } : null}
                extras={extraViews.map((v) => ({
                  id: v.x.id,
                  name: t(v.x.name),
                  img: v.pic.src,
                  cut: v.pic.cut,
                  priceCents: toCents(v.x.price),
                  extraCents: customExtraUnitCents(v.x, settings),
                  maxPerOrder: v.x.maxPerOrder,
                  orderable: v.open,
                  includesDelivery: true,
                  was: v.was,
                }))}
              />
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="ft-brand">
          <img src="/icon-192.png" alt="" width={40} height={40} className="ft-logo" />
          <div>
            <strong>{t(settings.storeName)}</strong>
          </div>
        </div>
        <nav className="ft-links" aria-label={t("روابط")}>
          <a href="/track">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" />
            </svg>
            {t("تتبّع طلبك")}
          </a>
          <a
            className="footer-ig"
            href="https://www.instagram.com/p.max.co00/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("تابعنا على إنستغرام @p.max.co00")}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
            <span dir="ltr">@p.max.co00</span>
          </a>
          {hasPolicies(settings) && <a href="/policies">{t("التوصيل والإرجاع والكفالة")}</a>}
        </nav>
        <LangRow />
        <div className="ft-bottom" dir="ltr">
          <span>© {new Date().getFullYear()} <bdi>{t(settings.storeName)}</bdi></span>
          <span aria-hidden="true">·</span>
          <span className="footer-credit">
            Built by{" "}
            <a href="https://www.instagram.com/mahdi_qaddah/" target="_blank" rel="noopener noreferrer">
              @mahdi_qaddah
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
