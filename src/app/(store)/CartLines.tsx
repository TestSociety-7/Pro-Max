"use client";
/* eslint-disable @next/next/no-img-element */
// The products inside «سلتي»: swipe one to the side to delete it, with «تراجع» in its place for a few seconds.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CartEntry } from "@/lib/cart";
import { putLine, setLine, takeLine } from "./cart";
import type { CartProduct } from "./cartui";
import { t } from "./lang";
import { money } from "./offers";

type Line = { e: CartEntry; i: number; p: CartProduct };
type Gone = { entry: CartEntry; index: number; name: string; height: number; focus: boolean };

const UNDO_MS = 5000;
const EASE = "cubic-bezier(.2,.8,.2,1)";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const idOf = (e: CartEntry) => `${e.k}:${e.c}`;

function Bin() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
    </svg>
  );
}

export function CartLines({ lines, currency }: { lines: Line[]; currency: string }) {
  const [gone, setGone] = useState<Gone | null>(null);
  const list = useRef<HTMLUListElement>(null);

  // the first time, the first product moves aside a little to show that it can be swiped
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>(".cs-line");
    if (!row || calm() || !matchMedia("(pointer: coarse)").matches) return;
    try {
      if (localStorage.getItem("pm_swipe_cart")) return;
      localStorage.setItem("pm_swipe_cart", "1");
    } catch {
      return;
    }
    const x = document.documentElement.dir === "rtl" ? 58 : -58;
    const timer = setTimeout(() => {
      row.parentElement!.dataset.side = x > 0 ? "1" : "-1";
      const a = row.animate([{ transform: "none" }, { transform: `translateX(${x}px)`, offset: 0.35 }, { transform: `translateX(${x}px)`, offset: 0.6 }, { transform: "none" }], { duration: 1300, easing: "ease-in-out" });
      a.onfinish = () => delete row.parentElement?.dataset.side;
    }, 750);
    return () => clearTimeout(timer);
  }, []);

  const remove = (l: Line, height: number, focus: boolean) => {
    const index = takeLine(l.e.k, l.e.c);
    if (index >= 0) setGone({ entry: l.e, index, name: l.p.name, height, focus });
  };

  const rows = lines.map((l) => <CartLine key={idOf(l.e)} line={l} currency={currency} onRemove={(h, focus) => remove(l, h, focus)} />);
  if (gone) {
    const at = lines.findIndex((l) => l.i >= gone.index);
    rows.splice(at < 0 ? rows.length : at, 0, <Undo key={`gone-${idOf(gone.entry)}`} gone={gone} onEnd={() => setGone((g) => (g === gone ? null : g))} />);
  }
  if (!rows.length) return null;
  return (
    <ul className="cs-lines" ref={list}>
      {rows}
    </ul>
  );
}

