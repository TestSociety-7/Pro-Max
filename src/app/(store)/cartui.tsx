"use client";
/* eslint-disable @next/next/no-img-element */
// «سلتي»: the cart sheet, the «تمت الإضافة» toast, the product flying into the cart,
// the cart button in the top bar and «أضف للسلة» buttons.

import { useEffect, useRef, useState } from "react";
import { cartTotals } from "@/lib/cart";
import { ADDED, OPEN_CART, addToCart, openCart, removeLine, setLine, useCart } from "./cart";
import { chooseItem } from "./rack";
import { openCheckout } from "./checkout";
import { useSelectedColor } from "./client";

export type CartProduct = {
  name: string;
  img: string;
  cut: boolean;
  priceCents: number;
  incl: boolean;
  inclAll: boolean;
  max: number;
  orderable: boolean;
  colors: { key: string; label: string }[];
};
export type CartInfo = {
  products: Record<string, CartProduct>;
  currency: string;
  insideCents: number;
  /** fee of the cheapest area, for the estimate in the sheet */
  zoneFeeCents: number;
  freeFromCents: number;
};

export function money(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat("ar", { style: "currency", currency, maximumFractionDigits: cents % 100 ? 2 : 0, numberingSystem: "latn" } as Intl.NumberFormatOptions).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(0)} ${currency}`;
  }
}

/** The cart's lines that can still be ordered, with their product. */
export function useCartLines(info: CartInfo) {
  const list = useCart();
  const lines = list
    .map((e, i) => ({ e, i, p: info.products[e.k] }))
    .filter((l): l is { e: typeof l.e; i: number; p: CartProduct } => !!l.p && l.p.orderable);
  const totals = cartTotals(
    lines.map((l) => ({ qty: l.e.q, priceCents: l.p.priceCents, incl: l.p.incl, inclAll: l.p.inclAll })),
    info.insideCents,
    info.zoneFeeCents,
    info.freeFromCents,
  );
  return { list, lines, totals };
}

export function CartIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 4h2.2l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6.1" />
      <circle cx="9.5" cy="20" r="1.3" />
      <circle cx="17" cy="20" r="1.3" />
    </svg>
  );
}

/** Count bubble that bounces when something is added. */
export function CartCount({ className = "" }: { className?: string }) {
  const list = useCart();
  const n = list.reduce((s, e) => s + e.q, 0);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    const on = () => setTimeout(() => setBump((b) => b + 1), 650);
    window.addEventListener(ADDED, on);
    return () => window.removeEventListener(ADDED, on);
  }, []);
  if (!n) return null;
  return (
    <span key={bump} className={`cart-count${bump ? " is-bump" : ""} ${className}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Cart button for the top bar. */
export function TopCart() {
  return (
    <button type="button" className="top-cart" data-cart-target onClick={openCart} aria-label="سلتي">
      <CartIcon />
      <CartCount />
    </button>
  );
}

