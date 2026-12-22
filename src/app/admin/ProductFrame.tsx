"use client";
/* eslint-disable @next/next/no-img-element */
// «حدد المنتج»: photos full of food, boxes or people (person 2026-12-22) — the admin puts a frame
// around the product once, and only what is inside it loses its background.

import { useEffect, useRef, useState } from "react";

/** Left, top, right, bottom as fractions of the photo. */
export type Frame = [number, number, number, number];

const MIN = 0.08;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function ProductFrame({ src, start, onDone, onClose }: { src: string; start: Frame; onDone: (f: Frame) => void; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [f, setF] = useState<Frame>(start);
  const drag = useRef<{ x: number; y: number; from: Frame; ex: 0 | 2 | -1; ey: 1 | 3 | -1 } | null>(null);

  useEffect(() => {
    const d = dlg.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  const at = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: r.width, h: r.height };
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    area.current!.setPointerCapture(e.pointerId);
    const p = at(e);
    const near = (v: number, a: number, b: number, size: number) => {
      const [da, db] = [Math.abs(v - a) * size, Math.abs(v - b) * size];
      return Math.min(da, db) > 34 ? 0 : da < db ? 1 : 2;
    };
    const nx = near(p.x, f[0], f[2], p.w);
    const ny = near(p.y, f[1], f[3], p.h);
    const inX = p.x > f[0] - 0.02 && p.x < f[2] + 0.02;
    const inY = p.y > f[1] - 0.02 && p.y < f[3] + 0.02;
    let from = f;
    let ex: 0 | 2 | -1 = nx && (inY || ny) ? (nx === 1 ? 0 : 2) : -1;
    let ey: 1 | 3 | -1 = ny && (inX || nx) ? (ny === 1 ? 1 : 3) : -1;
    if (ex < 0 && ey < 0 && !(inX && inY)) {
      // a drag that starts outside draws a new frame
      from = [p.x, p.y, p.x, p.y];
      ex = 2;
      ey = 3;
    }
    drag.current = { x: p.x, y: p.y, from, ex, ey };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    const [dx, dy] = [p.x - d.x, p.y - d.y];
    const n = [...d.from] as Frame;
    if (d.ex < 0 && d.ey < 0) {
      const mx = clamp(dx, -n[0], 1 - n[2]);
      const my = clamp(dy, -n[1], 1 - n[3]);
      return setF([n[0] + mx, n[1] + my, n[2] + mx, n[3] + my]);
    }
    if (d.ex !== -1) n[d.ex] = clamp(n[d.ex] + dx);
    if (d.ey !== -1) n[d.ey] = clamp(n[d.ey] + dy);
    const [l, r] = [Math.min(n[0], n[2]), Math.max(n[0], n[2])];
    const [t, b] = [Math.min(n[1], n[3]), Math.max(n[1], n[3])];
    if (r - l < MIN || b - t < MIN) return;
    setF([l, t, r, b]);
  };
  const up = () => (drag.current = null);

  return (
    <dialog ref={dlg} className="pf" aria-labelledby="pf-t" onCancel={(e) => (e.preventDefault(), onClose())}>
      <h2 id="pf-t">حدد المنتج في الصورة</h2>
      <p>اسحب زوايا الإطار حتى يحيط بالمنتج وحده.</p>
      <div ref={area} className="pf-area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img src={src} alt="" draggable={false} />
        <span className="pf-box" style={{ left: `${f[0] * 100}%`, top: `${f[1] * 100}%`, width: `${(f[2] - f[0]) * 100}%`, height: `${(f[3] - f[1]) * 100}%` }}>
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="pf-acts">
        <button type="button" className="a-btn a-btn-primary" onClick={() => onDone(f)}>
          أزل الخلفية
        </button>
        <button type="button" className="a-btn" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </dialog>
  );
}

/** Only the framed part of the photo, with a little air around it. */
export async function cropTo(src: Blob, f: Frame): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const x = Math.round(clamp(f[0] - 0.01) * bmp.width);
  const y = Math.round(clamp(f[1] - 0.01) * bmp.height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(clamp(f[2] + 0.01) * bmp.width) - x);
  c.height = Math.max(1, Math.round(clamp(f[3] + 0.01) * bmp.height) - y);
  c.getContext("2d")!.drawImage(bmp, -x, -y);
  bmp.close?.();
  const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  if (!out) throw new Error("crop");
  return out;
}
