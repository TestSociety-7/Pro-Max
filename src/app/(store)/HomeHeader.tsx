"use client";
/* eslint-disable @next/next/no-img-element */
// Home header (person 2026-12-07, ideas 1-6 inspired by bedu.io):
// 1. the products move with the scroll (and back when scrolling up)
// 2. «بيت أنظف. غسيل أسرع. سلطة أطيب.» appears phrase by phrase (person changed the words)
// 3. a plain photo shows at once, then turns into the 3D stage
// 4. the header stays pinned while the product grows and turns
// 5. the background colour follows the product (black / beige / orange)
// 6. small effects: dust into the vacuum, drops off the rack, salad slices,
//    the air fryer's window glows while golden fries hop out of it with a wisp of steam,
//    the juicer drips juice from its spout while citrus slices hop out of the top (2026-12-09)

import { useEffect, useRef, useState } from "react";
import type { CatalogItem } from "./catalog";
import { openProduct } from "./catalog";
import { chooseItem } from "./shop";
import { openCheckout } from "./checkout";
import { HelloName } from "./CustomerApp";

type Beat = { key: string; word: string; ink: [number, number, number]; own: boolean };

// products with their own background and effects; every other product (added from the admin) gets the
// shared stage by itself, with the words typed in the admin or its name (person 2026-12-22)
const BEATS: Omit<Beat, "own">[] = [
  // the salad maker comes first when a customer opens the store (person 2026-12-17)
  { key: "salad", word: "سلطة أطيب.", ink: [255, 255, 255] },
  { key: "vacuum", word: "بيت أنظف.", ink: [255, 255, 255] },
  { key: "fryer", word: "أكل أخف.", ink: [255, 255, 255] },
  { key: "juicer", word: "عصير طازج.", ink: [255, 255, 255] },
  { key: "cooker", word: "طبخ أسهل.", ink: [255, 255, 255] },
  { key: "mincer", word: "كبة بالبيت.", ink: [255, 255, 255] },
  { key: "pc5fb56", word: "لهبة زرقاء.", ink: [255, 255, 255] },
  { key: "rack", word: "غسيل أسرع.", ink: [26, 18, 12] },
];

// the gas hob's four burners in its picture (fractions of width, height)
const HOB_FIRES: [number, number][] = [[0.19, 0.32], [0.64, 0.17], [0.21, 0.58], [0.74, 0.32]];

// the vacuum's own tools turn around it (person 2026-12-07); cut from the owner's studio photo
const PARTS = [
  { src: "/product/vacuum/part-brush.webp", w: 106, h: 143, y: -0.22 },
  { src: "/product/vacuum/part-crevice.webp", w: 120, h: 190, y: 0.02 },
  { src: "/product/vacuum/part-bracket.webp", w: 135, h: 188, y: 0.26 },
];

const DISCS = [
  { src: "/product/parts/d1.webp", x: -0.95, y: -0.3, r: -18 },
  { src: "/product/parts/d2.webp", x: 0.95, y: -0.18, r: 14 },
  { src: "/product/parts/d3.webp", x: -0.9, y: 0.28, r: 10 },
  { src: "/product/parts/d4.webp", x: 0.9, y: 0.38, r: -12 },
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; kind: number; rot: number; vr: number; tx?: number; ty?: number };
const SLICE = [
  ["#7cc16b", "#d9f2c4"],
  ["#f28c28", "#ffc58a"],
  ["#e3402d", "#ff9b85"],
  ["#9b4fb0", "#e7c4f0"],
];