/** What stays in the place of a deleted product: its name and «تراجع», then it folds away. */
function Undo({ gone, onEnd }: { gone: Gone; onEnd: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  useLayoutEffect(() => {
    const el = ref.current!;
    if (gone.focus) el.querySelector("button")?.focus({ preventScroll: true });
    if (!calm()) el.animate([{ height: `${gone.height}px` }, { height: `${el.offsetHeight}px` }], { duration: 260, easing: EASE });
    const timer = setTimeout(() => {
      if (calm()) return end.current();
      // 10px = the space between two products
      el.animate([{ height: `${el.offsetHeight}px`, opacity: 1 }, { height: "0px", marginBottom: "-10px", opacity: 0 }], { duration: 240, easing: EASE, fill: "forwards" }).onfinish = () => end.current();
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  return (
    <li className="cs-gone" ref={ref} role="status">
      <span>{t("حُذف {0}", gone.name)}</span>
      <button
        type="button"
        onClick={() => {
          putLine(gone.entry, gone.index);
          onEnd();
        }}
      >
        {t("تراجع")}
      </button>
      <i style={{ animationDuration: `${UNDO_MS}ms` }} aria-hidden />
    </li>
  );
}

function CartLine({ line: { e, i, p }, currency, onRemove }: { line: Line; currency: string; onRemove: (height: number, focus: boolean) => void }) {
  const item = useRef<HTMLLIElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  /** The product leaves to one side, then «تراجع» takes its place. */
  const leave = (side: number, from = 0, focus = false) => {
    const box = item.current;
    const el = row.current;
    if (!box || !el || leaving.current) return;
    leaving.current = true;
    const done = () => onRemove(box.offsetHeight, focus);
    if (calm()) return done();
    box.dataset.side = String(side);
    box.dataset.full = "1";
    const w = box.offsetWidth + 20;
    el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${side * w}px)` }], { duration: 130 + 130 * (1 - Math.min(1, Math.abs(from) / w)), easing: "cubic-bezier(.4,0,.7,1)", fill: "forwards" }).onfinish = done;
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useEffect(() => {
    const box = item.current!;
    const el = row.current!;
    let id = -1;
    let [x0, y0, t0, dx, raf] = [0, 0, 0, 0, 0];
    let locked = false;
    const full = () => Math.abs(dx) > box.offsetWidth * 0.38;
    const paint = () => {
      raf = 0;
      el.style.transform = `translate3d(${dx}px,0,0)`;
      box.dataset.side = dx > 0 ? "1" : "-1";
      if (full() === (box.dataset.full === "1")) return;
      if (full()) box.dataset.full = "1";
      else delete box.dataset.full;
      // a light tap in the hand when letting go would delete (Android)
      navigator.vibrate?.(8);
    };
    const rest = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      el.style.transform = "";
      delete box.dataset.full;
    };
    const down = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" || !ev.isPrimary || leaving.current) return;
      [id, x0, y0, t0, dx, locked] = [ev.pointerId, ev.clientX, ev.clientY, ev.timeStamp, 0, false];
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      const [mx, my] = [ev.clientX - x0, ev.clientY - y0];
      if (!locked) {
        if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) id = -1;
        if (Math.abs(mx) < 9 || Math.abs(mx) < Math.abs(my) * 1.2) return;
        locked = true;
        el.setPointerCapture(id);
      }
      dx = mx - Math.sign(mx) * 9;
      raf ||= requestAnimationFrame(paint);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      id = -1;
      if (!locked) return;
      const quick = Math.abs(dx) > 46 && Math.abs(dx) / Math.max(1, ev.timeStamp - t0) > 0.55;
      const from = dx;
      rest();
      if (ev.type === "pointerup" && (quick || Math.abs(from) > box.offsetWidth * 0.38)) leaveRef.current(Math.sign(from), from);
      else if (!calm()) el.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,1.2,.4,1)" }).onfinish = () => id < 0 && delete box.dataset.side;
    };
    // the finger that swiped does not also press the button under it
    const click = (ev: MouseEvent) => {
      if (!locked) return;
      locked = false;
      ev.stopPropagation();
      ev.preventDefault();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, []);

  const side = () => (document.documentElement.dir === "rtl" ? 1 : -1);
  return (
    <li className="cs-item" ref={item}>
      <span className="cs-bin" aria-hidden>
        <Bin />
        {t("حذف")}
      </span>
      <div className="cs-line" ref={row}>
        <span className={`cs-pic${p.cut ? "" : " is-photo"}`}>
          <img src={e.k === "salad" && e.c === "beige" ? "/product/beige-480.webp" : p.img} alt="" draggable={false} />
        </span>
        <div className="cs-info">
          <strong>{p.name}</strong>
          {p.colors.length > 1 && (
            <div className="cs-colors" role="radiogroup" aria-label={t("اللون")}>
              {p.colors.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={e.c === c.key} className={`cs-color swatch-${c.key}`} onClick={() => setLine(i, { c: c.key })}>
                  <span className="dot" aria-hidden />
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <div className="cs-row">
            <div className="cs-qty">
              <button type="button" onClick={() => (e.q > 1 ? setLine(i, { q: e.q - 1 }) : leave(side(), 0, true))} aria-label={t("أقل")}>
                −
              </button>
              <span aria-live="polite">{e.q}</span>
              <button type="button" onClick={() => setLine(i, { q: Math.min(p.max, e.q + 1) })} disabled={e.q >= p.max} aria-label={t("أكثر")}>
                +
              </button>
            </div>
            <span className="cs-price">
              {p.wasCents > 0 && <s>{money(p.wasCents * e.q, currency)}</s>}
              {money(p.priceCents * e.q, currency)}
            </span>
          </div>
        </div>
        <button type="button" className="cs-remove" onClick={() => leave(side(), 0, true)} aria-label={t("حذف {0}", p.name)}>
          <Bin />
        </button>
      </div>
    </li>
  );
}
