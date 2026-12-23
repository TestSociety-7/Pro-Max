"use client";
/* eslint-disable @next/next/no-img-element */
// The big banner (person 2026-12-22: no 3D): every product as a full photo with a few words, so
// whatever the admin uploads is ready for it. Swipes by hand; moves by itself until it is touched.
import { useEffect, useRef, useState } from "react";
import { orderNow, type CatalogItem } from "./catalog";
import { openProduct } from "./open";
import { Price } from "./Price";
import { HelloName } from "./CustomerApp";
import { t } from "./lang";
import { MAX_BANNER } from "@/lib/content";

const HOLD = 5200;

export function Banner({ items }: { items: CatalogItem[] }) {
  const list = items
    .filter((i) => i.banner && !i.soldOut && i.img)
    .sort((a, b) => a.bannerAt - b.bannerAt)
    .slice(0, MAX_BANNER);
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(false);
  const n = list.length;

  const go = (i: number, smooth = true) => {
    const el = rail.current;
    const to = el?.children[(i + n) % n] as HTMLElement | undefined;
    if (el && to) el.scrollTo({ left: to.offsetLeft, behavior: smooth ? "smooth" : "instant" });
  };

  // it only moves while it is on screen and nobody has touched it
  useEffect(() => {
    const el = rail.current;
    if (!el || n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let touched = false;
    const io = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !touched), { threshold: 0.6 });
    const stop = () => {
      touched = true;
      setAuto(false);
    };
    io.observe(el);
    el.addEventListener("pointerdown", stop, { passive: true });
    el.addEventListener("wheel", stop, { passive: true });
    el.addEventListener("focusin", stop);
    return () => {
      io.disconnect();
      el.removeEventListener("pointerdown", stop);
      el.removeEventListener("wheel", stop);
      el.removeEventListener("focusin", stop);
    };
  }, [n]);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => document.visibilityState === "visible" && go(at + 1), HOLD);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, at]);

  // hidden by the admin, or nothing left to show: the search starts right under the bar
  if (!n)
    return (
      <div className="bn-none">
        <HelloName />
      </div>
    );
  return (
    <section className="bn" aria-roledescription="carousel" aria-label={t("منتجاتنا")}>
      <HelloName />
      <div
        className="bn-rail"
        ref={rail}
        onScroll={(e) => {
          const i = Math.round(Math.abs(e.currentTarget.scrollLeft) / Math.max(1, e.currentTarget.clientWidth));
          if (i !== at) setAt(i);
        }}
      >
        {list.map((it, i) => (
          <article key={it.key} className={`bn-slide${i === at ? " is-on" : ""}${it.cut && !it.bannerPic ? " is-cut" : ""}`} aria-hidden={i !== at} inert={i !== at}>
            <button type="button" className="bn-pic" onClick={(e) => openProduct(it.key, e.currentTarget.querySelector("img"))} aria-label={t("تفاصيل {0}", it.name)}>
              {/* the first one with the page, the next when its turn is near */}
              {(i <= at + 1 || i === n - 1) && <img src={it.bannerPic?.full ?? it.full} alt="" width={it.bannerPic?.w ?? it.imageSize[0]} height={it.bannerPic?.h ?? it.imageSize[1]} fetchPriority={i === 0 ? "high" : "low"} decoding="async" />}
            </button>
            {!it.cut || it.bannerPic ? (i <= at + 1 || i === n - 1) && <img className="ph-bk" src={it.bannerPic?.full ?? it.full} alt="" aria-hidden loading="lazy" decoding="async" /> : null}
            <div className="bn-copy">
              <h2>{it.phrase}</h2>
              <p>
                {it.phrase !== it.name && <span>{it.name}</span>}
                {it.price && <Price text={it.price} was={it.was} />}
              </p>
              <div className="bn-act">
                {it.open && (
                  <button type="button" className="btn btn-primary" onClick={() => orderNow(it.key)}>
                    {t("اطلب الآن")}
                  </button>
                )}
                <button type="button" className="btn bn-more" onClick={(e) => openProduct(it.key, e.currentTarget.closest("article")?.querySelector(".bn-pic img"))}>
                  {t("التفاصيل")}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {n > 1 && (
        <div className="bn-bars">
          {list.map((it, i) => (
            <button key={it.key} type="button" className={i === at ? `is-on${auto ? " is-auto" : ""}` : i < at ? "is-past" : ""} onClick={() => (setAuto(false), go(i))} aria-label={it.name} aria-current={i === at || undefined}>
              <i style={{ animationDuration: `${HOLD}ms` }} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
