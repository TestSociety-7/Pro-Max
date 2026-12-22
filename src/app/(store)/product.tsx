"use client";
/* eslint-disable @next/next/no-img-element */
// The product page (person 2026-12-22): no 3D and no long stories, one simple layout for every
// product, so anything added from the admin looks like the rest without a programmer.
// Picture on the store's stage, name, price, buy, then short facts. Moving between products
// (swipe, arrows) is handled by ProductPages in shop.tsx.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FaqItem } from "@/lib/content";
import { AddToCart } from "./cartui";
import { openCheckout } from "./checkout";
import { useSelectedColor } from "./client";
import { FeatureIcon } from "./FeatureIcon";
import { BellIcon, CashIcon, FlameIcon, VanIcon } from "./icons";
import { chooseOffer, money, type BundleView, type OfferView } from "./offers";
import { PriceDrop } from "./PriceDrop";
import { chooseItem, ShareButton, VideoShareButton } from "./shop";

export type Pic = { src: string; w: number; h: number; cut: boolean };
export type Photo = { full: string; thumb: string; w: number; h: number };
export type Video = { n: number; title: string; src: string; poster: string; w: number; h: number };
export type ColorPic = { key: string; label: string; available: boolean; src: string };

export type ProductView = {
  key: string;
  name: string;
  /** short name under the round tab */
  tab: string;
  intro: string;
  price: string;
  was: string;
  save: string;
  badge: string;
  hot: boolean;
  soldOut: boolean;
  open: boolean;
  max: number;
  pic: Pic;
  /** more background-free pictures (the rack with its cover on) */
  looks: Pic[];
  photos: Photo[];
  videos: Video[];
  features: string[];
  colors: ColorPic[];
  offers: OfferView[];
  bundle: BundleView | null;
  faqs: FaqItem[];
};

type Slide = { id: string; thumb: string; pic?: Pic; photo?: Photo; video?: Video };

/** «2500 واط», «18 برنامج»… taken out of the features and shown big, so the customer gets it at a glance. */
const FACT = /(\d+(?:[.,]\d+)?(?:\s*(?:إلى|-|–)\s*\d+)?)\s*(واط|برنامجاً|برنامج|برامج|كيلوغرام|كيلو|لتر|سنوات|سنة|سرعات|رؤوس|عيون|في 1|%)/;
function factsOf(p: ProductView) {
  const out: { n: string; unit: string }[] = [];
  for (const line of [...p.features, p.intro, p.name]) {
    const m = line.match(FACT);
    if (m && !out.some((x) => x.unit === m[2])) out.push({ n: m[1].replace(/\s*(إلى|-|–)\s*/, "–"), unit: m[2] });
    if (out.length === 3) break;
  }
  return out;
}

