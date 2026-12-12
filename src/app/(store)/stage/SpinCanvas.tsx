"use client";

import { useEffect, useRef, useState } from "react";

type SpinSet = { key: string; src: (i: number) => string };

/**
 * 360° turn made of Blender renders (72 angles, 5° apart).
 * All angles sit stacked in the page, decoded once; turning only moves the "is-on" class from one
 * picture to the next (the browser fades it on the GPU). The angle lives in a ref, so neither the
 * auto-turn nor dragging re-renders React. The loop sleeps when the stage is off screen.
 */
export function SpinCanvas({
  sets,
  active,
  frames,
  w,
  h,
  alt,
  onBroken,
  speed = 9,
  pxPerFrame = 4,
}: {
  sets: SpinSet[];
  active: string;
  frames: number;
  w: number;
  h: number;
  alt: string;
  onBroken?: () => void;
  /** angles per second while it turns by itself */
  speed?: number;
  /** finger travel (css px) per angle while dragging */
  pxPerFrame?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const st = useRef({ a: 0, drag: null as null | { x: number; a: number }, on: null as HTMLImageElement | null });
  const [first] = useState(active);

  const show = () => {
    const el = box.current;
    if (!el) return;
    const i = ((Math.round(st.current.a) % frames) + frames) % frames;
    const im = el.querySelector<HTMLImageElement>(`img[data-set="${CSS.escape(activeRef.current)}"][data-i="${i}"]`);
    if (!im || im === st.current.on) return;
    im.classList.add("is-on");
    if (st.current.on) st.current.on.classList.remove("is-on");
    else el.querySelectorAll("img.is-on").forEach((o) => o !== im && o.classList.remove("is-on"));
    st.current.on = im;
  };
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
    show();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    show();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = true;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    io.observe(el);
    const spin = reduce
      ? undefined
      : setInterval(() => {
          if (st.current.drag || !seen || document.hidden) return;
          st.current.a = (st.current.a + 1) % frames;
          show();
        }, 1000 / speed);
    return () => {
      io.disconnect();
      if (spin) clearInterval(spin);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, speed]);

  return (
    <div
      ref={box}
      className="spin-box"
      role="img"
      aria-label={alt}
      onPointerDown={(e) => {
        st.current.drag = { x: e.clientX, a: Math.round(st.current.a) };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = st.current.drag;
        if (!d) return;
        st.current.a = d.a - (e.clientX - d.x) / pxPerFrame;
        show();
      }}
      onPointerUp={() => (st.current.drag = null)}
      onPointerCancel={() => (st.current.drag = null)}
    >
      {sets.map((s) =>
        Array.from({ length: frames }, (_, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${s.key}${i}`}
            data-set={s.key}
            data-i={i}
            className={`rt-f${s.key === first && i === 0 ? " is-on" : ""}`}
            src={s.src(i)}
            alt=""
            width={w}
            height={h}
            draggable={false}
            decoding="async"
            fetchPriority={i === 0 && s.key === first ? "high" : "low"}
            onError={i === 0 ? onBroken : undefined}
          />
        )),
      )}
    </div>
  );
}
