import type { Metadata, ResolvingMetadata } from "next";
import { randomUUID } from "node:crypto";
import { getBundle, getCustomProducts, getOffers, getProduct, getRack, getSettings } from "@/lib/db";
import { customExtraUnitCents, customOrderable, mediaUrl, type CustomProduct, bundleLive, DEFAULT_BUNDLE, DEFAULT_PRODUCT, DEFAULT_RACK, DEFAULT_SETTINGS, rackExtraUnitCents, rackOrderable, DELIVERY_ZONES, formatMoney, liveOffers, offerEndMs, type Offer, orderingOpen, toCents, zoneFee, checkoutUsesWhatsapp } from "@/lib/content";
import { vapidPublicKey } from "@/lib/push";
import { MyOrdersLink, WelcomeBack } from "./CustomerApp";
import { AppBar, Catalog, type CatalogDeal, type CatalogItem } from "./catalog";
import { AddToCart, CartLayer, SaladAddToCart, TopCart, type CartInfo } from "./cartui";
import { OrderForm } from "./OrderForm";
import { ColorShowcase, RevealController, StickyOrder } from "./client";
import { ProductPicture } from "./ProductPicture";
import { ProductStage } from "./stage/ProductStage";
import { DiscRing, Spotlight, type Callout } from "./showcase";
import { BundleSection, OffersSection, type BundleView, type OfferView } from "./offers";
import { MiniProduct, ProductPages, RackGallery, RackSection, RackTurntable, ShareButton, type RackView } from "./rack";
import { ExtraSection, PhotoStage, type ExtraPhoto } from "./extra";
import { CallIcon, CashIcon, CheckIcon, PhoneIcon, TruckIcon } from "./icons";

// close-ups on the rack, using the owner's own feature lines
const RACK_CALLOUTS: Callout[] = [
  { title: "هيكل ألمنيوم متين", text: "🛠 هيكل ألمنيوم متين.", x: 12, y: 18, zoom: 1.5 },
  { title: "230 واط", text: "⚡ قدرة تشغيل 230 واط موفّرة للكهرباء.", x: 50, y: 22, zoom: 1.45 },
  { title: "15 إلى 20 كيلو", text: "👕 يتحمّل من 15 إلى 20 كيلو من الملابس.", x: 45, y: 48, zoom: 1.35 },
  { title: "داخل وخارج المنزل", text: "🌧 مناسب للاستخدام داخل وخارج المنزل، ومصمم لتحمّل المطر.", x: 50, y: 88, zoom: 1.35 },
];