export function HomeHeader({ items }: { items: CatalogItem[] }) {
  const beats: Beat[] = items
    .filter((i) => i.banner && !i.soldOut && i.img)
    .map((i) => {
      const b = BEATS.find((x) => x.key === i.key);
      return { key: i.key, word: i.phrase || b?.word || i.name, ink: b?.ink ?? [255, 255, 255], own: !!b };
    });
  const n = beats.length;
  const root = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const sec = root.current;
    if (!sec || !n) return;
    const pin = sec.querySelector<HTMLElement>(".hh-pin")!;
    const prods = [...sec.querySelectorAll<HTMLElement>(".hh-prod")];
    const bgs = [...sec.querySelectorAll<HTMLElement>(".hh-bg > i")];
    const words = [...sec.querySelectorAll<HTMLElement>(".hh-word")];
    const dots = [...sec.querySelectorAll<HTMLElement>(".hh-dots > i")];
    const chip = sec.querySelector<HTMLElement>(".hh-chip");
    const cv = sec.querySelector<HTMLCanvasElement>(".hh-fx")!;
    const ctx = cv.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 3. the first photo is already on screen; once it has loaded, the 3D stage takes over
    const first = prods[0]?.querySelector("img");
    let goLive = 0;
    let isLive = false;
    const ready = () => {
      goLive = window.setTimeout(() => {
        isLive = true;
        setLive(true);
        sec.classList.add("hh-enter");
        goLive = window.setTimeout(() => sec.classList.remove("hh-enter"), 1300);
      }, 350);
    };
    if (!first || first.complete) ready();
    else first.addEventListener("load", ready, { once: true });

    let p = 0;
    let shown = 0;
    let raf = 0;
    let visible = true;
    let W = 0;
    let H = 0;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => {
      W = pin.clientWidth;
      H = pin.clientHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    addEventListener("resize", size);

    const target = () => {
      const r = sec.getBoundingClientRect();
      const run = r.height - pin.clientHeight;
      return run > 0 ? clamp(-r.top / run) : 0;
    };
    p = target();

    const bits: Bit[] = [];
    const fryGlow = { on: false, x: 0, y: 0, w: 0, a: 0 };
    const cookGlow = { on: false, x: 0, y: 0, w: 0, a: 0 };
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const want = target();
      p = reduce ? want : p + (want - p) * Math.min(1, dt * 9);
      // the first product starts a little turned and small, the last one ends in the middle
      const f = -0.35 + p * (n - 1 + 0.35);
      const time = now / 1000;
      let best = 0;
      let bestVis = -1;
      const ink = [0, 0, 0];
      let inkSum = 0;
      const pr = pin.getBoundingClientRect();
      fryGlow.on = false;
      cookGlow.on = false;
      beats.forEach((b, i) => {
        const d = f - i;
        const ad = Math.abs(d);
        const vis = i === 0 && d < 0 ? 1 : i === n - 1 && d > 0 ? 1 : 1 - smooth(0.38, 0.62, ad);
        if (vis > bestVis) {
          bestVis = vis;
          best = i;
        }
        // 4. grows while it is in the middle, turns with the scroll (1)
        const grow = 0.9 + 0.22 * smooth(-0.55, 0.05, d) - 0.2 * smooth(0.15, 0.6, d);
        const wob = reduce ? 0 : Math.sin(time * 0.9 + i) * 7;
        const rot = clamp(d, -0.8, 0.8) * 62 + wob;
        const x = d * 46;
        const y = reduce ? 0 : Math.sin(time * 1.3 + i * 2) * 5;
        const el = prods[i];
        el.style.opacity = String(vis);
        el.style.zIndex = String(Math.round(vis * 10));
        el.style.transform = `translate3d(${x}%, ${y}px, 0) rotateY(${rot}deg) scale(${grow})`;
        el.style.pointerEvents = vis > 0.6 ? "auto" : "none";
        // product's own move
        if (b.key === "rack") {
          const open = smooth(-0.35, 0.15, d);
          el.style.setProperty("--open", String(open));
        }
        if (b.key === "vacuum") {
          const parts = el.querySelectorAll<HTMLElement>(".hh-part");
          const R = Math.min(el.clientWidth * 0.36, 230);
          const spin = reduce ? 0 : time * 0.8;
          parts.forEach((pt, k) => {
            const a = spin + (k * Math.PI * 2) / parts.length;
            const depth = Math.sin(a);
            const px = Math.cos(a) * R;
            const py = PARTS[k].y * el.clientHeight + depth * 14;
            pt.style.transform = `translate(-50%, -50%) translate3d(${px}px, ${py}px, 0) rotate(${Math.cos(a) * 18}deg) scale(${0.78 + depth * 0.22})`;
            pt.style.zIndex = depth > 0 ? "2" : "0";
            pt.style.opacity = String(0.55 + (depth + 1) * 0.225);
          });
        }
        if (b.key === "salad") {
          const spread = smooth(-0.4, -0.02, d);
          el.style.setProperty("--spread", String(spread));
        }
        // 5. background and text colour follow the product
        if (bgs[i]) bgs[i].style.opacity = String(vis);
        if (words[i]) {
          words[i].style.setProperty("--w", String(vis));
          dots[i]?.style.setProperty("--w", String(vis));
        }
        ink[0] += b.ink[0] * vis;
        ink[1] += b.ink[1] * vis;
        ink[2] += b.ink[2] * vis;
        inkSum += vis;

        // 6. small effects, only for the product on screen
        if (!reduce && isLive && ctx && vis > 0.25 && visible) {
          const r = el.querySelector("img")!.getBoundingClientRect();
          const ox = r.left - pr.left;
          const oy = r.top - pr.top;
          const rate = vis * dt;
          if (b.key === "vacuum" && Math.random() < rate * 40) {
            // dust drawn into the floor head (bottom of the vacuum)
            const tx = ox + r.width * 0.5;
            const ty = oy + r.height * 0.95;
            const a = Math.PI * (0.9 + Math.random() * 1.2);
            const dist = 80 + Math.random() * 120;
            bits.push({ x: tx + Math.cos(a) * dist, y: ty + Math.sin(a) * dist * 0.35 - 10, vx: 0, vy: 0, life: 0, max: 1.6, r: 1 + Math.random() * 2.4, kind: 0, rot: 0, vr: 0, tx, ty });
          }
          if (b.key === "rack" && Math.random() < rate * 26) {
            // drops leave the rack and fade away (dry)
            bits.push({ x: ox + r.width * (0.15 + Math.random() * 0.7), y: oy + r.height * (0.15 + Math.random() * 0.35), vx: (Math.random() - 0.5) * 8, vy: -18 - Math.random() * 22, life: 0, max: 1.8 + Math.random(), r: 2 + Math.random() * 2.5, kind: 1, rot: 0, vr: 0 });
          }
          if (b.key === "fryer") {
            // the window (lower left of the photo) glows like it is cooking
            Object.assign(fryGlow, { on: true, x: ox + r.width * 0.33, y: oy + r.height * 0.72, w: r.width * 0.3, a: vis * (0.55 + Math.sin(time * 4) * 0.15) });
            if (Math.random() < rate * 9) {
              // a golden fry hops out of the top
              const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
              const sp = 150 + Math.random() * 130;
              bits.push({ x: ox + r.width * (0.3 + Math.random() * 0.4), y: oy + r.height * 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.5, r: 4 + Math.random() * 3, kind: 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8 });
            }
            if (Math.random() < rate * 7) {
              // steam rising off the top
              bits.push({ x: ox + r.width * (0.25 + Math.random() * 0.5), y: oy + r.height * 0.08, vx: (Math.random() - 0.5) * 10, vy: -26 - Math.random() * 18, life: 0, max: 2.2, r: 10 + Math.random() * 10, kind: 7, rot: 0, vr: 0 });
            }
          }
          if (b.key === "juicer") {
            // juice drips from the spout (left side of the photo), orange and lemon slices hop out of the top
            if (Math.random() < rate * 16) bits.push({ x: ox + r.width * 0.07, y: oy + r.height * 0.55, vx: -6 + Math.random() * 4, vy: 10, life: 0, max: 1.2, r: 2.2 + Math.random() * 1.6, kind: 8, rot: 0, vr: 0 });
            if (Math.random() < rate * 6) {
              const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
              const sp = 140 + Math.random() * 120;
              bits.push({ x: ox + r.width * 0.47, y: oy + r.height * 0.03, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.6, r: 6 + Math.random() * 4, kind: Math.random() < 0.5 ? 3 : 9, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6 });
            }
          }
          if (b.key === "cooker") {
            // the glass glows red and embers drift up off it
            Object.assign(cookGlow, { on: true, x: ox + r.width * 0.41, y: oy + r.height * 0.38, w: r.width * 0.3, a: vis * (0.85 + Math.sin(time * 3) * 0.12) });
            if (Math.random() < rate * 18) bits.push({ x: ox + r.width * (0.2 + Math.random() * 0.42), y: oy + r.height * 0.36, vx: (Math.random() - 0.5) * 14, vy: -40 - Math.random() * 40, life: 0, max: 1.6, r: 1.5 + Math.random() * 2, kind: 10, rot: 0, vr: 0 });
          }
          if (b.key === "pc5fb56") {
            // the gas hob: little blue flames rise off its four burners
            if (Math.random() < rate * 22) {
              const [fx, fy] = HOB_FIRES[(Math.random() * 4) | 0];
              bits.push({ x: ox + r.width * (fx + (Math.random() - 0.5) * 0.08), y: oy + r.height * fy, vx: (Math.random() - 0.5) * 12, vy: -45 - Math.random() * 40, life: 0, max: 1.3, r: 1.5 + Math.random() * 2, kind: 13, rot: 0, vr: 0 });
            }
          }
          if (!b.own && Math.random() < rate * 14) {
            // any other product: warm sparks rise around it
            bits.push({ x: ox + r.width * (0.1 + Math.random() * 0.8), y: oy + r.height * (0.55 + Math.random() * 0.4), vx: (Math.random() - 0.5) * 16, vy: -34 - Math.random() * 40, life: 0, max: 1.9, r: 1.2 + Math.random() * 2, kind: 10, rot: 0, vr: 0 });
          }
          if (b.key === "mincer") {
            // mince strands curl out of the plate (left of the photo) and fall; meat cubes hop into the top
            if (Math.random() < rate * 20) bits.push({ x: ox + r.width * 0.02, y: oy + r.height * (0.36 + Math.random() * 0.1), vx: -30 - Math.random() * 40, vy: 10, life: 0, max: 1.3, r: 3 + Math.random() * 2, kind: 11, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 5 });
            if (Math.random() < rate * 5) {
              const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
              const sp = 140 + Math.random() * 110;
              bits.push({ x: ox + r.width * 0.3, y: oy + r.height * 0.02, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.5, r: 5 + Math.random() * 3, kind: 12, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6 });
            }
          }
          if (b.key === "salad" && Math.random() < rate * 14) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
            const sp = 120 + Math.random() * 160;
            bits.push({ x: ox + r.width * 0.5, y: oy + r.height * 0.35, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.6, r: 5 + Math.random() * 5, kind: 2 + Math.floor(Math.random() * SLICE.length), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6 });
          }
        }
      });
      if (inkSum > 0) pin.style.setProperty("--hh-ink", `rgb(${Math.round(ink[0] / inkSum)} ${Math.round(ink[1] / inkSum)} ${Math.round(ink[2] / inkSum)})`);
      if (chip) chip.style.opacity = String(clamp(bestVis * 1.4 - 0.3));
      if (best !== shown) {
        shown = best;
        setAt(best);
      }

      if (ctx) {
        ctx.clearRect(0, 0, W, H);
        if (cookGlow.on) {
          ctx.save();
          ctx.translate(cookGlow.x, cookGlow.y);
          ctx.scale(1, 0.62);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, cookGlow.w);
          g.addColorStop(0, `rgba(255, 80, 30, ${1 * cookGlow.a})`);
          g.addColorStop(0.75, `rgba(240, 40, 15, ${0.8 * cookGlow.a})`);
          g.addColorStop(1, "rgba(200, 20, 10, 0)");
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, cookGlow.w, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (fryGlow.on) {
          const g = ctx.createRadialGradient(fryGlow.x, fryGlow.y, 0, fryGlow.x, fryGlow.y, fryGlow.w);
          g.addColorStop(0, `rgba(255, 150, 60, ${0.55 * fryGlow.a})`);
          g.addColorStop(1, "rgba(255, 90, 20, 0)");
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = g;
          ctx.fillRect(fryGlow.x - fryGlow.w, fryGlow.y - fryGlow.w, fryGlow.w * 2, fryGlow.w * 2);
          ctx.restore();
        }
        for (let k = bits.length - 1; k >= 0; k--) {
          const t = bits[k];
          t.life += dt;
          if (t.life > t.max || bits.length > 160) {
            bits.splice(k, 1);
            continue;
          }
          const lf = t.life / t.max;
          if (t.kind === 0 && t.tx !== undefined && t.ty !== undefined) {
            // pulled harder as it gets closer
            const dx = t.tx - t.x;
            const dy = t.ty - t.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pull = 220 + 2600 / dist;
            t.vx += (dx / dist) * pull * dt - t.vy * 0.8 * dt;
            t.vy += (dy / dist) * pull * dt + t.vx * 0.8 * dt;
            t.vx *= 0.96;
            t.vy *= 0.96;
            if (dist < 8) t.life = t.max;
          } else if (t.kind === 1 || t.kind === 7 || t.kind === 10 || t.kind === 13) {
            t.vy -= 6 * dt;
          } else {
            t.vy += 420 * dt;
            t.rot += t.vr * dt;
          }
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          ctx.save();
          ctx.translate(t.x, t.y);
          if (t.kind === 0) {
            ctx.globalAlpha = Math.min(1, lf * 4) * 0.8;
            ctx.fillStyle = "#e9ddc9";
            ctx.beginPath();
            ctx.arc(0, 0, t.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (t.kind === 1) {
            ctx.globalAlpha = (1 - lf) * 0.85;
            const s = t.r * (1 - lf * 0.6);
            ctx.fillStyle = "rgba(120, 170, 210, 0.85)";
            ctx.beginPath();
            ctx.moveTo(0, -s * 1.6);
            ctx.quadraticCurveTo(s, 0, 0, s);
            ctx.quadraticCurveTo(-s, 0, 0, -s * 1.6);
            ctx.fill();
          } else if (t.kind === 13) {
            // a blue flame spark off the gas hob
            ctx.globalAlpha = Math.sin(lf * Math.PI) * 0.95;
            ctx.fillStyle = "#5b9bff";
            ctx.shadowColor = "#2a6bff";
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(0, 0, t.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (t.kind === 10) {
            // an ember
            ctx.globalAlpha = Math.sin(lf * Math.PI) * 0.95;
            ctx.fillStyle = "#ff5a2a";
            ctx.shadowColor = "#ff3a10";
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(0, 0, t.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (t.kind === 8) {
            // a drop of juice
            ctx.globalAlpha = 1 - smooth(0.7, 1, lf);
            ctx.fillStyle = "#ff9a1f";
            ctx.beginPath();
            ctx.moveTo(0, -t.r * 1.8);
            ctx.quadraticCurveTo(t.r, 0, 0, t.r);
            ctx.quadraticCurveTo(-t.r, 0, 0, -t.r * 1.8);
            ctx.fill();
          } else if (t.kind === 9) {
            // a lemon slice
            ctx.globalAlpha = 1 - smooth(0.6, 1, lf);
            ctx.rotate(t.rot);
            ctx.scale(1, Math.abs(Math.cos(t.rot * 1.3)) * 0.85 + 0.15);
            ctx.fillStyle = "#f2d33a";
            ctx.beginPath();
            ctx.arc(0, 0, t.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#fff3a8";
            ctx.beginPath();
            ctx.arc(0, 0, t.r * 0.68, 0, Math.PI * 2);
            ctx.fill();
          } else if (t.kind === 11) {
            // a curl of mince
            ctx.globalAlpha = 1 - smooth(0.7, 1, lf);
            ctx.rotate(t.rot);
            ctx.strokeStyle = "#c9505a";
            ctx.lineWidth = t.r;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-t.r * 2, 0);
            ctx.bezierCurveTo(-t.r, -t.r * 1.6, t.r, t.r * 1.6, t.r * 2, 0);
            ctx.stroke();
          } else if (t.kind === 12) {
            // a cube of meat
            ctx.globalAlpha = 1 - smooth(0.6, 1, lf);
            ctx.rotate(t.rot);
            ctx.fillStyle = "#a8202c";
            ctx.fillRect(-t.r, -t.r, t.r * 2, t.r * 2);
            ctx.fillStyle = "#e9d7c8";
            ctx.fillRect(-t.r, -t.r, t.r * 2, t.r * 0.45);
          } else if (t.kind === 6) {
            // a golden fry
            ctx.globalAlpha = 1 - smooth(0.6, 1, lf);
            ctx.rotate(t.rot);
            ctx.fillStyle = "#e9a23b";
            ctx.fillRect(-t.r * 0.35, -t.r * 2, t.r * 0.7, t.r * 4);
            ctx.fillStyle = "#ffd27a";
            ctx.fillRect(-t.r * 0.35, -t.r * 2, t.r * 0.28, t.r * 4);
          } else if (t.kind === 7) {
            // a soft wisp of steam
            const s = t.r * (1 + lf * 1.5);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s);
            g.addColorStop(0, `rgba(255, 245, 235, ${0.22 * Math.sin(lf * Math.PI)})`);
            g.addColorStop(1, "rgba(255, 245, 235, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, s, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const [c1, c2] = SLICE[t.kind - 2];
            ctx.globalAlpha = 1 - smooth(0.6, 1, lf);
            ctx.rotate(t.rot);
            ctx.scale(1, Math.abs(Math.cos(t.rot * 1.3)) * 0.85 + 0.15);
            ctx.fillStyle = c1;
            ctx.beginPath();
            ctx.arc(0, 0, t.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = c2;
            ctx.beginPath();
            ctx.arc(0, 0, t.r * 0.68, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (!visible) bits.length = 0;
      kick();
    });
    io.observe(sec);
    document.addEventListener("visibilitychange", kick);
    kick();
    return () => {
      clearTimeout(goLive);
      cancelAnimationFrame(raf);
      io.disconnect();
      removeEventListener("resize", size);
      document.removeEventListener("visibilitychange", kick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beats.map((b) => b.key).join()]);

  if (!n) return null;
  const cur = items.find((i) => i.key === beats[Math.min(at, n - 1)].key)!;
  const canBuy = cur.open && !cur.soldOut;

  return (
    <section ref={root} className={`hh${live ? " is-live" : ""}${n >= 4 ? " hh-many" : ""}`} style={{ "--n": n > 8 ? 8 + (n - 8) * 0.45 : n } as React.CSSProperties} aria-labelledby="hh-title">
      <div className="hh-pin">
        <div className="hh-bg" aria-hidden>
          {beats.map((b, i) => (
            <i key={b.key} className={b.own ? `hh-bg-${b.key}` : "hh-bg-any"} style={{ opacity: i === 0 ? 1 : 0 }} />
          ))}
        </div>
        <canvas className="hh-fx" aria-hidden />
        <HelloName />
        <div className="hh-copy">
          <h1 id="hh-title" className="hh-title">
            {beats.map((b, i) => (
              <span key={b.key} className={`hh-word${b.word.length > 14 ? " is-long" : ""}`} style={{ "--i": i } as React.CSSProperties}>
                <span>{b.word}</span>
              </span>
            ))}
          </h1>
          {/* many products (person 2026-12-09): one phrase at a time, rolling with the scroll, and a dot per product */}
          {n >= 4 && (
            <span className="hh-dots" aria-hidden>
              {beats.map((b, i) => (
                <i key={b.key} style={i === 0 ? ({ "--w": 1 } as React.CSSProperties) : undefined} />
              ))}
            </span>
          )}
          <p className="hh-sub" style={{ "--i": n >= 4 ? 1 : n } as React.CSSProperties}>
            كل بيتك أسهل مع <span dir="ltr">Pro Max</span>
          </p>
        </div>
        <div className="hh-stage">
          <span className="hh-floor" aria-hidden />
          {beats.map((b, i) => {
            const it = items.find((x) => x.key === b.key)!;
            return (
              <button
                key={b.key}
                type="button"
                className={`hh-prod ${b.own ? `hh-prod-${b.key}` : `hh-prod-any${it.cut ? "" : " is-photo"}`}`}
                style={i === 0 ? undefined : { opacity: 0 }}
                onClick={(e) => openProduct(b.key, e.currentTarget.querySelector(":scope > img:last-child"))}
                aria-label={`تفاصيل ${it.name}`}
                tabIndex={i === at ? 0 : -1}
              >
                {!b.own || (b.key !== "salad" && b.key !== "rack" && !it.img.startsWith("/product/")) ? (
                  <img src={it.img} alt="" width={it.imageSize?.[0]} height={it.imageSize?.[1]} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : b.key === "rack" ? (
                  <>
                    <img src="/product/rack/cut-covered-700.webp" alt="" width={700} height={475} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                    <img className="hh-rack-open" src="/product/rack/cut-open-700.webp" alt="" width={700} height={449} loading="lazy" decoding="async" />
                  </>
                ) : b.key === "salad" ? (
                  <>
                    {DISCS.map((d) => (
                      <img
                        key={d.src}
                        className="hh-disc"
                        src={d.src}
                        alt=""
                        width={230}
                        height={180}
                        loading="lazy"
                        decoding="async"
                        style={{ "--dx": d.x, "--dy": d.y, "--dr": `${d.r}deg` } as React.CSSProperties}
                      />
                    ))}
                    <img src="/product/cut-black-700.webp" alt="" width={388} height={700} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : undefined} decoding="async" />
                  </>
                ) : b.key === "pc5fb56" ? (
                  <img src="/product/hob/cut-700.webp" alt="" width={700} height={434} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : b.key === "mincer" ? (
                  <img src="/product/mincer/cut-700.webp" alt="" width={630} height={402} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : b.key === "cooker" ? (
                  <img src="/product/cooker/cut-700.webp" alt="" width={803} height={491} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : b.key === "juicer" ? (
                  <img src="/product/juicer/cut-700.webp" alt="" width={334} height={656} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : b.key === "fryer" ? (
                  <img src="/product/fryer/cut-700.webp" alt="" width={599} height={660} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                ) : (
                  <>
                  {PARTS.map((pt) => (
                    <img key={pt.src} className="hh-part" src={pt.src} alt="" width={pt.w} height={pt.h} loading="lazy" decoding="async" />
                  ))}
                  <img src="/product/vacuum/cut-700.webp" alt="" width={177} height={700} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : undefined} decoding="async" />
                  </>
                )}
              </button>
            );
          })}
        </div>
        <div className="hh-chip">
          <div className="hh-chip-text" key={cur.key}>
            <strong>{cur.name}</strong>
            <span>
              {cur.was && cur.price ? <s className="hh-was">{cur.was}</s> : null}
              {cur.price || "السعر يُعلن قريباً"}
              {cur.note && cur.price ? <small> · {cur.note}</small> : null}
            </span>
          </div>
          {canBuy && (
            <button
              type="button"
              className="btn btn-primary hh-order"
              onClick={() => {
                chooseItem(cur.key);
                openCheckout();
              }}
            >
              اطلب الآن
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
