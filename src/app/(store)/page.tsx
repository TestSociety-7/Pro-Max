import type { Metadata, ResolvingMetadata } from "next";
import { randomUUID } from "node:crypto";
import { noEmojiDeep } from "@/lib/noemoji";
import { getBundle, getCustomProducts, getOffers, getProduct, getRack, getSettings } from "@/lib/db";
import { COOKER_ID, MINCER_ID, HOB_ID, CUT_PHOTOS, FRYER_ID, JUICER_ID, VACUUM_ID, customExtraUnitCents, customOrderable, mediaUrl, type CustomProduct, bundleLive, DEFAULT_BUNDLE, DEFAULT_PRODUCT, DEFAULT_RACK, DEFAULT_SETTINGS, rackExtraUnitCents, rackOrderable, DELIVERY_ZONES, formatMoney, liveOffers, offerEndMs, type Offer, orderingOpen, toCents, zoneFee, checkoutUsesWhatsapp, storefrontCheckoutSettings, oldPrice, percentOff } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { bestSellerKey } from "@/lib/stock";
import { MyOrdersLink, WelcomeBack } from "./CustomerApp";
import { AppBar, Catalog, type CatalogItem } from "./catalog";
import type { DealView } from "./deals";
import { AddToCart, CartLayer, SaladAddToCart, TopCart, type CartInfo } from "./cartui";
import { OrderForm } from "./OrderForm";
import { RevealController, StickyOrder } from "./client";
import { ZoomStage } from "./ZoomStage";
import { PriceDrop } from "./PriceDrop";
import { ProductStage } from "./stage/ProductStage";
import { CookerHeat, HobFlame, MincerGrind, FryerCook, JuicerPress, RackUnfold, SaladCut, VacuumClean } from "./stage/ScrollScenes";
import { BundleSection, OffersSection, type BundleView, type OfferView } from "./offers";
import { ProductPages, RackSection, RackTurntable, ShareButton, VideoShareButton, type RackView } from "./rack";
import { ExtraSection, PhotoStage, type ExtraPhoto } from "./extra";
import { CallIcon, CashIcon, FlameIcon, PhoneIcon } from "./icons";


const LIMITED_OFFER = "عرض لفترة محدودة";
const CUT_SIZE: Record<string, [number, number]> = {
  [VACUUM_ID]: [177, 700],
  [FRYER_ID]: [599, 660],
  [JUICER_ID]: [334, 656],
  [COOKER_ID]: [803, 491],
  [MINCER_ID]: [630, 402],
  [HOB_ID]: [700, 434],
};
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

/** Each product link carries its own title and photo for messaging apps. */
export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { p, v } = await searchParams;
  // a shared video link shows that video's picture and title, not the product's
  const video = typeof p === "string" && typeof v === "string" ? SHARE_VIDEOS[`${p}-${v}`] : undefined;
  if (video) {
    const og = (await parent).openGraph;
    let storeName = DEFAULT_SETTINGS.storeName;
    try {
      ({ storeName } = await getSettings());
    } catch {}
    const title = `${video.title} | ${storeName}`;
    const description = "شاهد الفيديو على الموقع. الدفع عند الاستلام.";
    return { title, description, openGraph: { ...og, title, description, url: `/?p=${p}&v=${v}`, images: [{ url: `/share/video-${p}-${v}.jpg`, width: 1200, height: 630, alt: video.title }] } };
  }
  if (p === undefined || p === "home") {
    // the home link (all products) shows the store logo, not one product
    const og = (await parent).openGraph;
    const title = "برو ماكس";
    const description = "الدفع عند الاستلام.";
    return { title, description, openGraph: { ...og, title, description, url: "/", images: [{ url: "/og-home.jpg", width: 1200, height: 630, alt: "برو ماكس" }] } };
  }
  if (typeof p === "string" && (Object.hasOwn(SHARE_IMAGES, p) || /^p[a-z0-9]{2,23}$/.test(p))) {
    // a product added from the admin: its own name and main photo
    try {
      const [list, { storeName }] = await Promise.all([getCustomProducts(), getSettings()]);
      const x = list.find((i) => i.id === p && i.enabled);
      if (!x) return {};
      const og = (await parent).openGraph;
      const title = `${x.name} | ${storeName}`;
      const description = [x.intro, "الدفع عند الاستلام."].filter(Boolean).join(" ");
      return { title, description, openGraph: { ...og, title, description, url: `/?p=${x.id}`, images: Object.hasOwn(SHARE_IMAGES, p) ? [{ url: SHARE_IMAGES[p], width: 1200, height: 630, alt: x.name }] : x.images[0] ? [{ url: mediaUrl(x.images[0].full), width: x.images[0].w, height: x.images[0].h, alt: x.name }] : og?.images } };
    } catch {
      return {};
    }
  }
  if (p !== "rack") return {}; // salad maker keeps the store's default preview (/og.jpg)
  const og = (await parent).openGraph;
  let rack = DEFAULT_RACK;
  let storeName = DEFAULT_SETTINGS.storeName;
  try {
    [rack, { storeName }] = await Promise.all([getRack(), getSettings()]);
  } catch {}
  const title = `${rack.name} | ${storeName}`;
  const description = [rack.intro, "الدفع عند الاستلام."].filter(Boolean).join(" ");
  return { title, description, openGraph: { ...og, title, description, url: "/?p=rack", images: ["/og-rack.jpg"] } };
}

