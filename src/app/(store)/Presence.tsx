"use client";

import { t } from "./lang";
import { useEffect, useState } from "react";

const BEAT_MS = 25_000;

function visitorId(): string {
  const make = () => {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  };
  try {
    let id = sessionStorage.getItem("pm_vid");
    if (!id) {
      id = make();
      sessionStorage.setItem("pm_vid", id);
    }
    return id;
  } catch {
    return make();
  }
}

/** Opened from the home-screen icon: tell the store once per phone, so the developer sees how many installed it. */
function reportInstalled() {
  try {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone || localStorage.getItem("pm_app_seen")) return;
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    const id = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
    const ua = navigator.userAgent;
    const platform = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : "other";
    fetch("/api/app-install", { method: "POST", body: JSON.stringify({ id, platform }), keepalive: true, headers: { "Content-Type": "application/json" } })
      .then((r) => r.ok && localStorage.setItem("pm_app_seen", "1"))
      .catch(() => {});
  } catch {}
}

type SiteNote = { id: string; title: string; body: string; url: string; showSecs?: number; maxViews?: number; delaySecs?: number; place?: string; theme?: string };

// How many times this phone saw each message (person 2026-12-18: the developer picks "times per customer").
// Each view is on a different visit; the in-memory set also stops repeats when the browser blocks storage.
const shownThisPage = new Set<string>();
function viewsOf(id: string): number {
  try {
    const map = JSON.parse(localStorage.getItem("pm_site_views") ?? "{}") as Record<string, number>;
    if (typeof map[id] === "number") return map[id];
    // messages seen before this change were kept as a plain list
    return (localStorage.getItem("pm_site_seen") ?? "").split(",").includes(id) ? 1 : 0;
  } catch {
    return 0;
  }
}
function shownThisVisit(id: string): boolean {
  if (shownThisPage.has(id)) return true;
  try {
    return (sessionStorage.getItem("pm_site_visit") ?? "").split(",").includes(id);
  } catch {
    return false;
  }
}
function countView(id: string): number {
  shownThisPage.add(id);
  const n = viewsOf(id) + 1;
  try {
    const map = JSON.parse(localStorage.getItem("pm_site_views") ?? "{}") as Record<string, number>;
    map[id] = n;
    const keep = Object.keys(map).slice(-10);
    localStorage.setItem("pm_site_views", JSON.stringify(Object.fromEntries(keep.map((k) => [k, map[k]]))));
    const v = (sessionStorage.getItem("pm_site_visit") ?? "").split(",").filter(Boolean).slice(-9);
    sessionStorage.setItem("pm_site_visit", [...v, id].join(","));
  } catch {}
  return n;
}
function ack(tag: string, kind: "shown" | "opened") {
  fetch("/api/push-ack", { method: "POST", body: JSON.stringify({ tag, kind }), keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
}

/** Anonymous heartbeat so the admin sees how many people are on the site now. No personal data. */
export function Presence() {
  // a message the developer sent from «إرسال إشعار» to people browsing now (person 2026-12-17)
  const [note, setNote] = useState<SiteNote | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!note) return;
    const secs = note.showSecs ?? 12;
    if (secs <= 0) return; // stays until the customer closes it
    const t = setTimeout(() => setLeaving(true), secs * 1000);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => (setNote(null), setLeaving(false)), 320);
    return () => clearTimeout(t);
  }, [leaving]);

  useEffect(() => {
    if (/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent) && !navigator.userAgent.includes("PMTest")) return;
    const id = visitorId();
    let later: ReturnType<typeof setTimeout> | undefined;
    reportInstalled();
    // "order" = the checkout sheet is open (html[data-sheet]), or the inline order form is on screen
    const where = () => {
      if (document.documentElement.dataset.sheet) return "order";
      const order = document.getElementById("order");
      if (!order) return "home";
      const r = order.getBoundingClientRect();
      return r.height > 0 && r.top < innerHeight * 0.6 && r.bottom > 0 ? "order" : "home";
    };
    const send = (bye = false) => {
      const body = JSON.stringify({ id, path: where(), bye });
      if (bye && navigator.sendBeacon) {
        navigator.sendBeacon("/api/presence", new Blob([body], { type: "application/json" }));
        return;
      }
      fetch("/api/presence", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } })
        .then(async (r) => {
          if (r.status !== 200) return;
          const m = ((await r.json().catch(() => null)) as { m?: SiteNote } | null)?.m;
          if (!m || typeof m.id !== "string" || shownThisVisit(m.id)) return;
          const max = m.maxViews ?? 1;
          if (max > 0 && viewsOf(m.id) >= max) return;
          const n = countView(m.id);
          const show = () => {
            setLeaving(false);
            setNote(m);
            // "ظهرت لهم" counts customers, so only the first time on this phone
            if (n === 1) ack(m.id, "shown");
          };
          const wait = Math.max(0, Math.min(60, m.delaySecs ?? 0)) * 1000;
          if (wait) later = setTimeout(show, wait);
          else show();
        })
        .catch(() => {});
    };
    send();
    // tell the admin straight away when someone opens or closes the checkout
    let last = where();
    const check = () => {
      const now = where();
      if (now !== last) {
        last = now;
        send();
      }
    };
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sheet"] });
    const order = document.getElementById("order");
    const io = order ? new IntersectionObserver(check, { threshold: [0, 0.2, 0.5] }) : null;
    if (order) io?.observe(order);
    const t = setInterval(() => document.visibilityState === "visible" && send(), BEAT_MS);
    // Switching apps or locking the phone only pauses the beats (the visitor drops off the
    // count after a few minutes); "bye" is sent only when the page is really left.
    const onVis = () => document.visibilityState === "visible" && send();
    const onHide = () => send(true);
    const onShow = (e: PageTransitionEvent) => e.persisted && send();
    document.addEventListener("visibilitychange", onVis);
    addEventListener("pagehide", onHide);
    addEventListener("pageshow", onShow);
    return () => {
      clearInterval(t);
      if (later) clearTimeout(later);
      io?.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      removeEventListener("pagehide", onHide);
      removeEventListener("pageshow", onShow);
    };
  }, []);

  if (!note) return null;
  const close = () => setLeaving(true);
  const open = () => {
    // «ضغطوا» counts customers, so one tap per phone
    try {
      const done = (localStorage.getItem("pm_site_opened") ?? "").split(",");
      if (!done.includes(note.id)) {
        localStorage.setItem("pm_site_opened", [...done.filter(Boolean).slice(-9), note.id].join(","));
        ack(note.id, "opened");
      }
    } catch {
      ack(note.id, "opened");
    }
    close();
    if (note.url !== "/" || location.pathname !== "/") location.href = note.url;
  };
  return (
    <div className={`site-note${note.place === "bottom" ? " bottom" : ""}${note.theme === "xmas" || note.theme === "newyear" ? ` fest ${note.theme}` : ""}${leaving ? " out" : ""}`} role="status" aria-live="polite">
      {note.theme === "xmas" || note.theme === "newyear" ? (
        <span className="sn-fx" aria-hidden>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <i key={i} />
          ))}
        </span>
      ) : null}
      <button type="button" className="site-note-main" onClick={open}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={40} height={40} />
        <span>
          <strong dir="auto">{t(note.title)}</strong>
          <span dir="auto">{t(note.body)}</span>
        </span>
        {note.url !== "/" && <em>{t("شاهد")}</em>}
      </button>
      <button type="button" className="site-note-x" onClick={close} aria-label={t("إغلاق")}>
        ×
      </button>
    </div>
  );
}
