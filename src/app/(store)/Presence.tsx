"use client";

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

type SiteNote = { id: string; title: string; body: string; url: string };

function seen(id: string): boolean {
  try {
    return (localStorage.getItem("pm_site_seen") ?? "").split(",").includes(id);
  } catch {
    return false;
  }
}
function markSeen(id: string) {
  try {
    const list = (localStorage.getItem("pm_site_seen") ?? "").split(",").filter(Boolean).slice(-9);
    localStorage.setItem("pm_site_seen", [...list, id].join(","));
  } catch {}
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
    const t = setTimeout(() => setLeaving(true), 12_000);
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
          if (!m || typeof m.id !== "string" || seen(m.id)) return;
          markSeen(m.id);
          setLeaving(false);
          setNote(m);
          ack(m.id, "shown");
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
    ack(note.id, "opened");
    close();
    if (note.url !== "/" || location.pathname !== "/") location.href = note.url;
  };
  return (
    <div className={`site-note${leaving ? " out" : ""}`} role="status" aria-live="polite">
      <button type="button" className="site-note-main" onClick={open}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={40} height={40} />
        <span>
          <strong dir="auto">{note.title}</strong>
          <span dir="auto">{note.body}</span>
        </span>
        {note.url !== "/" && <em>شاهد</em>}
      </button>
      <button type="button" className="site-note-x" onClick={close} aria-label="إغلاق">
        ×
      </button>
    </div>
  );
}
