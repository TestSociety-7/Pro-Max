"use client";

import { useEffect, useRef } from "react";

type SpinSet = { key: string; src: (i: number) => string };
type DragState = { x: number; y: number; a: number; claimed: boolean };
type CachedFrame = { image: HTMLImageElement; used: number };

/** A low overhead 360-degree view built from the existing Blender renders. */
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
  speed?: number;
  pxPerFrame?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ angle: 0, drag: null as DragState | null, active, onBroken });
  const setList = useRef(sets);
  const cache = useRef(new Map<string, CachedFrame>());
  const clock = useRef(0);
  const runner = useRef({ start: () => {}, stop: () => {}, draw: () => {} });
  setList.current = sets;
  state.current.active = active;
  state.current.onBroken = onBroken;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d", { alpha: true });
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    let raf = 0;
    let last = 0;
    let visible = false;
    let failedFirst = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const frameKey = (key: string, index: number) => `${key}:${index}`;
    const requestFrame = (key: string, index: number) => {
      const i = (index + frames) % frames;
      const id = frameKey(key, i);
      const existing = cache.current.get(id);
      if (existing) {
        existing.used = ++clock.current;
        return existing.image;
      }
      const set = setList.current.find((item) => item.key === key);
      if (!set) return null;
      const image = new Image();
      image.decoding = "async";
      cache.current.set(id, { image, used: ++clock.current });
      image.onload = () => draw();
      image.onerror = () => {
        if (i === 0 && !failedFirst) {
          failedFirst = true;
          state.current.onBroken?.();
        }
      };
      image.src = set.src(i);
      return image;
    };

    const draw = () => {
      const key = state.current.active;
      const position = ((state.current.angle % frames) + frames) % frames;
      const index = Math.floor(position);
      const blend = position - index;
      const left = requestFrame(key, index);
      const right = requestFrame(key, (index + 1) % frames);
      // Keep a short runway ready, then evict far angles to bound decoded memory.
      for (let ahead = 2; ahead <= 4; ahead++) requestFrame(key, index + ahead);
      const keep = new Set(Array.from({ length: 9 }, (_, n) => frameKey(key, index + n - 2)));
      if (cache.current.size > 12) {
        for (const [id, item] of cache.current) {
          if (!keep.has(id) && cache.current.size > 10) {
            item.image.onload = null;
            item.image.onerror = null;
            cache.current.delete(id);
          }
        }
      }
      const hasLeft = !!left?.complete && left.naturalWidth > 0;
      const hasRight = !!right?.complete && right.naturalWidth > 0;
      if (!hasLeft && !hasRight) return;
      ctx.clearRect(0, 0, w, h);
      if (hasLeft && hasRight && left !== right) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1 - blend;
        ctx.drawImage(left!, 0, 0, w, h);
        ctx.globalAlpha = blend;
        ctx.drawImage(right!, 0, 0, w, h);
      } else if (hasLeft) {
        ctx.globalAlpha = 1;
        ctx.drawImage(left!, 0, 0, w, h);
      } else if (hasRight) {
        ctx.globalAlpha = 1;
        ctx.drawImage(right!, 0, 0, w, h);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    };

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    };
    const tick = (now: number) => {
      raf = 0;
      if (!visible || document.hidden || state.current.drag) {
        last = 0;
        return;
      }
      if (last) {
        state.current.angle = (state.current.angle + speed * Math.min((now - last) / 1000, 0.08)) % frames;
        draw();
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (reduce || !visible || document.hidden || state.current.drag || raf) return;
      raf = requestAnimationFrame(tick);
    };
    runner.current = { start, stop, draw };
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (visible) {
        draw();
        start();
      } else stop();
    });
    io.observe(el);
    const onVisibility = () => document.hidden ? stop() : start();
    document.addEventListener("visibilitychange", onVisibility);
    draw();

    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
      cache.current.clear();
      runner.current = { start: () => {}, stop: () => {}, draw: () => {} };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, h, speed, w]);

  useEffect(() => {
    state.current.angle = 0;
    runner.current.draw();
  }, [active]);

  return (
    <div
      className="spin-box"
      onPointerDown={(e) => {
        const touch = e.pointerType === "touch";
        state.current.drag = { x: e.clientX, y: e.clientY, a: state.current.angle, claimed: !touch };
        if (!touch) e.currentTarget.setPointerCapture(e.pointerId);
        runner.current.stop();
      }}
      onPointerMove={(e) => {
        const drag = state.current.drag;
        if (!drag) return;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.claimed) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            state.current.drag = null;
            runner.current.start();
            return;
          }
          drag.claimed = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        state.current.angle = drag.a - dx / pxPerFrame;
        runner.current.draw();
      }}
      onPointerUp={() => {
        state.current.drag = null;
        runner.current.start();
      }}
      onPointerCancel={() => {
        state.current.drag = null;
        runner.current.start();
      }}
    >
      <canvas ref={canvas} className="spin-render" role="img" aria-label={alt} width={w} height={h} />
    </div>
  );
}
