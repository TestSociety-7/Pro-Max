"use client";

import { flow, t } from "./lang";
import { useEffect, useState } from "react";
import { Price } from "./Price";
import { AddToCart } from "./cartui";
import { openProduct } from "./open";

const COLOR_EVENT = "promax:color";

function selectColor(key: string) {
  window.dispatchEvent(new CustomEvent(COLOR_EVENT, { detail: key }));
}

export function useSelectedColor(initial: string): [string, (k: string) => void] {
  const [color, setColor] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setColor(String((e as CustomEvent).detail));
    window.addEventListener(COLOR_EVENT, on);
    return () => window.removeEventListener(COLOR_EVENT, on);
  }, []);
  return [
    color,
    (k: string) => {
      setColor(k);
      selectColor(k);
    },
  ];
}

/**
 * [data-reveal] parts rise softly into place, one after the other, when the customer scrolls down to
 * them (person 2026-12-23). Nothing is ever hidden while it waits: the movement starts only at the
 * moment a part comes on screen, so it is there without JavaScript and when scrolling fast.
 */
export function RevealController() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("motion");
    const waiting = new WeakSet<Element>();
    const io = new IntersectionObserver((entries) => {
      const rise: IntersectionObserverEntry[] = [];
      for (const e of entries) {
        if (!e.isIntersecting) {
          waiting.add(e.target);
          continue;
        }
        io.unobserve(e.target);
        e.target.classList.add("in");
        // what was on screen from the start, or is met while scrolling up, stays still
        if (waiting.has(e.target) && e.boundingClientRect.top > innerHeight * 0.4) rise.push(e);
      }
      rise
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || flow() * (b.boundingClientRect.left - a.boundingClientRect.left))
        .forEach((e, i) =>
          e.target.animate([{ opacity: 0, transform: "translateY(34px) scale(0.985)" }, { opacity: 1, transform: "none" }], { duration: 620, delay: Math.min(i, 4) * 75, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }),
        );
    });
    let raf = 0;
    const watch = () => {
      raf = 0;
      document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => io.observe(el));
    };
    watch();
    // product pages and filters bring in new parts
    const mo = new MutationObserver(() => (raf ||= requestAnimationFrame(watch)));
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return null;
}

/**
 * The one bar at the bottom of a product page on phones: all products, price, into the cart, order.
 * It takes the place of the store's own bar there, so nothing covers the product twice.
 */
export function StickyOrder({ p, open }: { /** the store takes orders now */ open: boolean; p: { key: string; price: string; was: string; open: boolean; soldOut: boolean; max: number; colors: { key: string; available: boolean }[] } }) {
  const [show, setShow] = useState(false);
  const [color] = useSelectedColor(p.colors.find((c) => c.available)?.key ?? "");
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 350);
    return () => clearTimeout(t);
  }, []);
  const home = () => openProduct("home");
  return (
    <div className={`sticky-order sticky-buy${show ? " show" : ""}`} inert={!show}>
      <button type="button" className="sb-icon" onClick={home} aria-label={t("كل المنتجات")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z" />
        </svg>
      </button>
      <div className="sticky-price">
        <strong>{p.price ? <Price text={p.price} was={p.was} /> : t("السعر يُعلن قريباً")}</strong>
        <small>{p.soldOut ? t("نفدت الكمية") : t("الدفع عند الاستلام")}</small>
      </div>
      {p.soldOut ? (
        <button type="button" className="btn btn-ghost sb-go" onClick={home}>
          {t("كل المنتجات")}
        </button>
      ) : (
        <>
          {p.open && <AddToCart k={p.key} color={p.colors.length ? color : ""} max={p.max} icon className="sb-icon" />}
          <a className="btn btn-primary sb-go" href="#order">
            {open ? t("اطلب الآن") : t("تواصل معنا")}
          </a>
        </>
      )}
    </div>
  );
}

