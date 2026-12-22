"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { t } from "./lang";

// one clock for every countdown on the page; it stops when none is shown
let now = 0;
let timer = 0;
const subs = new Set<() => void>();
const tick = () => {
  now = Date.now();
  subs.forEach((f) => f());
};
function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    now = Date.now();
    timer = window.setInterval(tick, 1000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size) clearInterval(timer);
  };
}
const read = () => now || (now = Date.now());
const refreshed = new Set<number>();

const two = (n: number) => String(n).padStart(2, "0");

/**
 * The time left on an offer (person 2026-12-22): four small boxes, or one short line inside a tag.
 * The second it ends the page asks the server for the new prices, once.
 */
export function Countdown({ to, line = false }: { to: number; line?: boolean }) {
  const router = useRouter();
  const at = useSyncExternalStore(subscribe, read, () => 0);
  const over = at > 0 && at >= to;
  useEffect(() => {
    if (!over || refreshed.has(to)) return;
    refreshed.add(to);
    const id = setTimeout(() => router.refresh(), 1200);
    return () => clearTimeout(id);
  }, [over, to, router]);
  if (over) return null;
  const left = at ? Math.floor((to - at) / 1000) : -1;
  const [d, h, m, s] = left < 0 ? [0, 0, 0, 0] : [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
  const show = (n: number) => (left < 0 ? "--" : two(n));
  const spoken = d ? t("ينتهي خلال {0} يوم و {1} ساعة", d, h) : h ? t("ينتهي خلال {0} ساعة", h) : t("ينتهي خلال {0} دقيقة", m + 1);
  if (line)
    return (
      <span className="cd-line">
        <span className="sr-only">{spoken}</span>
        <span aria-hidden>
          {d > 0 && <bdi className="cd-d">{t("{0} يوم", d)}</bdi>}
          <bdi dir="ltr">{[h, m, s].map(show).join(":")}</bdi>
        </span>
      </span>
    );
  const parts: [number, string][] = [[h, t("ساعة")], [m, t("دقيقة")], [s, t("ثانية")]];
  if (d > 0) parts.unshift([d, t("يوم")]);
  return (
    <span className={`cd${left >= 0 && left < 3600 ? " is-last" : ""}`} role="timer" aria-live="off" aria-label={left < 0 ? undefined : spoken}>
      {parts.map(([n, label]) => (
        <span key={label} aria-hidden>
          <b>
            {/* a new key each time, so the number slides in */}
            <i key={n}>{show(n)}</i>
          </b>
          <small>{label}</small>
        </span>
      ))}
    </span>
  );
}
