"use client";
/* eslint-disable @next/next/no-img-element */
// The product page (person 2026-12-22): no 3D and no long stories, one simple layout for every
// product, so anything added from the admin looks like the rest without a programmer.
// The photo fills the top, then name, price, buy and short facts. Moving between products
// (swipe, arrows) is handled by ProductPages in shop.tsx.

import { t } from "./lang";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FaqItem } from "@/lib/content";
import { AddToCart } from "./cartui";
import { openCheckout } from "./checkout";
import { Countdown } from "./Countdown";
import { useSelectedColor } from "./client";
import { FeatureIcon, type FeatureIconName } from "./FeatureIcon";
import { BellIcon, CashIcon, ShieldIcon, VanIcon } from "./icons";
import { chooseOffer, money, type BundleView, type OfferView } from "./offers";
import { Price } from "./Price";
import { PromoTags, StateTag } from "./Tags";
import { chooseItem } from "./open";
import { ShareButton, VideoShareButton } from "./shop";

type Pic = { src: string; full: string; w: number; h: number; cut: boolean };
export type Photo = { full: string; thumb: string; w: number; h: number };
export type Video = { n: number; title: string; src: string; poster: string; w: number; h: number };
type ColorPic = { key: string; label: string; available: boolean; src: string; w: number; h: number };

export type ProductView = {
  key: string;
  name: string;
  /** short name under the round tab */
  tab: string;
  intro: string;
  price: string;
  was: string;
  save: string;
  /** when the price goes back (ms), 0 = no end */
  endsAt: number;
  badge: string;
  hot: boolean;
  soldOut: boolean;
  open: boolean;
  max: number;
  pic: Pic;
  photos: Photo[];
  videos: Video[];
  /** the icon is picked from the Arabic text, before it is translated */
  features: { icon: FeatureIconName; text: string }[];
  /** «2500 واط», «18 برنامج»… shown big */
  facts: { n: string; unit: string }[];
  /** "" = not shown */
  warranty: string;
  isNew: boolean;
  colors: ColorPic[];
  offers: OfferView[];
  bundle: BundleView | null;
  faqs: FaqItem[];
};

