"use client";

import { useEffect, useRef, useState } from "react";
import { ZoomIcon } from "./stage/ProductStage";

/**
 * Lets the customer play with the product photo on a product page:
 * - drag sideways with one finger to turn it in 3D (it springs back when let go),
 * - pinch with two fingers (or trackpad pinch / ctrl + wheel) to zoom in, up to 2.5×,
 * - when zoomed in, one finger moves the picture around,
 * - double-tap (or the magnifier button) to zoom in / back out.
 * The transform goes on the element matched by `target`, using the individual
 * translate / rotate / scale properties so it adds to the photo's own animations.
 */
export function ZoomStage({ target, children }: { target: string; children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const api = useRef<{ zoomTo: (z: number) => void } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    const t = el?.querySelector<HTMLElement>(target);
    if (!el || !t) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const st = { s: 1, rx: 0, ry: 0, tx: 0, ty: 0 };
    const pts = new Map<number, { x: number; y: number }>();
    let last = { x: 0, y: 0 };
    let down = { x: 0, y: 0, t: 0 };
    let moved = false;
    let pinch0 = 0;
    let s0 = 1;
    let lastTap = 0;
    let raf = 0;

    const paint = () => {
      raf = 0;
      const ang = Math.hypot(st.rx, st.ry);
      t.style.translate = `${st.tx}px ${st.ty}px`;
      t.style.scale = String(st.s);
      t.style.rotate = ang > 0.01 ? `${(st.rx / ang).toFixed(4)} ${(st.ry / ang).toFixed(4)} 0 ${ang.toFixed(2)}deg` : "";
    };
    const draw = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const settle = (on: boolean) => el.classList.toggle("zs-settle", on);
    const clampPan = () => {
      const r = el.getBoundingClientRect();
      const mx = ((st.s - 1) * r.width) / 2;
      const my = ((st.s - 1) * r.height) / 2;
      st.tx = Math.max(-mx, Math.min(mx, st.tx));
      st.ty = Math.max(-my, Math.min(my, st.ty));
    };
    const setZoom = (z: number, at?: { x: number; y: number }) => {
      const prev = st.s;
      st.s = Math.max(1, Math.min(2.5, z));
      if (at) {
        // keep the point under the fingers where it is
        const r = el.getBoundingClientRect();
        const cx = at.x - (r.left + r.width / 2);
        const cy = at.y - (r.top + r.height / 2);
        st.tx = cx - ((cx - st.tx) * st.s) / prev;
        st.ty = cy - ((cy - st.ty) * st.s) / prev;
      }
      if (st.s <= 1.02) {
        st.s = 1;
        st.tx = st.ty = 0;
      }
      clampPan();
      const z2 = st.s > 1.02;
      el.dataset.zoomed = z2 ? "1" : "";
      el.style.touchAction = z2 ? "none" : "";
      setZoomed(z2);
      draw();
    };
    api.current = {
      zoomTo: (z) => {
        settle(true);
        st.rx = st.ry = 0;
        setZoom(z);
      },
    };
    const spread = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };

    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest("button, a")) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      settle(false);
      if (pts.size === 2) {
        pinch0 = spread().d;
        s0 = st.s;
        return;
      }
      last = { x: e.clientX, y: e.clientY };
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      moved = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        moved = true;
        const { d, c } = spread();
        if (pinch0 > 0) setZoom(s0 * (d / pinch0), c);
        return;
      }
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) moved = true;
      if (st.s > 1.02) {
        st.tx += dx;
        st.ty += dy;
        clampPan();
      } else {
        st.ry = Math.max(-60, Math.min(60, st.ry + dx * 0.45));
        st.rx = Math.max(-25, Math.min(25, st.rx - dy * 0.25));
      }
      draw();
    };
    const onUp = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size === 1) {
        const [p] = [...pts.values()];
        last = p;
        return;
      }
      if (pts.size) return;
      // the turn springs back to face the customer
      settle(true);
      st.rx = st.ry = 0;
      if (st.s < 1.05) setZoom(1);
      draw();
      if (e.type === "pointercancel") return;
      const now = performance.now();
      if (!moved && now - down.t < 260) {
        if (now - lastTap < 320) {
          setZoom(st.s > 1.02 ? 1 : 1.8, { x: e.clientX, y: e.clientY });
          lastTap = 0;
        } else lastTap = now;
      }
    };
    // after a drag or a pinch, the photo's own click (next photo / cover) does not fire
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element).closest("button, a")) return;
      if (moved || st.s > 1.02 || performance.now() - lastTap < 330) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      settle(false);
      setZoom(st.s * Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY });
    };
    if (reduce) el.classList.add("zs-reduce");
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("wheel", onWheel);
      api.current = null;
    };
  }, [target]);

  return (
    <div ref={wrap} className="zoom-stage">
      {children}
      <div className="zoom-ui">
        <p className={`zoom-hint${zoomed ? " is-zoomed" : ""}`} aria-hidden>
          {zoomed ? "حرّك الصورة بإصبعك" : "قرّب بإصبعين · اسحب للتدوير"}
        </p>
        <button
          type="button"
          className="zoom-btn"
          onClick={() => api.current?.zoomTo(zoomed ? 1 : 1.8)}
          aria-label={zoomed ? "تصغير" : "تكبير المنتج"}
          aria-pressed={zoomed}
        >
          <ZoomIcon out={zoomed} />
        </button>
      </div>
    </div>
  );
}
