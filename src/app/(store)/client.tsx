"use client";

import { t } from "./lang";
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

/** Reveals [data-reveal] elements as they scroll into view. Content is visible without JS. */
export function RevealController() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    root.classList.add("motion");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    const watch = () => document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => io.observe(el));
    watch();
    // product pages swap in new sections; reveal those too
    const mo = new MutationObserver(watch);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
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