type Slide = { id: string; thumb: string; full: string; w: number; h: number; cut: boolean; video?: Video };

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
  const colored = p.colors.find((c) => c.key === color);
  const pics: Slide[] = [
    // the chosen colour first, then the main picture, then the rest; the same photo only once
    ...(colored ? [{ id: colored.src, thumb: colored.src, full: colored.src, w: colored.w, h: colored.h, cut: false }] : []),
    { id: p.pic.full, thumb: p.pic.src, full: p.pic.full, w: p.pic.w, h: p.pic.h, cut: p.pic.cut },
    ...p.photos.map((x) => ({ id: x.full, thumb: x.thumb, full: x.full, w: x.w, h: x.h, cut: false })),
  ].filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i);
  const slides: Slide[] = [...pics, ...p.videos.map((v) => ({ id: `v${v.n}`, thumb: v.poster, full: v.poster, w: v.w, h: v.h, cut: false, video: v }))];
  const [on, setOn] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    if (!startVideo) return;
    const i = slides.findIndex((x) => x.video?.n === startVideo);
    if (i > 0) setOn(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startVideo]);
  const s = slides[Math.min(on, slides.length - 1)];
  // «شوهد مؤخراً» on the home page
  useEffect(() => {
    try {
      const was = JSON.parse(localStorage.getItem("pm_seen") ?? "[]");
      localStorage.setItem("pm_seen", JSON.stringify([p.key, ...(Array.isArray(was) ? was : []).filter((k) => k !== p.key)].slice(0, 10)));
    } catch {}
  }, [p.key]);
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
    <article className="pd" aria-labelledby={`pd-${p.key}`}>
      <div className="pd-media">
        <div className={`pd-stage${s.cut ? " is-cut" : ""}${s.video ? " on-video" : ""}`}>
          {slides.map((x, i) =>
            // only the slide on screen and its neighbours are drawn, so the page stays light
            Math.abs(i - on) > 1 ? null : (
              <div key={x.id} className={`pd-slide${i === on ? " is-on" : ""}`} aria-hidden={i !== on} inert={i !== on}>
                {x.video ? (
                  <video src={x.video.src} poster={x.video.poster} width={x.w} height={x.h} controls playsInline preload="none" aria-label={x.video.title} />
                ) : (
                  <button type="button" onClick={() => setZoom(i)} aria-label={t("تكبير صورة {0}", p.name)}>
                    <img className={`pd-pic${x.cut ? " is-cut" : ""}`} src={x.full} alt={i === 0 ? p.name : t("{0}، صورة {1}", p.name, i + 1)} width={x.w} height={x.h} fetchPriority={i === 0 ? "high" : undefined} decoding="async" />
                    {!x.cut && <img className="ph-bk" src={x.full} alt="" aria-hidden decoding="async" />}
                  </button>
                )}
              </div>
            ),
          )}
          <span className="pd-share">{s.video ? <VideoShareButton item={p.key} n={s.video.n} name={s.video.title} /> : <ShareButton item={p.key} name={p.name} />}</span>
          {onPrev && prev && (
            <button type="button" className="pd-arrow is-prev" onClick={onPrev} aria-label={t("المنتج السابق: {0}", prev.name)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          )}
          {onNext && next && (
            <button type="button" className="pd-arrow is-next" onClick={onNext} aria-label={t("المنتج التالي: {0}", next.name)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
          )}
          {onNext && <SwipeHint />}
          {total > 1 && <span className="pd-count" dir="ltr">{at + 1} / {total}</span>}
        </div>
      </div>

      <div className="pd-info">
        <div className="pd-tags">
          <StateTag m={{ ...p, save: "" }} />
          <PromoTags m={{ ...p, endsAt: 0 }} />
        </div>
        <h1 id={`pd-${p.key}`}>{p.name}</h1>
        <div className="pd-price">
          {p.price ? (
            <>
              <Price text={p.price} was={p.was} />
              {p.was && <em>{t("وفّر {0}", p.save)}</em>}
              <small>{t("شامل التوصيل")}</small>
            </>
          ) : (
            <span className="pd-soon">{t("السعر يُعلن قريباً")}</span>
          )}
        </div>
        {slides.length > 1 && (
          <div className="pd-thumbs" ref={thumbs} data-noswipe role="group" aria-label={t("صور {0}", p.name)}>
            {slides.map((x, i) => (
              <button key={x.id} type="button" className={x.cut ? "is-cut" : ""} aria-pressed={i === on} onClick={() => show(i)} aria-label={x.video ? x.video.title : t("الصورة {0}", i + 1)}>
                <img src={x.thumb} alt="" width={64} height={64} loading="lazy" decoding="async" />
                {x.video && (
                  <span aria-hidden>
                    <svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {p.endsAt > 0 && !p.soldOut && (
          <div className="pd-ends">
            <span>{t("ينتهي العرض خلال")}</span>
            <Countdown to={p.endsAt} />
          </div>
        )}
        {p.intro && <p className="pd-intro">{p.intro}</p>}
        {p.facts.length > 0 && (
          <ul className="pd-facts" aria-label={t("أهم الأرقام")}>
            {p.facts.map((x) => (
              <li key={x.unit}>
                <b dir="ltr">{x.n}</b> {x.unit}
              </li>
            ))}
          </ul>
        )}
        {p.colors.length > 1 && (
          <div className="pd-colors" role="radiogroup" aria-label={t("اللون")}>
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
                {!c.available && <small>{t("نفد")}</small>}
              </button>
            ))}
          </div>
        )}
        {p.soldOut ? (
          <p className="pd-out" role="status">{t("نفدت الكمية حالياً. اضغط القلب في الصفحة الرئيسية ليبقى في مفضلتك.")}</p>
        ) : (
          <div className="pd-buy">
            <a className="btn btn-primary btn-large" href="#order">
              {t("اطلب الآن")}
            </a>
            {p.open && <AddToCart k={p.key} color={color} max={p.max} />}
          </div>
        )}
        <ul className={`pd-trust${p.warranty ? " n4" : ""}`}>
          <li>
            <CashIcon />
            <b>{t("الدفع عند الاستلام")}</b>
          </li>
          <li>
            <VanIcon />
            <b>{t("توصيل سريع لباب بيتك")}</b>
          </li>
          <li>
            <BellIcon />
            <b>{t("إشعار بكل خطوة")}</b>
          </li>
          {p.warranty && (
            <li>
              <ShieldIcon />
              <b>{t("كفالة {0}", p.warranty)}</b>
            </li>
          )}
        </ul>
      </div>

      {p.features.length > 0 && (
        <section className="pd-block" data-reveal aria-labelledby={`pd-f-${p.key}`}>
          <h2 id={`pd-f-${p.key}`}>{t("المميزات")}</h2>
          <ul className="pd-features">
            {p.features.map((f) => (
              <li key={f.text}>
                <FeatureIcon name={f.icon} />
                {f.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(p.offers.length > 0 || p.bundle) && (
        <section className="pd-block" data-reveal aria-labelledby={`pd-o-${p.key}`}>
          <h2 id={`pd-o-${p.key}`}>{t("عروض على هذا المنتج")}</h2>
          <div className="pd-offers">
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
                    <img key={c.key} src={c.src} alt="" width={56} height={70} loading="lazy" decoding="async" />
                  ))}
                </span>
                <span className="po-text">
                  <b>{o.title}</b>
                  <small>{o.quantity === 1 ? t("قطعة واحدة") : t("{0} قطع", o.quantity)}</small>
                  {o.endsAt > 0 && <Countdown to={o.endsAt} line />}
                </span>
                <span className="po-price">
                  <Price text={money(o.priceCents, currency)} was={o.wasCents ? money(o.wasCents, currency) : ""} />
                  <small>{t("اطلب العرض")}</small>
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
                  {p.bundle.imgs.map((src) => (
                    <img key={src} src={src} alt="" width={56} height={70} loading="lazy" decoding="async" />
                  ))}
                </span>
                <span className="po-text">
                  <b>{p.bundle.title}</b>
                  <small>{t("القطعتان معاً")}</small>
                  {p.bundle.endsAt > 0 && <Countdown to={p.bundle.endsAt} line />}
                </span>
                <span className="po-price">
                  <Price text={money(p.bundle.priceCents, currency)} was={p.bundle.wasCents ? money(p.bundle.wasCents, currency) : ""} />
                  <small>{t("اطلب العرض")}</small>
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {p.faqs.length > 0 && (
        <section className="pd-block pd-faq" data-reveal aria-labelledby={`pd-q-${p.key}`}>
          <h2 id={`pd-q-${p.key}`}>{t("أسئلة شائعة")}</h2>
          {p.faqs.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>
      )}

      {onNext && next && onPrev && prev && (
        <nav className="pd-near" data-reveal aria-label={t("منتجات أخرى")}>
          <button type="button" onClick={onPrev}>
            <img src={prev.pic.src} alt="" width={64} height={64} loading="lazy" decoding="async" className={prev.pic.cut ? "is-cut" : ""} />
            <span>{t("السابق")}<b>{prev.name}</b></span>
          </button>
          <button type="button" onClick={onNext}>
            <span>{t("التالي")}<b>{next.name}</b></span>
            <img src={next.pic.src} alt="" width={64} height={64} loading="lazy" decoding="async" className={next.pic.cut ? "is-cut" : ""} />
          </button>
        </nav>
      )}

      {zoom !== null && <Zoom pics={pics.map((x) => ({ src: x.full, cut: x.cut }))} start={zoom} name={p.name} onClose={() => setZoom(null)} />}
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
    <span className="pd-hint" aria-hidden>
      <svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.3 15a1.5 1.5 0 0 1 2.4-1.8L9 16" /></svg>
      {t("اسحب يمين أو يسار للمنتج التالي")}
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
    <div className="pd-zoom" role="dialog" aria-modal="true" aria-label={t("صور {0}", name)}>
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
              alt={t("{0}، صورة {1}", name, k + 1)}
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
      <button type="button" className="pz-close" onClick={onClose} aria-label={t("إغلاق")} autoFocus>
        ×
      </button>
      {pics.length > 1 && <span className="pz-count" dir="ltr">{i + 1} / {pics.length}</span>}
    </div>,
    document.body,
  );
}