export function ProductPage({
  p,
  currency,
  startVideo = 0,
  onNext,
  onPrev,
  next,
  prev,
  at,
  total,
}: {
  p: ProductView;
  currency: string;
  startVideo?: number;
  onNext?: () => void;
  onPrev?: () => void;
  next?: ProductView | null;
  prev?: ProductView | null;
  at: number;
  total: number;
}) {
  const [color, setColor] = useSelectedColor(p.colors.find((c) => c.available)?.key ?? "");
  const colored = p.colors.find((c) => c.key === color) ?? p.colors[0];
  const main: Pic = colored ? { ...p.pic, src: colored.src } : p.pic;
  const slides: Slide[] = [
    { id: "main", thumb: main.src, pic: main },
    ...p.looks.map((l, i) => ({ id: `l${i}`, thumb: l.src, pic: l })),
    // an uncut main photo is already the first slide
    ...p.photos.filter((x) => p.pic.cut || x.thumb !== p.pic.src).map((x) => ({ id: x.full, thumb: x.thumb, photo: x })),
    ...p.videos.map((v) => ({ id: `v${v.n}`, thumb: v.poster, video: v })),
  ];
  const [on, setOn] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    if (!startVideo) return;
    const i = slides.findIndex((x) => x.video?.n === startVideo);
    if (i > 0) setOn(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startVideo]);
  const s = slides[Math.min(on, slides.length - 1)];
  // pictures (not videos) can be opened full screen
  const big = slides.filter((x) => !x.video);
  const facts = factsOf(p);
  const thumbs = useRef<HTMLDivElement>(null);
  const show = (i: number) => {
    setOn(i);
    const row = thumbs.current;
    const b = row?.children[i] as HTMLElement | undefined;
    if (row && b) {
      const r = row.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      row.scrollTo({ left: row.scrollLeft + q.left + q.width / 2 - (r.left + r.width / 2), behavior: "smooth" });
    }
  };

  return (
    <article className="px" aria-labelledby={`px-${p.key}`}>
      <div className="px-media">
        <div className={`px-stage${s.photo || (s.pic && !s.pic.cut) ? " on-photo" : ""}${s.video ? " on-video" : ""}`}>
          <span className="px-glow" aria-hidden />
          <span className="px-floor" aria-hidden />
          {slides.map((x, i) =>
            // only the slide on screen and its neighbours are drawn, so the page stays light
            Math.abs(i - on) > 1 ? null : (
              <div key={x.id} className={`px-slide${i === on ? " is-on" : ""}`} aria-hidden={i !== on} inert={i !== on}>
                {x.video ? (
                  <video className="px-video" src={x.video.src} poster={x.video.poster} width={x.video.w} height={x.video.h} controls playsInline preload="none" aria-label={x.video.title} />
                ) : x.pic?.cut ? (
                  <button type="button" className="px-pic-btn" onClick={() => setZoom(big.indexOf(x))} aria-label={`تكبير صورة ${p.name}`}>
                    <img key={x.pic.src} className="px-pic" src={x.pic.src} alt={p.name} width={x.pic.w} height={x.pic.h} fetchPriority={i === 0 ? "high" : undefined} decoding="async" />
                  </button>
                ) : (
                  <button type="button" className="px-pic-btn" onClick={() => setZoom(big.indexOf(x))} aria-label={`تكبير صورة ${p.name}`}>
                    <img className="px-pic px-photo" src={x.photo?.full ?? p.photos[0]?.full ?? x.pic?.src} alt={`${p.name}، صورة ${i + 1}`} width={x.photo?.w ?? x.pic?.w} height={x.photo?.h ?? x.pic?.h} decoding="async" />
                  </button>
                )}
              </div>
            ),
          )}
          <span className="px-tags">
            {p.soldOut ? <b className="px-tag is-out">نفدت الكمية</b> : p.badge ? <b className="px-tag">{p.badge}</b> : null}
            {!p.soldOut && p.hot && (
              <b className="px-tag is-hot">
                <FlameIcon size={12} /> الأكثر طلباً
              </b>
            )}
          </span>
          {s.video ? <span className="px-share"><VideoShareButton item={p.key} n={s.video.n} name={s.video.title} /></span> : <span className="px-share"><ShareButton item={p.key} name={p.name} /></span>}
          {onPrev && prev && (
            <button type="button" className="px-arrow is-prev" onClick={onPrev} aria-label={`المنتج السابق: ${prev.name}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          )}
          {onNext && next && (
            <button type="button" className="px-arrow is-next" onClick={onNext} aria-label={`المنتج التالي: ${next.name}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
          )}
          {onNext && <SwipeHint />}
          {total > 1 && <span className="px-count" dir="ltr">{at + 1} / {total}</span>}
        </div>
        {slides.length > 1 && (
          <div className="px-thumbs" ref={thumbs} data-noswipe role="group" aria-label={`صور ${p.name}`}>
            {slides.map((x, i) => (
              <button key={x.id} type="button" className={x.pic?.cut ? "is-cut" : ""} aria-pressed={i === on} onClick={() => show(i)} aria-label={x.video ? x.video.title : `الصورة ${i + 1}`}>
                <img src={x.thumb} alt="" width={64} height={64} loading="lazy" decoding="async" />
                {x.video && (
                  <span className="px-play" aria-hidden>
                    <svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-info">
        <h1 id={`px-${p.key}`}>{p.name}</h1>
        <div className="px-price">
          {p.price ? (
            <>
              <strong>
                <PriceDrop text={p.price} was={p.was} />
              </strong>
              {p.was && <s aria-label={`السعر قبل الخصم ${p.was}`}>{p.was}</s>}
              {p.was && <em>وفّر {p.save}</em>}
              <small>شامل التوصيل</small>
            </>
          ) : (
            <span className="px-soon">السعر يُعلن قريباً</span>
          )}
        </div>
        {p.intro && <p className="px-intro">{p.intro}</p>}
        {facts.length > 0 && (
          <ul className="px-facts" aria-label="أهم الأرقام">
            {facts.map((x) => (
              <li key={x.unit}>
                <b dir="ltr">{x.n}</b> {x.unit}
              </li>
            ))}
          </ul>
        )}
        {p.colors.length > 1 && (
          <div className="px-colors" role="radiogroup" aria-label="اللون">
            {p.colors.map((c) => (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={c.key === color}
                disabled={!c.available}
                className={`swatch-${c.key}`}
                onClick={() => {
                  setColor(c.key);
                  show(0);
                }}
              >
                <span className="dot" aria-hidden />
                {c.label}
                {!c.available && <small> (نفد)</small>}
              </button>
            ))}
          </div>
        )}
        {p.soldOut ? (
          <p className="px-out" role="status">نفدت الكمية حالياً. اضغط ♥ في الصفحة الرئيسية ليبقى في مفضلتك.</p>
        ) : (
          <div className="px-buy">
            <a className="btn btn-primary btn-large" href="#order">
              اطلب الآن
            </a>
            {p.open && <AddToCart k={p.key} color={color} max={p.max} />}
          </div>
        )}
        <ul className="px-trust">
          <li>
            <CashIcon />
            <span>
              <b>الدفع عند الاستلام</b>
              تدفع نقداً لما يوصلك
            </span>
          </li>
          <li>
            <VanIcon />
            <span>
              <b>توصيل سريع</b>
              لباب بيتك
            </span>
          </li>
          <li>
            <BellIcon />
            <span>
              <b>إشعار بكل خطوة</b>
              من التأكيد للتسليم
            </span>
          </li>
        </ul>
      </div>

      {p.features.length > 0 && (
        <section className="px-block" aria-labelledby={`px-f-${p.key}`}>
          <h2 id={`px-f-${p.key}`}>ليش تختاره؟</h2>
          <ul className="px-features">
            {p.features.map((f) => (
              <li key={f}>
                <span className="px-ic" aria-hidden>
                  <FeatureIcon text={f} />
                </span>
                {f}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(p.offers.length > 0 || p.bundle) && (
        <section className="px-block" aria-labelledby={`px-o-${p.key}`}>
          <h2 id={`px-o-${p.key}`}>عروض على هذا المنتج</h2>
          <div className="px-offers">
            {p.offers.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  chooseItem(p.key);
                  chooseOffer(o.id);
                  openCheckout();
                }}
              >
                <span className="po-pics" aria-hidden>
                  {p.colors.slice(0, Math.min(2, Math.max(1, o.quantity))).map((c) => (
                    <img key={c.key} src={c.src} alt="" width={40} height={72} loading="lazy" decoding="async" />
                  ))}
                </span>
                <span className="po-text">
                  <b>{o.title}</b>
                  <small>{o.quantity === 1 ? "قطعة واحدة" : `${o.quantity} قطع`} · شامل التوصيل</small>
                </span>
                <span className="po-price">
                  <b>{money(o.priceCents, currency)}</b>
                  <small>اطلب العرض</small>
                </span>
              </button>
            ))}
            {p.bundle && (
              <button
                type="button"
                onClick={() => {
                  chooseItem("bundle");
                  openCheckout();
                }}
              >
                <span className="po-pics" aria-hidden>
                  <img src="/product/rack/cut-open-700.webp" alt="" width={70} height={45} loading="lazy" decoding="async" />
                  <img src="/product/cut-black-700.webp" alt="" width={40} height={72} loading="lazy" decoding="async" />
                </span>
                <span className="po-text">
                  <b>{p.bundle.title}</b>
                  <small>القطعتان معاً · شامل التوصيل</small>
                </span>
                <span className="po-price">
                  <b>{money(p.bundle.priceCents, currency)}</b>
                  <small>اطلب العرض</small>
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {p.faqs.length > 0 && (
        <section className="px-block px-faq" aria-labelledby={`px-q-${p.key}`}>
          <h2 id={`px-q-${p.key}`}>أسئلة شائعة</h2>
          {p.faqs.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>
      )}

      {onNext && next && onPrev && prev && (
        <nav className="px-near" aria-label="منتجات أخرى">
          <button type="button" onClick={onPrev}>
            <span>السابق</span>
            <b>{prev.name}</b>
          </button>
          <button type="button" onClick={onNext}>
            <span>التالي</span>
            <b>{next.name}</b>
          </button>
        </nav>
      )}

      {zoom !== null && <Zoom pics={big.map((x) => ({ src: x.photo?.full ?? (x.pic && !x.pic.cut ? p.photos[0]?.full : x.pic?.src) ?? x.thumb, cut: !!x.pic?.cut }))} start={zoom} name={p.name} onClose={() => setZoom(null)} />}
    </article>
  );
}

/** Shown until the customer swipes once: a hand moving sideways over the picture. */
function SwipeHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("pm_swiped") || !matchMedia("(hover: none)").matches) return;
    } catch {
      return;
    }
    const a = setTimeout(() => setShow(true), 1400);
    const b = setTimeout(() => setShow(false), 6400);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  if (!show) return null;
  return (
    <span className="px-hint" aria-hidden>
      <svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.3 15a1.5 1.5 0 0 1 2.4-1.8L9 16" /></svg>
      اسحب يمين أو يسار للمنتج التالي
    </span>
  );
}

/** Full-screen pictures: swipe between them, tap to look closer. */
function Zoom({ pics, start, name, onClose }: { pics: { src: string; cut: boolean }[]; start: number; name: string; onClose: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [close, setClose] = useState<string | null>(null); // the tapped point while looking closer
  const [i, setI] = useState(start);
  useEffect(() => {
    const el = row.current;
    if (el) (el.children[start] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" as ScrollBehavior });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", key);
      document.body.style.overflow = was;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="px-zoom" role="dialog" aria-modal="true" aria-label={`صور ${name}`}>
      <div
        ref={row}
        className={`pz-row${close ? " is-close" : ""}`}
        onScroll={(e) => {
          const el = e.currentTarget;
          setI(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)));
        }}
      >
        {pics.map((x, k) => (
          <figure key={x.src + k} className={x.cut ? "is-cut" : ""}>
            <img
              src={x.src}
              alt={`${name}، صورة ${k + 1}`}
              loading={Math.abs(k - start) < 2 ? "eager" : "lazy"}
              decoding="async"
              style={k === i && close ? { transform: "scale(2.2)", transformOrigin: close } : undefined}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setClose((c) => (c ? null : `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`));
              }}
            />
          </figure>
        ))}
      </div>
      <button type="button" className="pz-close" onClick={onClose} aria-label="إغلاق" autoFocus>
        ×
      </button>
      {pics.length > 1 && <span className="pz-count" dir="ltr">{i + 1} / {pics.length}</span>}
    </div>,
    document.body,
  );
}
