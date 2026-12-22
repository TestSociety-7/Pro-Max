import type { Metadata, ResolvingMetadata } from "next";
import { randomUUID } from "node:crypto";
import { noEmojiDeep } from "@/lib/noemoji";
import { getBundle, getCustomProducts, getOffers, getProduct, getRack, getSettings, getShelf } from "@/lib/db";
import { COOKER_ID, MINCER_ID, HOB_ID, FRYER_ID, JUICER_ID, VACUUM_ID, RACK_PHOTOS, SALAD_PHOTOS, customExtraUnitCents, customOrderable, mediaUrl, productPic, shelfCat, shelfSort, type CustomProduct, type ProductImage, type Shelf, bundleLive, DEFAULT_BUNDLE, DEFAULT_PRODUCT, DEFAULT_RACK, DEFAULT_SETTINGS, DEFAULT_SHELF, rackExtraUnitCents, rackOrderable, DELIVERY_ZONES, formatMoney, liveOffers, offerEndMs, type Offer, orderingOpen, toCents, zoneFee, checkoutUsesWhatsapp, storefrontCheckoutSettings, oldPrice, percentOff } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { bestSellerKey } from "@/lib/stock";
import { MyOrdersLink, WelcomeBack } from "./CustomerApp";
import { AppBar, Catalog, type CatalogItem } from "./catalog";
import type { DealView } from "./deals";
import { CartLayer, TopCart, type CartInfo } from "./cartui";
import { OrderForm } from "./OrderForm";
import { RevealController } from "./client";
import type { BundleView, OfferView } from "./offers";
import type { Photo, ProductView, Video } from "./product";
import { ProductPages } from "./shop";
import { CallIcon, CashIcon, PhoneIcon } from "./icons";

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