/** A shared "?p=rack" link shows the rack's own name and photo in the WhatsApp / social preview. */
export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { p } = await searchParams;
  if (typeof p === "string" && /^p[a-z0-9]{2,23}$/.test(p)) {
    // a product added from the admin: its own name and main photo
    try {
      const [list, { storeName }] = await Promise.all([getCustomProducts(), getSettings()]);
      const x = list.find((i) => i.id === p && i.enabled);
      if (!x) return {};
      const og = (await parent).openGraph;
      const title = `${x.name} | ${storeName}`;
      const description = [x.intro, "الدفع عند الاستلام."].filter(Boolean).join(" ");
      return { title, description, openGraph: { ...og, title, description, url: `/?p=${x.id}`, images: x.images[0] ? [mediaUrl(x.images[0].full)] : og?.images } };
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

export default async function Home() {
  const vapidKey = await vapidPublicKey().catch(() => "");
  let product = DEFAULT_PRODUCT;
  let settings = DEFAULT_SETTINGS;
  let offers: Offer[] = [];
  let rack = DEFAULT_RACK;
  let bundle = DEFAULT_BUNDLE;
  let extras: CustomProduct[] = [];
  let dbError = false;
  try {
    [product, settings, offers, rack, bundle, extras] = await Promise.all([getProduct(), getSettings(), getOffers(), getRack(), getBundle(), getCustomProducts().catch(() => [])]);
  } catch (err) {
    console.error("storefront: could not load content:", (err as Error)?.message ?? err);
    dbError = true;
  }

  const saladOpen = !dbError && orderingOpen(product, settings);
  const rackOpen = !dbError && rackOrderable(rack, settings);
  const showRack = !dbError && rack.enabled;
  // products added from the admin that are shown on the store (need a name and a photo)
  const shownExtras = dbError ? [] : extras.filter((x) => x.enabled && x.name.trim() && x.images.length);
  const extraViews = shownExtras.map((x) => {
    const photos: ExtraPhoto[] = x.images.map((i) => ({ full: mediaUrl(i.full), thumb: mediaUrl(i.thumb), w: i.w, h: i.h }));
    return {
      x,
      photos,
      open: customOrderable(x, settings),
      price: x.price > 0 && settings.currencyCode ? formatMoney(toCents(x.price), settings.currencyCode) : "",
      note: [x.includesDelivery ? "مع التوصيل" : "", x.badge.trim()].filter(Boolean).join(" · "),
    };
  });
  // the order form is open when any product can be ordered
  const open = saladOpen || rackOpen || extraViews.some((v) => v.open);
  // rack + salad maker together, only when both can be ordered
  const bundleView: BundleView | null =
    saladOpen && rackOpen && bundleLive(bundle)
      ? {
          title: bundle.title,
          priceCents: toCents(bundle.price),
          includesDelivery: bundle.includesDelivery,
          badge: bundle.badge,
          endsAt: bundle.endsAt ? offerEndMs(bundle.endsAt) : 0,
          rackName: rack.name,
        }
      : null;
  const rackPrice = rack.price > 0 && settings.currencyCode ? formatMoney(toCents(rack.price), settings.currencyCode) : "";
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
  const feeText = !settings.currencyCode
    ? ""
    : "رسوم التوصيل: " +
      zones.map((z) => `${z.label} ${z.feeCents ? formatMoney(z.feeCents, settings.currencyCode) : "مجاني"}`).join("، ") +
      (settings.freeDeliveryFrom > 0
        ? `. مجاني للطلبات من ${formatMoney(toCents(settings.freeDeliveryFrom), settings.currencyCode)}`
        : "");
  const offerViews: OfferView[] = saladOpen
    ? liveOffers(offers).map((o) => ({
        id: o.id,
        title: o.title,
        quantity: o.quantity,
        priceCents: toCents(o.price),
        includesDelivery: o.includesDelivery,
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
  const colorPhotoAlt: Record<string, string> = {
    black: `${product.name} باللون الأسود مع الأقراص والملحقات`,
    beige: `${product.name} باللون البيج مع الأقراص والملحقات`,
  };
  const phone = settings.supportPhone.trim();
  const whatsapp = settings.whatsappNumber.replace(/[^\d]/g, "");
  const accent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : DEFAULT_SETTINGS.accentColor;

  // small cards of the added products, at the end of every other product page
  const extraMinis = (except = "") =>
    extraViews
      .filter((v) => v.x.id !== except)
      .map((v) => <MiniProduct key={v.x.id} item={v.x.id} name={v.x.name} price={v.price} note={v.note} img={v.photos[0].thumb} open={v.open} photo />);

  // the home page: every product as a card (person 2026-12-06, many products coming)
  const catalogItems: CatalogItem[] = [
    ...(showRack
      ? [{ key: "rack", name: rack.name, line: rack.intro, price: rackPrice, amount: rack.price, note: rack.includesDelivery ? "شامل التوصيل" : "", badge: rack.badge.trim(), img: "/product/rack/cut-open-700.webp", cut: true, open: rackOpen, soldOut: rack.availability === "sold_out", color: "", max: rack.maxPerOrder }]
      : []),
    ...(dbError
      ? []
      : [{ key: "salad", name: product.name, line: product.subheadline, price, amount: heroOffer ? heroOffer.priceCents / 100 : priceSet ? shownPrice : 0, note: heroOffer?.includesDelivery ? "شامل التوصيل" : "", badge: heroOffer ? heroOffer.badge.trim() || heroOffer.title : "", img: "/product/cut-black-700.webp", cut: true, open: saladOpen, soldOut: product.availability === "sold_out", color: product.colors.find((c) => c.available)?.key ?? "", max: product.maxPerOrder, direct: !!heroOffer }]),
    ...extraViews.map((v) => ({ key: v.x.id, name: v.x.name, line: v.x.intro, price: v.price, amount: v.x.price, note: v.x.includesDelivery ? "شامل التوصيل" : "", badge: v.x.badge.trim(), img: v.photos[0].thumb, cut: false, open: v.open, soldOut: v.x.availability === "sold_out", color: "", max: v.x.maxPerOrder })),
  ];
  const catalogDeal: CatalogDeal | null = bundleView
    ? { title: bundleView.title, price: formatMoney(bundleView.priceCents, settings.currencyCode), note: bundleView.includesDelivery ? "شامل التوصيل" : "", item: "bundle", imgs: ["/product/rack/cut-open-700.webp", "/product/cut-black-700.webp"] }
    : null;
  // «سلتي»: what the cart needs to price each product on the phone (same rule as the server)
  const cartInfo: CartInfo = {
    currency: settings.currencyCode,
    insideCents: toCents(settings.deliveryFee),
    zoneFeeCents: zones[0]?.feeCents ?? 0,
    freeFromCents: toCents(settings.freeDeliveryFrom),
    products: {
      ...(showRack ? { rack: { name: rack.name, img: "/product/rack/cut-open-700.webp", cut: true, priceCents: toCents(rack.price), incl: rack.includesDelivery, inclAll: rack.includesDelivery, max: rack.maxPerOrder, orderable: rackOpen, colors: [] } } : {}),
      ...(dbError ? {} : { salad: { name: product.name, img: "/product/cut-black-700.webp", cut: true, priceCents: toCents(product.price), incl: settings.priceIncludesDelivery, inclAll: false, max: product.maxPerOrder, orderable: saladOpen, colors: product.colors.filter((c) => c.available).map((c) => ({ key: c.key, label: c.label })) } }),
      ...Object.fromEntries(extraViews.map((v) => [v.x.id, { name: v.x.name, img: v.photos[0].thumb, cut: false, priceCents: toCents(v.x.price), incl: v.x.includesDelivery, inclAll: v.x.includesDelivery, max: v.x.maxPerOrder, orderable: v.open, colors: [] }])),
    },
  };
  const zoneText = `توصيل إلى ${zones.map((z) => z.label).join(" و")}`;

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
          <span className="wordmark-ar">برو ماكس</span>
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
          home={catalogItems.length ? <Catalog items={catalogItems} deal={catalogDeal} zones={zoneText} /> : undefined}
          initial={showRack ? "rack" : "salad"}
          tabs={
            showRack || extraViews.length
              ? [
                  ...(showRack ? [{ key: "rack", label: "منشر الغسيل", img: "/product/rack/open-720.webp" }] : []),
                  { key: "salad", label: "ماكنة السلطة", img: "/product/cut-black-700.webp" },
                  ...extraViews.map((v) => ({ key: v.x.id, label: v.x.name, img: v.photos[0].thumb, photo: true })),
                ]
              : []
          }
          extra={Object.fromEntries(
            extraViews.map((v) => [
              v.x.id,
              <>
                <section className="hero hero-rack" aria-labelledby={`x-hero-${v.x.id}`}>
                  <div className="hero-stage">
                    <PhotoStage name={v.x.name} photos={v.photos} eager />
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
                          {v.x.badge.trim() && <small className="price-label offer-tag">{v.x.badge.trim()}</small>}
                          <span className="price">
                            {v.price}
                            {v.x.includesDelivery && <small className="price-with"> مع التوصيل</small>}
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
                <ExtraSection id={v.x.id} name={v.x.name} featuresTitle={v.x.featuresTitle} features={v.x.features} photos={v.photos} />
                {showRack && <MiniProduct item="rack" name={rack.name} price={rackPrice} note={[rack.includesDelivery ? "مع التوصيل" : "", rack.badge.trim()].filter(Boolean).join(" · ")} img="/product/rack/open-720.webp" open={rackOpen} />}
                <MiniProduct item="salad" name={product.name} price={price} note={heroOffer ? heroOffer.title : ""} img="/product/cut-black-700.webp" open={saladOpen} />
                {extraMinis(v.x.id)}
                <StickyOrder price={v.price || "اطلب الآن"} open={open} />
              </>,
            ]),
          )}
          rack={
            <>
        <section className="hero hero-rack" aria-labelledby="rack-hero-title">
          <div className="hero-stage">
            <RackTurntable name={rack.name} />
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
                  {rack.badge.trim() && <small className="price-label offer-tag">{rack.badge.trim()}</small>}
                  <span className="price">
                    {rackPrice}
                    {rack.includesDelivery && <small className="price-with"> مع التوصيل</small>}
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

        <Spotlight
          wide
          src="/product/rack/cut-open-1400.webp"
          alt={`${rack.name} من قريب`}
          eyebrow="من قريب"
          title={rack.outro || rack.name}
          callouts={RACK_CALLOUTS}
        />

        <RackSection r={rackView} />

        {bundleView && <BundleSection b={bundleView} currency={settings.currencyCode} />}

        <RackGallery name={rack.name} />
              <MiniProduct item="salad" name={product.name} price={price} note={heroOffer ? heroOffer.title : ""} img="/product/cut-black-700.webp" open={saladOpen} />
              {extraMinis()}
              <StickyOrder price={rackPrice || "اطلب الآن"} open={open} />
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
              {product.headline.includes("7 في 1") ? (
                <>
                  <span className="h1-line">{product.headline.replace("7 في 1", "").trim()}</span>
                  <span className="seven">
                    7<small>في</small>1
                  </span>
                </>
              ) : (
                product.headline
              )}
            </h1>
            {product.subheadline && <p className="lede">{product.subheadline}</p>}

            <div className="price-row">
              {price ? (
                <>
                  <span className="price-block">
                    {priceLabel && <small className="price-label">{priceLabel}</small>}
                    <span className="price">{price}</span>
                  </span>
                  {compare && (
                    <s className="compare" aria-label={`السعر السابق ${compare}`}>
                      {compare}
                    </s>
                  )}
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

        <Spotlight src="/product/cut-black.webp" alt={`${product.name} باللون الأسود من قريب`} />

        {/* 3. Cinematic presentation */}
        <section className="gallery" aria-labelledby="gallery-title">
          <div className="gallery-copy" data-reveal>
            <p className="eyebrow">لونان مميزان</p>
            <h2 id="gallery-title">اختر لون مطبخك.</h2>
            <p className="gallery-text">صورتان حقيقيتان للجهاز مع الأقراص الأربعة وشبكة التقطيع. اختر اللون لتراه.</p>
          </div>
          <div data-reveal>
            <ColorShowcase
              colors={product.colors}
              photos={{
                black: <ProductPicture slug="black" sizes="(min-width: 960px) 45vw, 100vw" alt={colorPhotoAlt.black} />,
                beige: <ProductPicture slug="beige" sizes="(min-width: 960px) 45vw, 100vw" alt={colorPhotoAlt.beige} />,
              }}
            />
          </div>
        </section>

        {/* how-to + example videos (owner's own videos) */}
        <section className="gallery salad-videos" aria-labelledby="videos-title">
          <div className="gallery-copy" data-reveal>
            <p className="eyebrow">شاهد بالفيديو</p>
            <h2 id="videos-title">طريقة التركيب والاستخدام.</h2>
          </div>
          <div className="sv-grid">
            <figure className="sv-card" data-reveal>
              <video className="sv-video" src="/product/video/how-to-use.mp4" poster="/product/video/how-to-use-poster.webp" controls playsInline preload="none" width={720} height={1280} aria-label={`فيديو طريقة تركيب واستخدام ${product.name}`} />
              <figcaption>كيفية تركيب المنتج واستخدامه</figcaption>
            </figure>
            <figure className="sv-card" data-reveal>
              <video className="sv-video" src="/product/video/salad-example.mp4" poster="/product/video/salad-example-poster.webp" controls playsInline preload="none" width={464} height={832} aria-label="فيديو مثال على تحضير سلطة" />
              <figcaption>مثال: تحضير سلطة</figcaption>
            </figure>
          </div>
        </section>

        <DiscRing />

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
              {showRack && <MiniProduct item="rack" name={rack.name} price={rackPrice} note={[rack.includesDelivery ? "مع التوصيل" : "", rack.badge.trim()].filter(Boolean).join(" · ")} img="/product/rack/open-720.webp" open={rackOpen} />}
              {extraMinis()}
              <StickyOrder price={price || "اطلب الآن"} open={open} />
            </>
          }
        />

        {/* 4. Delivery & COD */}
        <section className="delivery" id="delivery" aria-labelledby="delivery-title">
          <div data-reveal>
            <p className="eyebrow">التوصيل والدفع</p>
            <h2 id="delivery-title">اطلب الآن، وادفع عند الاستلام.</h2>
          </div>
          <ol className="steps">
            <li data-reveal>
              <span className="step-icon">
                <CheckIcon />
              </span>
              <h3>اطلب في دقيقة</h3>
              <p>اكتب اسمك ورقمك وعنوانك فقط. بدون حساب وبدون بطاقة.</p>
            </li>
            <li data-reveal style={{ ["--d" as string]: "80ms" }}>
              <span className="step-icon">
                <CallIcon />
              </span>
              <h3>نتصل لتأكيد الطلب</h3>
              <p>نراجع معك اللون والكمية والعنوان قبل الشحن.</p>
            </li>
            <li data-reveal style={{ ["--d" as string]: "160ms" }}>
              <span className="step-icon">
                <TruckIcon />
              </span>
              <h3>التوصيل</h3>
              <p>
                {settings.deliveryEstimate ? `خلال ${settings.deliveryEstimate}.` : "نخبرك بموعد التوصيل عند التأكيد."}
                {settings.serviceArea && <> نوصّل إلى: {settings.serviceArea}.</>}
              </p>
            </li>
            <li data-reveal style={{ ["--d" as string]: "240ms" }}>
              <span className="step-icon">
                <CashIcon />
              </span>
              <h3>ادفع نقداً عند الاستلام</h3>
              <p>{feeText ? (feeText.endsWith(".") ? feeText : `${feeText}.`) : "تُحدَّد رسوم التوصيل عند تأكيد الطلب."}</p>
            </li>
          </ol>
        </section>


        {/* 6. Order */}
        <section className="order" id="order" aria-labelledby="order-title">
          <div className="order-intro">
            <p className="eyebrow">اطلب الآن</p>
            <h2 id="order-title">أكمل طلبك</h2>
            <ul className="order-points">
              <li>
                <CheckIcon /> الدفع نقداً عند الاستلام
              </li>
              <li>
                <CheckIcon /> نتصل بك لتأكيد الطلب قبل الشحن
              </li>
              {settings.deliveryEstimate && (
                <li>
                  <CheckIcon /> التوصيل خلال {settings.deliveryEstimate}
                </li>
              )}
            </ul>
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
                rack={showRack ? { name: rack.name, priceCents: toCents(rack.price), extraCents: rackExtraUnitCents(rack, settings), maxPerOrder: rack.maxPerOrder, orderable: rackOpen, includesDelivery: rack.includesDelivery } : null}
                whatsappCheckout={checkoutUsesWhatsapp(settings) && whatsapp.length >= 8}
                vapidKey={vapidKey}
                cart={cartInfo}
                bundle={bundleView ? { title: bundleView.title, priceCents: bundleView.priceCents, includesDelivery: bundleView.includesDelivery } : null}
                extras={extraViews.map((v) => ({
                  id: v.x.id,
                  name: v.x.name,
                  img: v.photos[0].thumb,
                  priceCents: toCents(v.x.price),
                  extraCents: customExtraUnitCents(v.x, settings),
                  maxPerOrder: v.x.maxPerOrder,
                  orderable: v.open,
                  includesDelivery: v.x.includesDelivery,
                }))}
              />
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div>
          <strong dir="ltr">{settings.storeName}</strong>
          {settings.tagline && <span> — {settings.tagline}</span>}
        </div>
        <a
          className="footer-ig"
          href="https://www.instagram.com/p.max.co00/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="تابعنا على إنستغرام"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
          <span>تابعنا على إنستغرام</span>
          <span dir="ltr" className="footer-ig-handle">@p.max.co00</span>
        </a>
        <a className="footer-track" href="/track">
          تتبّع طلبك
        </a>
        <p className="muted">
          © {new Date().getFullYear()} {settings.storeName}
        </p>
        <p className="footer-credit">
          Built by{" "}
          <a href="https://www.instagram.com/mahdi_qaddah/" target="_blank" rel="noopener noreferrer" dir="ltr">
            @mahdi_qaddah
          </a>
        </p>
      </footer>



    </div>
  );
}