/** The struck "was" price over the current one (person 2026-12-17): «350 ₪» crossed out + «وفّر 100 ₪». */
/** «الأكثر طلباً»: shown on the product with the most real orders this week. */
function HotTag() {
  return (
    <small className="price-label hot-tag">
      <FlameIcon /> الأكثر طلباً
    </small>
  );
}

function WasPrice({ was, save }: { was: string; save: string }) {
  if (!was) return null;
  return (
    <span className="price-was">
      <s aria-label={`السعر قبل الخصم ${was}`}>{was}</s>
      <em>وفّر {save}</em>
    </span>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const [{ p: requestedProduct }, vapidKey] = await Promise.all([searchParams, vapidPublicKey().catch(() => "")]);
  let product = DEFAULT_PRODUCT;
  let settings = DEFAULT_SETTINGS;
  let offers: Offer[] = [];
  let rack = DEFAULT_RACK;
  let bundle = DEFAULT_BUNDLE;
  let extras: CustomProduct[] = [];
  let dbError = false;
  try {
    [product, settings, offers, rack, bundle, extras] = await Promise.all([getProduct(), getSettings().then(storefrontCheckoutSettings), getOffers(), getRack(), getBundle(), getCustomProducts().catch(() => [])]);
    // product texts without emojis; features get line icons instead (person 2026-12-09)
    [product, offers, rack, bundle, extras] = [noEmojiDeep(product), noEmojiDeep(offers), noEmojiDeep(rack), noEmojiDeep(bundle), noEmojiDeep(extras)];
  } catch (err) {
    console.error("storefront: could not load content:", (err as Error)?.message ?? err);
    dbError = true;
  }

  // «الأكثر طلباً»: the product with the most real orders this week (person 2026-12-17)
  const hot = dbError ? "" : await bestSellerKey().catch(() => "");
  const saladOpen = !dbError && orderingOpen(product, settings);
  const rackOpen = !dbError && rackOrderable(rack, settings);
  const showRack = !dbError && rack.enabled;
  // old price, struck through, and how much is saved; "" when the admin left it empty
  const discount = (was: number | undefined, now: number) => {
    const old = oldPrice(was ?? 0, now);
    return old && settings.currencyCode
      ? { was: formatMoney(toCents(old), settings.currencyCode), save: formatMoney(toCents(old) - toCents(now), settings.currencyCode), off: percentOff(old, now) }
      : { was: "", save: "", off: 0 };
  };
  // products added from the admin that are shown on the store (need a name and a photo)
  const shownExtras = dbError ? [] : extras.filter((x) => x.enabled && x.name.trim() && x.images.length);
  const extraViews = shownExtras.map((x) => {
    const photos: ExtraPhoto[] = x.images.map((i) => ({ full: mediaUrl(i.full), thumb: mediaUrl(i.thumb), w: i.w, h: i.h }));
    return {
      x,
      photos,
      open: customOrderable(x, settings),
      price: x.price > 0 && settings.currencyCode ? formatMoney(toCents(x.price), settings.currencyCode) : "",
      note: "شامل التوصيل",
      ...discount(x.compareAtPrice, x.price),
    };
  });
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
          badge: bundle.badge,
          endsAt: bundle.endsAt ? offerEndMs(bundle.endsAt) : 0,
          rackName: rack.name,
        }
      : null;
  const rackPrice = rack.price > 0 && settings.currencyCode ? formatMoney(toCents(rack.price), settings.currencyCode) : "";
  const rackOff = discount(rack.compareAtPrice, rack.price);
  const rackView: RackView = {
    name: rack.name,
    priceCents: toCents(rack.price),
    orderable: rackOpen,
    headline: rack.headline,
    intro: rack.intro,
    featuresTitle: rack.featuresTitle,
    features: rack.features,
    outro: rack.outro,
  };
  const priceSet = product.price > 0 && settings.currencyCode;
  // the admin can show a different "regular" price in the hero (e.g. price incl. delivery)
  const shownPrice = settings.displayPrice > 0 ? settings.displayPrice : product.price;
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
        endsAt: o.endsAt ? offerEndMs(o.endsAt) : 0,
        // what the same devices cost at the regular price, delivery inside included
        normalCents: !settings.showOfferDiscount
          ? 0
          : settings.displayPrice > 0
            ? toCents(settings.displayPrice) * o.quantity
            : toCents(product.price) * o.quantity +
              (o.includesDelivery && !settings.priceIncludesDelivery ? toCents(settings.deliveryFee) : 0),
      }))
    : [];
  // when an offer is on, the salad maker hero shows the offer price only
  const heroOffer = offerViews[0];
  let priceLabel = settings.priceLabel.trim();
  if (heroOffer) {
    price = formatMoney(heroOffer.priceCents, settings.currencyCode);
    compare = "";
    priceLabel = "";
  }
  // the salad maker's old price (Admin → المنتج), hidden while an offer is on
  const saladOff = compare ? discount(product.compareAtPrice, shownPrice) : { was: "", save: "", off: 0 };

  const phone = settings.supportPhone.trim();
  const whatsapp = settings.whatsappNumber.replace(/[^\d]/g, "");
  const accent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : DEFAULT_SETTINGS.accentColor;

  const isVac = (id: string) => id === VACUUM_ID;
  const isFry = (id: string) => id === FRYER_ID;
  const isJuice = (id: string) => id === JUICER_ID;
  const isCook = (id: string) => id === COOKER_ID;
  const isMince = (id: string) => id === MINCER_ID;
  const isHob = (id: string) => id === HOB_ID;
  const STAGE_KIND = { [VACUUM_ID]: "vacuum", [FRYER_ID]: "fryer", [JUICER_ID]: "juicer", [COOKER_ID]: "cooker", [MINCER_ID]: "mincer", [HOB_ID]: "hob" } as const;
  const TAB_LABEL: Record<string, string> = { [VACUUM_ID]: "المكنسة", [FRYER_ID]: "المقلى", [JUICER_ID]: "العصارة", [COOKER_ID]: "الغاز", [MINCER_ID]: "المفرمة" };
  // built-ins with a cut-out photo (vacuum, air fryer) come before the rack and the salad maker
  const isCut = (id: string) => !!CUT_PHOTOS[id];
  // the vacuum shows its cut-out photo everywhere, like the salad maker (person 2026-12-07)
  const thumbOf = (v: (typeof extraViews)[number]) => CUT_PHOTOS[v.x.id] ?? v.photos[0].thumb;
  // the home page: every product as a card (person 2026-12-06, many products coming)
  const extraItem = (v: (typeof extraViews)[number]): CatalogItem => ({ key: v.x.id, name: v.x.name, line: v.x.intro, price: v.price, amount: v.x.price, note: "شامل التوصيل", badge: LIMITED_OFFER, img: thumbOf(v), imageSize: isCut(v.x.id) ? CUT_SIZE[v.x.id] : [v.photos[0].w, v.photos[0].h], cut: isCut(v.x.id), open: v.open, soldOut: v.x.availability === "sold_out", color: "", max: v.x.maxPerOrder, was: v.was, off: v.off });
  const catalogItems: CatalogItem[] = ([
    // the salad maker is shown first (person 2026-12-17)
    ...(dbError
      ? []
      : [{ key: "salad", name: product.name, line: product.subheadline, price, amount: heroOffer ? heroOffer.priceCents / 100 : priceSet ? shownPrice : 0, note: "شامل التوصيل", badge: LIMITED_OFFER, img: "/product/cut-black-700.webp", imageSize: [388, 700] as const, cut: true, open: saladOpen, soldOut: product.availability === "sold_out", color: product.colors.find((c) => c.available)?.key ?? "", max: product.maxPerOrder, direct: !!heroOffer, was: saladOff.was, off: saladOff.off }]),
    // then the new vacuum cleaner and the products with a cut-out photo (person 2026-12-07)
    ...extraViews.filter((v) => isCut(v.x.id)).map(extraItem),
    ...(showRack
      ? [{ key: "rack", name: rack.name, line: rack.intro, price: rackPrice, amount: rack.price, note: "شامل التوصيل", badge: LIMITED_OFFER, img: "/product/rack/cut-open-700.webp", imageSize: [700, 449] as const, cut: true, open: rackOpen, soldOut: rack.availability === "sold_out", color: "", max: rack.maxPerOrder, was: rackOff.was, off: rackOff.off }]
      : []),
    ...extraViews.filter((v) => !isCut(v.x.id)).map(extraItem),
  ] as CatalogItem[]).map((it) => (it.key === hot ? { ...it, hot: true } : it));
  // «عروض اليوم» on the home page: the salad maker offers and the rack + salad bundle
  const SALAD_PICS = [
    { src: "/product/cut-black-700.webp", w: 388, h: 700 },
    { src: "/product/cut-beige-700.webp", w: 388, h: 700 },
  ];
  const deals: DealView[] = [
    ...(bundleView
      ? [{ key: "bundle", kind: "bundle" as const, title: bundleView.title, price: formatMoney(bundleView.priceCents, settings.currencyCode), was: "", badge: bundleView.badge, imgs: [{ src: "/product/rack/cut-open-700.webp", w: 700, h: 449 }, SALAD_PICS[0]], endsAt: bundleView.endsAt }]
      : []),
    ...offerViews.map((o) => ({ key: o.id, kind: "offer" as const, title: o.title, price: formatMoney(o.priceCents, settings.currencyCode), was: o.normalCents > o.priceCents ? formatMoney(o.normalCents, settings.currencyCode) : "", badge: o.badge, imgs: SALAD_PICS.slice(0, Math.min(Math.max(o.quantity, 1), 2)), endsAt: o.endsAt })),
  ];
  const requestedView = typeof requestedProduct === "string" ? requestedProduct : "";
  const validProductViews = new Set<string>([
    "salad",
    ...(showRack ? ["rack"] : []),
    ...extraViews.map((v) => v.x.id),
  ]);
  const defaultView = catalogItems.length ? "home" : showRack ? "rack" : "salad";
  const initialView = validProductViews.has(requestedView) ? requestedView : defaultView;
  // «سلتي»: what the cart needs to price each product on the phone (same rule as the server)
  const cartInfo: CartInfo = {
    currency: settings.currencyCode,
    insideCents: toCents(settings.deliveryFee),
    zoneFeeCents: zones[0]?.feeCents ?? 0,
    freeFromCents: toCents(settings.freeDeliveryFrom),
    products: {
      ...(showRack ? { rack: { name: rack.name, img: "/product/rack/cut-open-700.webp", cut: true, priceCents: toCents(rack.price), incl: true, inclAll: true, max: rack.maxPerOrder, orderable: rackOpen, colors: [] } } : {}),
      ...(dbError ? {} : { salad: { name: product.name, img: "/product/cut-black-700.webp", cut: true, priceCents: toCents(product.price), incl: true, inclAll: true, max: product.maxPerOrder, orderable: saladOpen, colors: product.colors.filter((c) => c.available).map((c) => ({ key: c.key, label: c.label })) } }),
      ...Object.fromEntries(extraViews.map((v) => [v.x.id, { name: v.x.name, img: thumbOf(v), cut: isCut(v.x.id), priceCents: toCents(v.x.price), incl: true, inclAll: true, max: v.x.maxPerOrder, orderable: v.open, colors: [] }])),
    },
  };

  return (
    <div style={{ ["--accent" as string]: accent }}>
      <a className="skip" href="#order">
        انتقل إلى نموذج الطلب
      </a>
      <RevealController />

      {settings.announcement && <div className="announce">{settings.announcement}</div>}

      <header className="topbar topbar-app">
        <div className="tb-side tb-start">
          <MyOrdersLink />
          {phone && (
            <a className="topbar-phone" href={`tel:${phone}`}>
              <PhoneIcon />
              <span dir="ltr">{phone}</span>
            </a>
          )}
        </div>
        <a href="/" className="wordmark tb-center" aria-label={settings.storeName}>
          <span className="wordmark-mark" aria-hidden>
            P
          </span>
          <span className="wordmark-ar">برو <span className="wm-max">ماكس</span></span>
        </a>
        <div className="tb-side tb-end">
          <TopCart />
          <a className="btn btn-small btn-primary tb-order" href="#order">
            اطلب الآن
          </a>
        </div>
      </header>
      <WelcomeBack />
      <AppBar />
      <CartLayer info={cartInfo} />

      <main id="top">
        <ProductPages
          home={catalogItems.length ? <Catalog items={catalogItems} deals={deals} /> : undefined}
          initial={initialView}
          tabs={
            showRack || extraViews.length
              ? [
                  { key: "salad", label: "قطاعة السلطات", img: "/product/cut-black-700.webp" },
                  ...extraViews.filter((v) => isCut(v.x.id)).map((v) => ({ key: v.x.id, label: TAB_LABEL[v.x.id] ?? v.x.name, img: thumbOf(v) })),
                  ...(showRack ? [{ key: "rack", label: "منشر الغسيل", img: "/product/rack/cut-open-700.webp" }] : []),
                  ...extraViews.filter((v) => !isCut(v.x.id)).map((v) => ({ key: v.x.id, label: v.x.name, img: v.photos[0].thumb, photo: true })),
                ]
              : []
          }
          extra={Object.fromEntries(
            extraViews.map((v) => [
              v.x.id,
              <>
                <section className={isVac(v.x.id) ? "hero hero-vacuum" : isFry(v.x.id) ? "hero hero-vacuum hero-fryer" : isJuice(v.x.id) ? "hero hero-vacuum hero-juicer" : isCook(v.x.id) ? "hero hero-vacuum hero-cooker" : isMince(v.x.id) ? "hero hero-vacuum hero-mincer" : isHob(v.x.id) ? "hero hero-vacuum hero-hob" : "hero hero-rack"} aria-labelledby={`x-hero-${v.x.id}`}>
                  <div className="hero-stage">
                    {isCut(v.x.id) ? (
                      <ProductStage kind={STAGE_KIND[v.x.id as keyof typeof STAGE_KIND]} colors={[]} accent={accent} name={v.x.name} />
                    ) : (
                    <ZoomStage target=".rack-flip">
                      <PhotoStage name={v.x.name} photos={v.photos} eager />
                    </ZoomStage>
                    )}
                  </div>
                  <div className="hero-copy">
                    <p className="eyebrow">
                      <span dir="ltr">{settings.storeName}</span>
                    </p>
                    <h1 id={`x-hero-${v.x.id}`}>{v.x.name}</h1>
                    {v.x.intro && <p className="lede">{v.x.intro}</p>}
                    <div className="price-row">
                      {v.price ? (
                        <span className="price-block">
                          <small className="price-label offer-tag">{LIMITED_OFFER}</small>
                          {hot === v.x.id && <HotTag />}
                          <WasPrice was={v.was} save={v.save} />
                          <span className="price">
                            <PriceDrop text={v.price} was={v.was} />
                            <small className="price-with"> شامل التوصيل</small>
                          </span>
                        </span>
                      ) : (
                        <span className="price price-pending">السعر يُعلن قريباً</span>
                      )}
                      <span className="cod-pill">
                        <CashIcon /> الدفع عند الاستلام
                      </span>
                    </div>
                    <div className="hero-actions" id="hero-cta">
                      <a className="btn btn-primary btn-large" href="#order">
                        اطلب الآن
                      </a>
                      {v.open && <AddToCart k={v.x.id} max={v.x.maxPerOrder} />}
                      <ShareButton item={v.x.id} name={v.x.name} />
                    </div>
                    {v.x.availability === "sold_out" && <p className="stock-note">نفدت الكمية حالياً.</p>}
                  </div>
                </section>
                {isVac(v.x.id) && <VacuumClean accent={accent} />}
                {isFry(v.x.id) && <FryerCook accent={accent} />}
                {isJuice(v.x.id) && <JuicerPress accent={accent} />}
                {isCook(v.x.id) && <CookerHeat accent={accent} />}
                {isMince(v.x.id) && <MincerGrind accent={accent} />}
                {isHob(v.x.id) && <HobFlame accent={accent} />}
                <ExtraSection id={v.x.id} name={v.x.name} features={v.x.features} photos={v.photos} />
                {isVac(v.x.id) && (
                  <section className="gallery salad-videos vac-video" aria-labelledby="vac-video-title">
                    <div className="gallery-copy" data-reveal>
                      <p className="eyebrow">شاهد بالفيديو</p>
                      <h2 id="vac-video-title">المكنسة على الطبيعة.</h2>
                    </div>
                    <div className="sv-grid">
                      <figure className="sv-card" id={`video-${v.x.id}-1`} data-reveal>
                        <video className="sv-video" src="/product/vacuum/video.mp4" poster="/product/vacuum/video-poster.webp" controls playsInline preload="none" width={352} height={624} aria-label={`فيديو ${v.x.name}`} />
                        <VideoShareButton item={v.x.id} n={1} name={`فيديو ${v.x.name}`} />
                      </figure>
                    </div>
                  </section>
                )}
                <StickyOrder was={v.was} price={v.price || "اطلب الآن"} open={open} name={v.x.name} img={v.photos[0] ? thumbOf(v) : ""} />
              </>,
            ]),
          )}
          rack={
            <>
        <section className="hero hero-rack" aria-labelledby="rack-hero-title">
          <div className="hero-stage">
            <ZoomStage target=".rt-product">
              <RackTurntable name={rack.name} />
            </ZoomStage>
          </div>
          <div className="hero-copy">
            <p className="eyebrow">
              <span dir="ltr">{settings.storeName}</span>
            </p>
            <h1 id="rack-hero-title">{rack.name}</h1>
            {rack.intro && <p className="lede">{rack.intro}</p>}
            <div className="price-row">
              {rackPrice ? (
                <span className="price-block">
                  <small className="price-label offer-tag">{LIMITED_OFFER}</small>
                  {hot === "rack" && <HotTag />}
                  <WasPrice was={rackOff.was} save={rackOff.save} />
                  <span className="price">
                    <PriceDrop text={rackPrice} was={rackOff.was} />
                    <small className="price-with"> شامل التوصيل</small>
                  </span>
                </span>
              ) : (
                <span className="price price-pending">السعر يُعلن قريباً</span>
              )}
              <span className="cod-pill">
                <CashIcon /> الدفع عند الاستلام
              </span>
            </div>
            <div className="hero-actions" id="hero-cta">
              <a className="btn btn-primary btn-large" href="#order">
                اطلب الآن
              </a>
              {rackOpen && <AddToCart k="rack" max={rack.maxPerOrder} />}
              <ShareButton item="rack" name={rack.name} />
            </div>
            {rack.availability === "sold_out" && <p className="stock-note">نفدت الكمية حالياً.</p>}
          </div>
          <a href="#rack" className="scroll-cue" aria-label="اكتشف المزيد">
            <span aria-hidden />
          </a>
        </section>

        <RackUnfold accent={accent} />

        <RackSection r={rackView} />

        {bundleView && <BundleSection b={bundleView} currency={settings.currencyCode} />}

              <StickyOrder was={rackOff.was} price={rackPrice || "اطلب الآن"} open={open} name={rack.name} img="/product/rack/cut-open-700.webp" />
            </>
          }
          salad={
            <>
        {/* 1. Opening scene */}
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-stage">
            <ProductStage colors={product.colors} accent={accent} name={product.name} />
          </div>
          <div className="hero-copy">
            <p className="eyebrow">
              <span dir="ltr">{settings.storeName}</span> <span aria-hidden>·</span> <span dir="ltr">{product.modelNumber}</span>
            </p>
            <h1 id="hero-title">
              {/* one name for the salad maker everywhere (person 2026-12-07) */}
              {product.name}
            </h1>
            {product.subheadline && <p className="lede">{product.subheadline}</p>}

            <div className="price-row">
              {price ? (
                <>
                  <span className="price-block">
                    <small className="price-label offer-tag">{LIMITED_OFFER}</small>
                    {priceLabel && <small className="price-label">{priceLabel}</small>}
                    {hot === "salad" && <HotTag />}
                    <WasPrice was={saladOff.was} save={saladOff.save} />
                    <span className="price"><PriceDrop text={price} was={saladOff.was} /> <small className="price-with">شامل التوصيل</small></span>
                  </span>
                </>
              ) : (
                <span className="price price-pending">السعر يُعلن قريباً</span>
              )}
              <span className="cod-pill">
                <CashIcon /> الدفع عند الاستلام
              </span>
            </div>

            <div className="hero-actions" id="hero-cta">
              <a className="btn btn-primary btn-large" href="#order">
                اطلب الآن
              </a>
              {saladOpen && <SaladAddToCart first={product.colors.find((c) => c.available)?.key ?? ""} max={product.maxPerOrder} img="/product/cut-black-700.webp" />}
              <ShareButton item="salad" name={product.name} />
              {product.keyBenefit && <p className="key-benefit">{product.keyBenefit}</p>}
            </div>
            {product.availability === "sold_out" && <p className="stock-note">نفدت الكمية حالياً.</p>}
          </div>
          <a href="#gallery-title" className="scroll-cue" aria-label="اكتشف المزيد">
            <span aria-hidden />
          </a>
        </section>

        <SaladCut accent={accent} color={product.colors.find((c) => c.available)?.key ?? "black"} />

        {/* uses strip */}
        {product.uses.length > 0 && (
          <section className="uses" aria-label="ماذا تقطّع">
            <ul>
              {product.uses.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </section>
        )}

        <OffersSection offers={offerViews} currency={settings.currencyCode} />

        {bundleView && <BundleSection b={bundleView} currency={settings.currencyCode} />}



        {/* how-to + example videos (owner's own videos) */}
        <section className="gallery salad-videos" aria-labelledby="videos-title">
          <div className="gallery-copy" data-reveal>
            <p className="eyebrow">شاهد بالفيديو</p>
            <h2 id="videos-title">طريقة التركيب والاستخدام.</h2>
          </div>
          <div className="sv-grid">
            <figure className="sv-card" id="video-salad-1" data-reveal>
              <video className="sv-video" src="/product/video/how-to-use.mp4" poster="/product/video/how-to-use-poster.webp" controls playsInline preload="none" width={720} height={1280} aria-label={`فيديو طريقة تركيب واستخدام ${product.name}`} />
              <figcaption>كيفية تركيب المنتج واستخدامه</figcaption>
              <VideoShareButton item="salad" n={1} name={`فيديو طريقة تركيب واستخدام ${product.name}`} />
            </figure>
            <figure className="sv-card" id="video-salad-2" data-reveal>
              <video className="sv-video" src="/product/video/salad-example.mp4" poster="/product/video/salad-example-poster.webp" controls playsInline preload="none" width={464} height={832} aria-label="فيديو مثال على تحضير سلطة" />
              <figcaption>مثال: تحضير سلطة</figcaption>
              <VideoShareButton item="salad" n={2} name={`فيديو مثال تحضير سلطة ${product.name}`} />
            </figure>
          </div>
        </section>


          {product.faqs.length > 0 && (
            <section className="trust" aria-labelledby="faq-title"><div className="faq" data-reveal>
              <h2 id="faq-title">أسئلة شائعة</h2>
              {product.faqs.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </section>
          )}
              <StickyOrder was={saladOff.was} price={price || "اطلب الآن"} open={open} name={product.name} img="/product/cut-black-700.webp" />
            </>
          }
        />



        {/* 6. Order */}
        <div className="order-bg" data-close-sheet aria-hidden />
        <section className="order" id="order" aria-labelledby="order-title" role="dialog">
          <div className="order-head">
            <span className="oh-grip" aria-hidden />
            <div>
              <h2 id="order-title" tabIndex={-1}>أكمل طلبك</h2>
              <p className="oh-points">
                <CashIcon /> الدفع عند الاستلام <span aria-hidden>·</span> <CallIcon /> {whatsapp.length >= 8 ? "أكّد طلبك عبر واتساب" : "نتصل لتأكيد الطلب"}
              </p>
            </div>
            <button type="button" className="oh-close" data-close-sheet aria-label="إغلاق">
              ×
            </button>
          </div>
          <div className="order-card">
            {dbError ? (
              <div className="order-closed" role="alert">
                <h3>تعذّر تحميل نموذج الطلب</h3>
                <p>حدّث الصفحة بعد قليل{phone ? <> أو اتصل بنا على <a href={`tel:${phone}`} dir="ltr">{phone}</a></> : ""}.</p>
              </div>
            ) : (
              <OrderForm
                idempotencyKey={randomUUID()}
                open={open}
                unitCents={toCents(product.price)}
                currency={settings.currencyCode}
                zones={zones}
                freeDeliveryFromCents={toCents(settings.freeDeliveryFrom)}
                maxPerOrder={product.maxPerOrder}
                colors={product.colors}
                supportPhone={phone}
                deliveryEstimate={settings.deliveryEstimate}
                offers={offerViews}
                saladOpen={saladOpen}
                saladWas={saladOff.was}
                rack={showRack ? { name: rack.name, priceCents: toCents(rack.price), extraCents: rackExtraUnitCents(rack, settings), maxPerOrder: rack.maxPerOrder, orderable: rackOpen, includesDelivery: true, was: rackOff.was } : null}
                whatsappCheckout={checkoutUsesWhatsapp(settings) && whatsapp.length >= 8}
                vapidKey={vapidKey}
                cart={cartInfo}
                bundle={bundleView ? { title: bundleView.title, priceCents: bundleView.priceCents, includesDelivery: bundleView.includesDelivery } : null}
                extras={extraViews.map((v) => ({
                  id: v.x.id,
                  name: v.x.name,
                  img: thumbOf(v),
                  cut: isCut(v.x.id),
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
            <strong dir="ltr">{settings.storeName}</strong>
          </div>
        </div>
        <nav className="ft-links" aria-label="روابط">
          <a href="/track">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" />
            </svg>
            تتبّع طلبك
          </a>
          <a
            className="footer-ig"
            href="https://www.instagram.com/p.max.co00/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="تابعنا على إنستغرام @p.max.co00"
          >
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
            <span dir="ltr">@p.max.co00</span>
          </a>
        </nav>
        <div className="ft-bottom" dir="ltr">
          <span>© {new Date().getFullYear()} {settings.storeName}</span>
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
