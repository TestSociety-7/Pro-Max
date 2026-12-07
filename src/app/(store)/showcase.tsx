"use client";

import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/* Order celebration: 3D confetti of salad slices when an order lands. */
/* ------------------------------------------------------------------ */

type Bit = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vr: number;
  r: number;
  kind: number;
};

const COLORS = [
  ["#7cc16b", "#d9f2c4"], // cucumber
  ["#f28c28", "#ffc58a"], // carrot
  ["#e3402d", "#ff9b85"], // tomato
  ["#9b4fb0", "#e7c4f0"], // red onion
  ["#f26722", "#ffd2b8"], // brand
];

export function Celebration({ run }: { run: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!run) return;
    const cv = ref.current;
    if (!cv || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    const bits: Bit[] = Array.from({ length: 140 }, () => {
      const a = Math.random() * Math.PI * 2;
      const sp = 6 + Math.random() * 10;
      return {
        x: 0,
        y: 0,
        z: Math.random() * 200 - 100,
        vx: Math.cos(a) * sp,
        vy: -Math.abs(Math.sin(a)) * sp - 6,
        vz: (Math.random() - 0.5) * 12,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.4,
        r: 7 + Math.random() * 9,
        kind: Math.floor(Math.random() * COLORS.length),
      };
    });
    const cx = W / 2;
    const cy = H * 0.42;
    const f = 600;
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, W, H);
      bits.sort((a, b) => b.z - a.z);
      for (const b of bits) {
        b.vy += 0.38;
        b.vx *= 0.985;
        b.vz *= 0.985;
        b.x += b.vx;
        b.y += b.vy;
        b.z += b.vz;
        b.rx += b.vr;
        b.ry += b.vr * 1.3;
        const s = f / (f + b.z);
        const px = cx + b.x * s * 1.6;
        const py = cy + b.y * s;
        const [c1, c2] = COLORS[b.kind];
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(b.rx);
        ctx.scale(1, Math.abs(Math.cos(b.ry)) * 0.9 + 0.1); // the tumbling, 3D flip
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 2.2) / 1.2);
        const r = b.r * s;
        if (b.kind === 4) {
          ctx.fillStyle = c1;
          ctx.fillRect(-r, -r / 3, r * 2, r / 1.5);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = c1;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
          ctx.fillStyle = c2;
          ctx.fill();
          if (b.kind === 0 || b.kind === 2) {
            ctx.fillStyle = c1;
            for (let k = 0; k < 5; k++) {
              const a = (k / 5) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, r * 0.08, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }
      if (t < 3.6) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return <canvas ref={ref} className="celebrate" aria-hidden />;
}