export default async function Home({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const [{ p: requestedProduct }, vapidKey] = await Promise.all([searchParams, vapidPublicKey().catch(() => "")]);
  let product = DEFAULT_PRODUCT;
  let settings = DEFAULT_SETTINGS;
  let offers: Offer[] = [];
  let rack = DEFAULT_RACK;
  let bundle = DEFAULT_BUNDLE;
  let extras: CustomProduct[] = [];
  let shelf: Shelf = DEFAULT_SHELF;
  let dbError = false;
  try {
    [product, settings, offers, rack, bundle, extras, shelf] = await Promise.all([getProduct(), getSettings().then(storefrontCheckoutSettings), getOffers(), getRack(), getBundle(), getCustomProducts().catch(() => []), getShelf().catch(() => DEFAULT_SHELF)]);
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
  const showSalad = dbError || product.enabled;
  // old price, struck through, and how much is saved; "" when the admin left it empty
  const discount = (was: number | undefined, now: number) => {
    const old = oldPrice(was ?? 0, now);
    return old && settings.currencyCode
      ? { was: formatMoney(toCents(old), settings.currencyCode), save: formatMoney(toCents(old) - toCents(now), settings.currencyCode), off: percentOff(old, now) }
      : { was: "", save: "", off: 0 };
  };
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
          badge: bundle.badge,
          endsAt: bundle.endsAt ? offerEndMs(bundle.endsAt) : 0,
          rackName: rack.name,
        }
      : null;
  const rackPrice = rack.price > 0 && settings.currencyCode ? formatMoney(toCents(rack.price), settings.currencyCode) : "";
  const rackOff = discount(rack.compareAtPrice, rack.price);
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
  if (heroOffer) {
    price = formatMoney(heroOffer.priceCents, settings.currencyCode);
    compare = "";
  }
  // the salad maker's old price (Admin → المنتج), hidden while an offer is on
  const saladOff = compare ? discount(product.compareAtPrice, shownPrice) : { was: "", save: "", off: 0 };

  const phone = settings.supportPhone.trim();
  const whatsapp = settings.whatsappNumber.replace(/[^\d]/g, "");
  const accent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : DEFAULT_SETTINGS.accentColor;

  const SALAD_PIC = { src: "/product/cut-black-700.webp", w: 388, h: 700, cut: true };
  const RACK_PIC = { src: "/product/rack/cut-open-700.webp", w: 700, h: 449, cut: true };
  const cardBase = (key: string) => ({ key, note: "شامل التوصيل", cat: shelfCat(shelf, key), banner: !shelf.noBanner.includes(key), phrase: shelf.phrase[key] ?? "", hot: key === hot });
  // the home page: every product as a card, in the admin's own order (person 2026-12-22)
  const catalogItems: CatalogItem[] = shelfSort<CatalogItem>(
    [
      ...(dbError || !showSalad
        ? []
        : [{ ...cardBase("salad"), name: product.name, line: product.subheadline, price, amount: heroOffer ? heroOffer.priceCents / 100 : priceSet ? shownPrice : 0, badge: LIMITED_OFFER, img: SALAD_PIC.src, imageSize: [SALAD_PIC.w, SALAD_PIC.h] as const, cut: true, open: saladOpen, soldOut: product.availability === "sold_out", color: product.colors.find((c) => c.available)?.key ?? "", max: product.maxPerOrder, direct: !!heroOffer, was: saladOff.was, off: saladOff.off }]),
      ...(showRack ? [{ ...cardBase("rack"), name: rack.name, line: rack.intro, price: rackPrice, amount: rack.price, badge: rack.badge, img: RACK_PIC.src, imageSize: [RACK_PIC.w, RACK_PIC.h] as const, cut: true, open: rackOpen, soldOut: rack.availability === "sold_out", color: "", max: rack.maxPerOrder, was: rackOff.was, off: rackOff.off }] : []),
      ...extraViews.map((v) => ({ ...cardBase(v.x.id), name: v.x.name, line: v.x.intro, price: v.price, amount: v.x.price, badge: v.x.badge, img: v.pic.src, imageSize: [v.pic.w, v.pic.h] as const, cut: v.pic.cut, open: v.open, soldOut: v.x.availability === "sold_out", color: "", max: v.x.maxPerOrder, was: v.was, off: v.off })),
    ],
    shelf,
  );
  // one simple page per product, all built the same way
  const productViews: ProductView[] = shelfSort<ProductView>(
    [
      ...(showSalad
        ? [{
            key: "salad", name: product.name, tab: "قطاعة السلطات", intro: product.keyBenefit || product.subheadline, price, was: saladOff.was, save: saladOff.save, badge: LIMITED_OFFER, hot: hot === "salad", soldOut: product.availability === "sold_out", open: saladOpen && !heroOffer, max: product.maxPerOrder,
            pic: SALAD_PIC, looks: [], photos: photosOf(product.images.length ? product.images : SALAD_PHOTOS), videos: VIDEOS.salad, features: product.benefits,
            colors: product.colors.map((c) => ({ key: c.key, label: c.label, available: c.available, src: `/product/cut-${c.key}-700.webp` })),
            offers: offerViews, bundle: bundleView, faqs: product.faqs,
          }]
        : []),
      ...(showRack
        ? [{
            key: "rack", name: rack.name, tab: "منشر الغسيل", intro: rack.intro, price: rackPrice, was: rackOff.was, save: rackOff.save, badge: rack.badge || LIMITED_OFFER, hot: hot === "rack", soldOut: rack.availability === "sold_out", open: rackOpen, max: rack.maxPerOrder,
            pic: RACK_PIC, looks: [{ src: "/product/rack/cut-covered-700.webp", w: 700, h: 475, cut: true }], photos: photosOf(rack.images.length ? rack.images : RACK_PHOTOS), videos: VIDEOS.rack, features: rack.features,
            colors: [], offers: [], bundle: bundleView, faqs: [],
          }]
        : []),
      ...extraViews.map((v) => ({
        key: v.x.id, name: v.x.name, tab: TAB_LABEL[v.x.id] ?? v.x.name, intro: v.x.intro, price: v.price, was: v.was, save: v.save, badge: v.x.badge || LIMITED_OFFER, hot: hot === v.x.id, soldOut: v.x.availability === "sold_out", open: v.open, max: v.x.maxPerOrder,
        pic: v.pic, looks: [], photos: photosOf(v.x.images), videos: VIDEOS[v.x.id] ?? [], features: v.x.features,
        colors: [], offers: [], bundle: null, faqs: [],
      })),
    ],
    shelf,
  );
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
  const validProductViews = new Set(productViews.map((v) => v.key));
  const initialView = validProductViews.has(requestedView) ? requestedView : catalogItems.length ? "home" : (productViews[0]?.key ?? "");
  // «سلتي»: what the cart needs to price each product on the phone (same rule as the server)
  const cartInfo: CartInfo = {
    currency: settings.currencyCode,
    insideCents: toCents(settings.deliveryFee),
    zoneFeeCents: zones[0]?.feeCents ?? 0,
    freeFromCents: toCents(settings.freeDeliveryFrom),
    products: {
      ...(showRack ? { rack: { name: rack.name, img: "/product/rack/cut-open-700.webp", cut: true, priceCents: toCents(rack.price), incl: true, inclAll: true, max: rack.maxPerOrder, orderable: rackOpen, colors: [] } } : {}),
      ...(dbError || !showSalad ? {} : { salad: { name: product.name, img: "/product/cut-black-700.webp", cut: true, priceCents: toCents(product.price), incl: true, inclAll: true, max: product.maxPerOrder, orderable: saladOpen, colors: product.colors.filter((c) => c.available).map((c) => ({ key: c.key, label: c.label })) } }),
      ...Object.fromEntries(extraViews.map((v) => [v.x.id, { name: v.x.name, img: v.pic.src, cut: v.pic.cut, priceCents: toCents(v.x.price), incl: true, inclAll: true, max: v.x.maxPerOrder, orderable: v.open, colors: [] }])),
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
        <ProductPages initial={initialView} products={productViews} currency={settings.currencyCode} anyOpen={open} home={catalogItems.length ? <Catalog items={catalogItems} deals={deals} cats={shelf.cats} /> : undefined} />

        {/* Order */}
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
                pickOrder={catalogItems.map((c) => c.key)}
                saladShown={showSalad}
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
