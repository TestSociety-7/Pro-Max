"use client";

import { useEffect, useRef, useState } from "react";

const num = (s: string) => {
  const m = s.match(/\d[\d,]*/);
  return m ? Number(m[0].replace(/,/g, "")) : NaN;
};

/**
 * The price drops in front of the customer (person 2026-12-17): when a discounted price comes on
 * screen it starts at the old price and counts down to the new one, then gives a small pop.
 * The page is rendered with the real price, so without JavaScript nothing changes.
 */
export function PriceDrop({ text, was }: { text: string; was?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const to = num(text);
  const from = num(was ?? "");

  useEffect(() => {
    const el = ref.current;
    if (!el || !(from > to) || !Number.isFinite(to) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let timer = 0;
    const run = () => {
      setShown(from);
      const start = performance.now() + 220;
      const dur = 900;
      const step = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - start) / dur));
        const e = 1 - Math.pow(1 - k, 3);
        setShown(Math.round(from - (from - to) * e));
        if (k < 1) raf = requestAnimationFrame(step);
        else {
          setShown(null);
          setDone(true);
          timer = window.setTimeout(() => setDone(false), 700);
        }
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) {
          io.disconnect();
          run();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [from, to]);

  const out = shown === null ? text : text.replace(/\d[\d,]*/, String(shown));
  return (
    <span ref={ref} className={`price-drop${shown !== null ? " is-counting" : ""}${done ? " is-done" : ""}`}>
      {out}
    </span>
  );
}
