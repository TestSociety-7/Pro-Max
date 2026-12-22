"use client";

import { SHOP_TZ } from "@/lib/shoptime";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: SHOP_TZ, hour: "numeric", hour12: false }));
  if (h >= 5 && h < 12) return "صباح الخير";
  if (h >= 12 && h < 18) return "مساء الخير";
  return "مساء النور";
}

const SEEN = "pm_admin_hello";
const HOME = "pm_admin_home"; // the page this phone is greeted on: HELLO_BOOT covers it before anything is drawn

/** Welcome after signing in: 3D logo, greeting and today's summary.
 *  Every account is greeted by its name (person 2026-12-22): after signing in, and once each time the panel is
 *  opened again while still signed in. Order (person 2026-12-22): the greeting alone, it fades away, then the
 *  panel comes in. html[data-hello] keeps the panel out of sight until then (admin.css «welcome»). */
export function Welcome({ name, summary, signedIn }: { name: string; summary: string; signedIn: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"in" | "out" | "gone">("gone");
  const [hello, setHello] = useState("أهلاً بك");

  const leave = useRef(() => {});

  // before the first paint, so the panel is never seen ahead of the greeting
  useLayoutEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const show = () => root.removeAttribute("data-hello");
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN) === "1";
      sessionStorage.setItem(SEEN, "1");
      localStorage.setItem(HOME, window.location.pathname);
    } catch {}
    if (!signedIn && seen) return show();

    root.setAttribute("data-hello", "wait");
    setHello(greeting());
    setPhase("in");
    if (window.location.search.includes("welcome=1")) router.replace(window.location.pathname, { scroll: false }); // drop ?welcome=1 so a reload doesn't replay it
    let left = false;
    leave.current = () => {
      if (left) return;
      left = true;
      setPhase("out");
      after(reduce ? 50 : 450, () => {
        setPhase("gone");
        root.setAttribute("data-hello", "enter");
        after(600, show);
      });
    };
    after(reduce ? 1200 : 2600, () => leave.current());
    return () => {
      timers.forEach(clearTimeout);
      show();
    };
    // once per opening: dropping ?welcome=1 must not restart or cut the greeting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "gone") return null;
  // on <body>: inside the animated page wrapper it would be centred on the whole list, off the screen
  return createPortal(
    <div className={`welcome welcome-${phase}`} role="status" onClick={() => leave.current()}>
      <div className="welcome-cube" aria-hidden>
        <span className="wf wf-1">P</span>
        <span className="wf wf-2">MAX</span>
        <span className="wf wf-3">7×1</span>
        <span className="wf wf-4">P</span>
      </div>
      <p className="welcome-hi">{hello} 👋</p>
      <h2 className="welcome-title">
        أهلاً <bdi>{name}</bdi>
      </h2>
      <p className="welcome-sub">
        {summary}
      </p>
      <span className="welcome-bar" aria-hidden />
    </div>,
    document.body,
  );
}
