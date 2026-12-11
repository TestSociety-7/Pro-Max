"use client";

import { useEffect, useRef, useState } from "react";
import { selectColor } from "../client";
import type { StageHandle } from "./scene";

// Cut-out photos of the two units (owner's photos, background removed).
const CUTS: Record<string, { src: string; srcHi: string; aspect: number }> = {
  // first picture of each colour's 360° turn rendered in Blender (the live stage swaps the pictures as it turns)
  black: { src: "/product/salad/black/turn/700/t00.webp", srcHi: "/product/salad/black/turn/1000/t00.webp", aspect: 1000 / 720 },
  beige: { src: "/product/salad/beige/turn/700/t00.webp", srcHi: "/product/salad/beige/turn/1000/t00.webp", aspect: 1000 / 720 },
};
// single units (owner's photos, background removed): the vacuum cleaner, the air fryer, the slow juicer and the electric cooker
const SINGLES = {
  vacuum: { key: "red", src: "/product/vacuum/turn/700/t00.webp", srcHi: "/product/vacuum/turn/1000/t00.webp", aspect: 560 / 1000, w: 392, h: 700 },
  fryer: { key: "steel", src: "/product/fryer/turn/700/t00.webp", srcHi: "/product/fryer/turn/1000/t00.webp", aspect: 1000 / 720, w: 700, h: 504 },
  // first picture of its 360° turn rendered in Blender (the live stage swaps the pictures as it turns)
  cooker: { key: "black", src: "/product/cooker/turn/700/t00.webp", srcHi: "/product/cooker/turn/1000/t00.webp", aspect: 1000 / 720, w: 700, h: 504 },
  juicer: { key: "silver", src: "/product/juicer/turn/700/t00.webp", srcHi: "/product/juicer/turn/1000/t00.webp", aspect: 1000 / 720, w: 700, h: 504 },
  mincer: { key: "steel", src: "/product/mincer/turn/700/t00.webp", srcHi: "/product/mincer/turn/1000/t00.webp", aspect: 1000 / 720, w: 700, h: 504 },
  // the gas hob: first picture of its 360° turn rendered in Blender (the live stage swaps the pictures as it turns)
  hob: { key: "black", src: "/product/hob/turn/700/t00.webp", srcHi: "/product/hob/turn/1000/t00.webp", aspect: 1000 / 720, w: 700, h: 504 },
};

type Swatch = { key: string; label: string; available: boolean };

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Hero stage. Always renders a static poster first (fast, works without JS or
 * WebGL, and is what reduced-motion users keep). When the browser can, the
 * real-time 3D turntable loads on top of it.
 */
export function ProductStage({ colors, accent, name, kind = "salad" }: { colors: Swatch[]; accent: string; name: string; kind?: "salad" | "vacuum" | "fryer" | "juicer" | "cooker" | "mincer" | "hob" }) {
  const one = kind === "salad" ? null : SINGLES[kind];
  const vac = !!one;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<StageHandle | null>(null);
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(colors[0]?.key ?? "black");
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData || !webglAvailable()) return;

    let disposed = false;
    const hi = window.devicePixelRatio * el.clientHeight > 1100;
    const stageColors = one
      ? [{ key: one.key, src: hi ? one.srcHi : one.src, aspect: one.aspect }]
      : colors
          .filter((c) => CUTS[c.key])
          .map((c) => ({ key: c.key, src: hi ? CUTS[c.key].srcHi : CUTS[c.key].src, aspect: CUTS[c.key].aspect }));

    import("./scene")
      .then(({ createStage }) =>
        createStage({ canvas: cv, container: el, colors: stageColors, accent, kind, onReady: () => !disposed && setLive(true) }),
      )
      .then((h) => {
        if (disposed) h.dispose();
        else handle.current = h;
      })
      .catch((err) => console.warn("3D stage unavailable, showing photo instead.", err));

    const onScroll = () => {
      const r = el.getBoundingClientRect();
      handle.current?.setScrollProgress(-r.top / Math.max(1, r.height));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const onColor = (e: Event) => {
      const k = String((e as CustomEvent).detail);
      setActive(k);
      handle.current?.focus(k);
    };
    if (!vac) window.addEventListener("promax:color", onColor);
    const onZoom = (e: Event) => setZoomed(Number((e as CustomEvent).detail) > 1.02);
    el.addEventListener("stage:zoom", onZoom);

    return () => {
      disposed = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("promax:color", onColor);
      el.removeEventListener("stage:zoom", onZoom);
      handle.current?.dispose();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`stage${live ? " is-live" : ""}${vac ? ` stage-vacuum stage-${kind}` : ""}`} ref={wrap}>
      {one ? (
        <div className="stage-poster" aria-hidden={live}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="poster-front"
            src={one.src}
            alt={name}
            width={one.w}
            height={one.h}
            fetchPriority="high"
            // until a product's turn pictures are published, its photo cut-out stands in
            onError={(e) => {
              const im = e.currentTarget;
              const cut = `/product/${kind}/cut-700.webp`;
              if (!im.src.endsWith(cut)) im.src = cut;
            }}
          />
        </div>
      ) : (
      <div className="stage-poster" aria-hidden={live}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="poster-back" src="/product/cut-beige-700.webp" alt="" width={404} height={700} fetchPriority="high" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="poster-front"
          src="/product/cut-black-700.webp"
          alt={`${name} باللونين الأسود والبيج`}
          width={388}
          height={700}
          fetchPriority="high"
        />
      </div>
      )}
      <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
      <div className="stage-ui">
        {!vac && (
        <div className="stage-swatches" role="radiogroup" aria-label="اختر اللون">
          {colors.map((c) => (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={active === c.key}
              className={`stage-swatch swatch-${c.key}`}
              onClick={() => selectColor(c.key)}
            >
              <span className="dot" aria-hidden />
              {c.label}
            </button>
          ))}
        </div>
        )}
        {live && <p className="stage-hint">اسحب لتدوير المنصّة</p>}
      </div>
      {live && (
        <div className="zoom-ui">
          <p className={`zoom-hint${zoomed ? " is-zoomed" : ""}`} aria-hidden>
            {zoomed ? "حرّك بإصبعك لتدوير المنتج" : "قرّب بإصبعين · اسحب للتدوير"}
          </p>
          <button
            type="button"
            className="zoom-btn"
            onClick={() => handle.current?.zoomTo(zoomed ? 1 : 2)}
            aria-label={zoomed ? "تصغير" : "تكبير المنتج"}
            aria-pressed={zoomed}
          >
            <ZoomIcon out={zoomed} />
          </button>
        </div>
      )}
    </div>
  );
}

export function ZoomIcon({ out }: { out: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20M7.5 10.5h6" />
      {!out && <path d="M10.5 7.5v6" />}
    </svg>
  );
}
