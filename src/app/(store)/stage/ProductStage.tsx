"use client";

import { useEffect, useRef, useState } from "react";
import { selectColor } from "../client";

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

const TURN_FRAMES = 36;

/**
 * Hero stage: a 360° turn rendered in Blender, shown as plain pictures (no live 3D, so phones
 * stay smooth). Every angle is in the page already decoded; turning only fades the next one in.
 * It turns slowly by itself and follows the finger when dragged. The salad maker has one set
 * of pictures per colour and the colour buttons switch between them.
 */
export function ProductStage({ colors, name, kind = "salad" }: { colors: Swatch[]; accent: string; name: string; kind?: "salad" | "vacuum" | "fryer" | "juicer" | "cooker" | "mincer" | "hob" }) {
  const one = kind === "salad" ? null : SINGLES[kind];
  const vac = !!one;
  const sets = one ? [{ key: one.key, dir: kind }] : colors.filter((c) => CUTS[c.key]).map((c) => ({ key: c.key, dir: `salad/${c.key}` }));
  const [active, setActive] = useState(colors[0]?.key ?? sets[0]?.key ?? "black");
  const [frame, setFrame] = useState(0);
  const [broken, setBroken] = useState(false);
  const drag = useRef<{ x: number; f: number; moved: boolean } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onColor = (e: Event) => setActive(String((e as CustomEvent).detail));
    if (!vac) window.addEventListener("promax:color", onColor);
    let spin: ReturnType<typeof setInterval> | undefined;
    let seen = true;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    if (wrap.current) io.observe(wrap.current);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // slow turn, paused while the finger holds it or the stage is off screen
      spin = setInterval(() => {
        if (!drag.current && seen && !document.hidden) setFrame((f) => (f + 1) % TURN_FRAMES);
      }, 240);
    }
    return () => {
      window.removeEventListener("promax:color", onColor);
      if (spin) clearInterval(spin);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = sets.find((s) => s.key === active) ?? sets[0];

  return (
    <div className={`stage stage-frames is-live${vac ? ` stage-vacuum stage-${kind}` : ""}`} ref={wrap}>
      <div className="rt">
        <div className="rt-scene">
          <span className="rt-halo" aria-hidden />
          <div className="rt-platform" aria-hidden>
            <span className="rt-ring" />
            <span className="rt-ring r2" />
          </div>
          <div
            className={`rt-product rt-turn turn-${kind}`}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, f: frame, moved: false };
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const steps = Math.round((e.clientX - d.x) / 8);
              if (steps) d.moved = true;
              setFrame((((d.f - steps) % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {broken ? (
              // turn pictures missing: the photo cut-out stands in
              // eslint-disable-next-line @next/next/no-img-element
              <img src={one ? `/product/${kind}/cut-700.webp` : `/product/cut-${active}-700.webp`} alt={name} />
            ) : (
              sets.map((set) =>
                Array.from({ length: TURN_FRAMES }, (_, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${set.key}${i}`}
                    className={`rt-f${set === shown && i === frame ? " is-on" : ""}`}
                    src={`/product/${set.dir}/turn/700/t${String(i).padStart(2, "0")}.webp`}
                    alt={set === shown && i === 0 ? name : ""}
                    width={one ? one.w : 700}
                    height={one ? one.h : 504}
                    draggable={false}
                    decoding="async"
                    fetchPriority={i === 0 && set === shown ? "high" : "low"}
                    onError={i === 0 ? () => setBroken(true) : undefined}
                  />
                )),
              )
            )}
          </div>
        </div>
      </div>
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
        <p className="stage-hint">اسحب للتدوير</p>
      </div>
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
