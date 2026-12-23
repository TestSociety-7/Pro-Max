"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "./lang";

const num = (s: string) => {
  const m = s.match(/\d[\d,]*/);
  return m ? Number(m[0].replace(/,/g, "")) : NaN;
};

/**
 * Old price, then the new one (person 2026-12-22). When it comes on screen a line is drawn across
 * the old price, the new price counts down from it and lands with a small pop and one glint of light. The page is rendered
 * with the final prices, so without JavaScript or with reduced motion nothing moves.
 */
export function Price({ text, was = "" }: { text: string; was?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState<"" | "wait" | "drop" | "done">("");
  const [shown, setShown] = useState<number | null>(null);
  const to = num(text);
  const from = num(was);

  useEffect(() => {
    const el = ref.current;
    if (!el || !(from > to) || !Number.isFinite(to) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let timer = 0;
    const run = () => {
      setStep("drop");
      setShown(from);
      const start = performance.now() + 380; // the line is drawn first
      const dur = 800;
      const tick = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - start) / dur));
        const e = 1 - Math.pow(1 - k, 3);
        setShown(Math.round(from - (from - to) * e));
        if (k < 1) raf = requestAnimationFrame(tick);
        else {
          setShown(null);
          setStep("done");
          timer = window.setTimeout(() => setStep(""), 1700);
        }
      };
      raf = requestAnimationFrame(tick);
    };
    setStep("wait");
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((x) => x.isIntersecting)) return;
        io.disconnect();
        run();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      setStep("");
      setShown(null);
    };
  }, [from, to]);

  return (
    <span ref={ref} className={`prc${was ? " has-was" : ""}${step ? ` is-${step}` : ""}`}>
      {was && (
        <s>
          <span className="sr-only">{t("السعر قبل الخصم {0}", was)}</span>
          <span aria-hidden>{was}</span>
        </s>
      )}
      <b>{shown === null ? text : text.replace(/\d[\d,]*/, String(shown))}</b>
    </span>
  );
}