/** «أضف للسلة» for a product page or a card. */
export function AddToCart({ k, color = "", max = 10, label = "أضف للسلة", className = "btn btn-ghost btn-large add-cart" }: { k: string; color?: string; max?: number; label?: string; className?: string; img?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`${className}${done ? " is-done" : ""}`}
      onClick={(e) => {
        // the salad maker's page passes its chosen colour through data-color
        // on a product page the product itself lifts off the 3D stage and flies to the cart
        const stage = e.currentTarget.closest(".hero")?.querySelector(".hero-stage");
        const sr = stage?.getBoundingClientRect();
        const from = sr && sr.bottom > 80 ? new DOMRect(sr.left + sr.width * 0.3, Math.max(70, sr.top + sr.height * 0.3), sr.width * 0.4, sr.height * 0.4) : e.currentTarget.getBoundingClientRect();
        addToCart(k, color, 1, max, from);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
    >
      <CartIcon size={20} />
      {done ? "تمت الإضافة ✓" : label}
    </button>
  );
}

/** Toast + flying product + the cart sheet. Rendered once on the store page. */
export function CartLayer({ info }: { info: CartInfo }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ name: string; img: string; n: number } | null>(null);
  const toastTimer = useRef<number>(0);
  const { lines, totals } = useCartLines(info);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onAdded = (ev: Event) => {
      const d = (ev as CustomEvent).detail as { k: string; c: string; from: { x: number; y: number } | null };
      const p = info.products[d.k];
      if (!p) return;
      setToast((t) => ({ name: p.name, img: p.img, n: (t?.n ?? 0) + 1 }));
      clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 2800);
      if (d.from) fly(p.img, d.from);
    };
    window.addEventListener(OPEN_CART, onOpen);
    window.addEventListener(ADDED, onAdded);
    return () => {
      window.removeEventListener(OPEN_CART, onOpen);
      window.removeEventListener(ADDED, onAdded);
    };
  }, [info]);

  // the page behind does not scroll while the sheet is open; Escape closes it
  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    sheetRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const checkout = () => {
    setOpen(false);
    chooseItem("cart");
    setTimeout(openCheckout, 80);
  };
  const shop = () => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent("promax:open-product", { detail: "home" }));
  };

  return (
    <>
      {toast && (
        <div className="cart-toast" role="status" key={toast.n}>
          <span className="ct-pic">
            <img src={toast.img} alt="" />
          </span>
          <span className="ct-text">
            <small>تمت الإضافة إلى السلة</small>
            <strong>{toast.name}</strong>
          </span>
          <button type="button" onClick={() => { setToast(null); setOpen(true); }}>
            عرض السلة
          </button>
        </div>
      )}

      {open && (
        <div className="cart-sheet-bg" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="cart-sheet" role="dialog" aria-modal="true" aria-labelledby="cart-title" tabIndex={-1} ref={sheetRef}>
            <span className="cs-grip" aria-hidden />
            <header className="cs-head">
              <h2 id="cart-title">
                سلتي {totals.units > 0 && <span className="cs-units">{totals.units} قطعة</span>}
              </h2>
              <button type="button" className="cs-close" onClick={() => setOpen(false)} aria-label="إغلاق">
                ×
              </button>
            </header>

            {lines.length === 0 ? (
              <div className="cs-empty">
                <span className="cs-empty-ic" aria-hidden>
                  <CartIcon size={46} />
                </span>
                <h3>سلتك فارغة</h3>
                <p>أضف المنتجات التي تعجبك، واطلبها كلها مرة واحدة بتوصيل واحد.</p>
                <button type="button" className="btn btn-primary" onClick={shop}>
                  تسوّق الآن
                </button>
              </div>
            ) : (
              <>
                <ul className="cs-lines">
                  {lines.map(({ e, i, p }) => (
                    <li key={`${e.k}:${e.c}`} className="cs-line">
                      <span className={`cs-pic${p.cut ? "" : " is-photo"}`}>
                        <img src={e.k === "salad" && e.c === "beige" ? "/product/cut-beige-700.webp" : p.img} alt="" />
                      </span>
                      <div className="cs-info">
                        <strong>{p.name}</strong>
                        {p.colors.length > 1 && (
                          <div className="cs-colors" role="radiogroup" aria-label="اللون">
                            {p.colors.map((c) => (
                              <button key={c.key} type="button" role="radio" aria-checked={e.c === c.key} className={`cs-color swatch-${c.key}`} onClick={() => setLine(i, { c: c.key })}>
                                <span className="dot" aria-hidden />
                                {c.label}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="cs-row">
                          <div className="cs-qty">
                            <button type="button" onClick={() => (e.q > 1 ? setLine(i, { q: e.q - 1 }) : removeLine(i))} aria-label="أقل">
                              −
                            </button>
                            <span aria-live="polite">{e.q}</span>
                            <button type="button" onClick={() => setLine(i, { q: Math.min(p.max, e.q + 1) })} disabled={e.q >= p.max} aria-label="أكثر">
                              +
                            </button>
                          </div>
                          <span className="cs-price">{money(p.priceCents * e.q, info.currency)}</span>
                        </div>
                      </div>
                      <button type="button" className="cs-remove" onClick={() => removeLine(i)} aria-label={`حذف ${p.name}`}>
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="cs-sum">
                  <div>
                    <span>المنتجات</span>
                    <span>{money(totals.fullCents, info.currency)}</span>
                  </div>
                  {totals.savedCents > 0 && (
                    <div className="cs-save">
                      <span>توفير: توصيل واحد لكل الطلب</span>
                      <span>−{money(totals.savedCents, info.currency)}</span>
                    </div>
                  )}
                  <div>
                    <span>التوصيل</span>
                    <span>{totals.extraDeliveryCents ? money(totals.extraDeliveryCents, info.currency) : totals.deliveryInPrice ? "مشمول في السعر" : "مجاني"}</span>
                  </div>
                  <div className="cs-total">
                    <span>الإجمالي عند الاستلام</span>
                    <strong>{money(totals.totalCents, info.currency)}</strong>
                  </div>
                  <small>السعر شامل التوصيل. تختار منطقتك في الخطوة التالية.</small>
                </div>
                <div className="cs-actions">
                  <button type="button" className="btn btn-primary btn-block cs-go" onClick={checkout}>
                    إتمام الطلب · {money(totals.totalCents, info.currency)}
                  </button>
                  <button type="button" className="btn btn-ghost btn-block" onClick={shop}>
                    متابعة التسوق
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The product photo flies along a curve into the cart icon: it lifts off, arcs high over
 * the page with a glowing trail, shrinks as it drops into the cart, the cart swallows it
 * (bounce + «+1») and a burst of sparks marks the landing.
 */
function fly(src: string, from: { x: number; y: number }) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const targets = [...document.querySelectorAll<HTMLElement>("[data-cart-target]")].filter((t) => t.offsetParent);
  const t = targets.find((x) => x.closest(".app-bar")) ?? targets[0];
  if (!t) return;
  const r = t.getBoundingClientRect();
  const end = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  // control point of the curve: well above the higher of the two ends, pulled sideways
  const ctrl = {
    x: from.x + (end.x - from.x) * 0.25 + (end.x > from.x ? -60 : 60),
    y: Math.max(40, Math.min(from.y, end.y) - Math.max(160, Math.abs(end.y - from.y) * 0.45)),
  };
  const STEPS = 28;
  const DUR = 1050;
  const path = Array.from({ length: STEPS + 1 }, (_, i) => {
    const k = i / STEPS;
    const u = 1 - k;
    return { k, x: u * u * from.x + 2 * u * k * ctrl.x + k * k * end.x, y: u * u * from.y + 2 * u * k * ctrl.y + k * k * end.y };
  });
  const SIZE = 120;
  const frames = path.map(({ k, x, y }) => {
    const scale = k < 0.18 ? 0.55 + (k / 0.18) * 0.65 : 1.2 - (k - 0.18) * (1.02 / 0.82);
    return {
      transform: `translate(${x - SIZE / 2}px, ${y - SIZE / 2}px) scale(${scale.toFixed(3)}) rotate(${(k * -28).toFixed(1)}deg)`,
      opacity: k < 0.08 ? k / 0.08 : k > 0.92 ? 0.35 : 1,
    };
  });
  const easing = "cubic-bezier(.45,.05,.35,1)";

  // the glowing trail: small sparks that follow the same curve a little behind
  for (let i = 1; i <= 6; i++) {
    const dot = document.createElement("i");
    dot.className = "fly-trail";
    dot.style.setProperty("--s", String(1 - i * 0.12));
    document.body.appendChild(dot);
    dot
      .animate(
        path.map(({ k, x, y }) => ({ transform: `translate(${x}px, ${y}px)`, opacity: k < 0.1 || k > 0.9 ? 0 : 0.9 - i * 0.12 })),
        { duration: DUR, delay: i * 55, easing, fill: "backwards" },
      )
      .finished.finally(() => dot.remove());
  }

  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = "fly-pic";
  img.style.left = "0";
  img.style.top = "0";
  document.body.appendChild(img);
  // the cart opens up a little just before the product reaches it
  setTimeout(() => t.classList.add("is-catching"), DUR * 0.7);
  const a = img.animate(frames, { duration: DUR, easing, fill: "forwards" });
  a.onfinish = () => {
    img.remove();
    t.classList.remove("is-catching");
    // a burst of sparks where it lands
    for (let i = 0; i < 12; i++) {
      const s = document.createElement("i");
      s.className = "cart-burst";
      s.style.left = `${end.x}px`;
      s.style.top = `${end.y}px`;
      document.body.appendChild(s);
      const ang = (i / 12) * Math.PI * 2;
      const d = 26 + (i % 3) * 10;
      s.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(ang) * d}px, ${Math.sin(ang) * d}px) scale(0.2)`, opacity: 0 }], { duration: 560, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => s.remove();
    }
    // «+1» rises from the cart
    const plus = document.createElement("b");
    plus.className = "cart-plus";
    plus.textContent = "+1";
    plus.style.left = `${end.x}px`;
    plus.style.top = `${r.top}px`;
    document.body.appendChild(plus);
    plus.animate([{ transform: "translate(-50%, 0) scale(.6)", opacity: 0 }, { transform: "translate(-50%, -26px) scale(1.1)", opacity: 1, offset: 0.35 }, { transform: "translate(-50%, -46px) scale(1)", opacity: 0 }], { duration: 900, easing: "ease-out" }).onfinish = () => plus.remove();
    t.classList.remove("is-hit");
    void t.offsetWidth;
    t.classList.add("is-hit");
    // a light tap on phones that support it (Android); iPhone ignores this
    try {
      navigator.vibrate?.(18);
    } catch {}
  };
}

/** «أضف للسلة» on the salad maker's page: adds the colour chosen on the page. */
export function SaladAddToCart({ first, max, img }: { first: string; max: number; img: string }) {
  const [color] = useSelectedColor(first);
  return <AddToCart k="salad" color={color} max={max} img={img} />;
}
