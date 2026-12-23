"use client";

import { flow, t } from "./lang";
import { useEffect, useState } from "react";
import { Price } from "./Price";
import { ParcelIcon, useOrderCount } from "./CustomerApp";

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
 * Phone buy bar fixed at the bottom of the product page, like the big shopping apps:
 * product photo, name and price on one side, «اطلب الآن» on the other. It stays in view
 * the whole time (it slides in just after the page opens).
 */
export function StickyOrder({ price, open, name = "", img = "", was = "" }: { price: string; open: boolean; name?: string; img?: string; was?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={`sticky-order sticky-buy${show ? " show" : ""}`} aria-hidden={!show}>
      {img && (
        <span className="sb-pic" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt="" width={44} height={44} loading="lazy" />
        </span>
      )}
      <div className="sticky-price">
        {name ? <span className="sb-name">{name}</span> : <span className="sticky-label">{t("الدفع عند الاستلام")}</span>}
        <strong>
          <Price text={price} was={was} />
        </strong>
        {name && <span className="sticky-label">{t("الدفع عند الاستلام")}</span>}
      </div>
      <div className="sticky-actions">
        <StickyTrack show={show} />
        <a className="btn btn-primary sb-go" href="#order" tabIndex={show ? 0 : -1}>
          {open ? t("اطلب الآن") : t("تواصل معنا")}
        </a>
      </div>
    </div>
  );
}

/** «طلباتي / تتبّع طلبك» beside the order button in the phone bar. */
function StickyTrack({ show }: { show: boolean }) {
  const n = useOrderCount();
  return (
    <a className="sticky-track" href="/track" tabIndex={show ? 0 : -1} aria-label={n ? t("طلباتي ({0})", n) : t("تتبّع طلبك")}>
      <ParcelIcon />
      <span>{n ? t("طلباتي") : t("تتبّع")}</span>
      {n > 0 && <span className="mo-count">{n}</span>}
    </a>
  );
}

