"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const POLL_MS = 15_000;

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type PushState = "busy" | "on" | "off" | "denied" | "ios-install" | "unsupported";

/**
 * Keeps the tracking page live: checks for updates, shows them in the page, as a browser
 * notification (when allowed) and, after the customer turns it on, as Web Push (works on
 * iPhone once the page is added to the home screen).
 */
export function TrackLive({ token, version, vapidKey, orderRef }: { token: string; version: string; vapidKey: string; orderRef: string }) {
  const router = useRouter();
  const current = useRef(version);
  const [toast, setToast] = useState("");
  const [push, setPush] = useState<PushState>("busy");
  const [help, setHelp] = useState(false);

  useEffect(() => {
    current.current = version;
  }, [version]);

  // remember this order on the phone and make "add to home screen" open this page
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("pm_orders") || "[]") as { ref: string; t: string; at: number }[];
      if (!list.some((x) => x.t === token)) localStorage.setItem("pm_orders", JSON.stringify([{ ref: orderRef, t: token, at: Date.now() }, ...list].slice(0, 20)));
    } catch {}
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link) link.href = `/manifest.webmanifest?start=${encodeURIComponent(`/track/${token}`)}`;
  }, [token, orderRef]);

  const check = useCallback(async () => {
    try {
      const r = await fetch(`/api/track/${token}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { v: string; text: string };
      if (d.v && d.v !== current.current) {
        current.current = d.v;
        setToast(d.text || "تم تحديث حالة طلبك");
        if ("vibrate" in navigator) navigator.vibrate?.([100, 50, 100]);
        // a browser notification too, when allowed and no push subscription will deliver it
        if (push !== "on" && "Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
          try {
            const reg = await navigator.serviceWorker?.getRegistration("/track");
            if (reg) reg.showNotification(`طلبك ${orderRef}`, { body: d.text, icon: "/icon-192.png", tag: `order-${orderRef}`, data: { url: `/track/${token}` } });
            else new Notification(`طلبك ${orderRef}`, { body: d.text, icon: "/icon-192.png" });
          } catch {}
        }
        router.refresh();
      }
    } catch {
      /* offline: next tick */
    }
  }, [token, router, push, orderRef]);

  useEffect(() => {
    const id = setInterval(check, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [check]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  // notifications: service worker + current state
  useEffect(() => {
    (async () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (!("serviceWorker" in navigator) || !vapidKey) return setPush("unsupported");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/track" }).catch(() => null);
      if (!reg || !("PushManager" in window) || !("Notification" in window)) return setPush(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setPush("denied");
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        fetch(`/api/track/${token}/push`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) }).catch(() => {});
        setPush("on");
      } else setPush("off");
    })();
  }, [token, vapidKey]);

  const enable = async () => {
    if (push === "ios-install" || push === "denied") return setHelp(true);
    if (push !== "off" && push !== "on") return;
    const prev = push;
    setPush("busy");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/track");
      if (!reg) return setPush(prev);
      const existing = await reg.pushManager.getSubscription();
      if (prev === "on" && existing) {
        await fetch(`/api/track/${token}/push`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: existing.endpoint }) });
        await existing.unsubscribe();
        return setPush("off");
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setPush(perm === "denied" ? "denied" : "off");
      const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
      const r = await fetch(`/api/track/${token}/push`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub) });
      setPush(r.ok ? "on" : "off");
    } catch (e) {
      console.warn("push setup failed", e);
      setPush(prev);
    }
  };

  const label: Record<PushState, string> = {
    busy: "جارٍ التحقق…",
    on: "الإشعارات مفعّلة 🔔",
    off: "فعّل إشعارات طلبك",
    denied: "فعّل إشعارات طلبك",
    "ios-install": "فعّل إشعارات طلبك",
    unsupported: "الإشعارات غير مدعومة في هذا المتصفح",
  };

  return (
    <>
      <button type="button" className={`btn btn-block track-bell bell-${push}`} onClick={enable} disabled={push === "busy" || push === "unsupported"} aria-pressed={push === "on"}>
        {label[push]}
      </button>
      <p className="track-hint">هذه الصفحة تتحدث تلقائياً. احفظ الرابط أو أضفها للشاشة الرئيسية لمتابعة طلبك.</p>

      {toast && (
        <div className="track-toast" role="status" aria-live="polite" onClick={() => setToast("")}>
          <strong>تحديث على طلبك</strong>
          <span>{toast}</span>
        </div>
      )}

      {help && (
        <div className="track-sheet-bg" onClick={() => setHelp(false)}>
          <div className="track-sheet" role="dialog" aria-modal="true" aria-labelledby="th-title" onClick={(e) => e.stopPropagation()}>
            <h3 id="th-title">تفعيل الإشعارات</h3>
            {push === "denied" ? (
              <p>سبق ورفضت الإشعارات. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات، ثم أعد فتح هذه الصفحة.</p>
            ) : (
              <ol>
                <li>
                  على آيفون (Safari): اضغط زر المشاركة <span aria-hidden>⎋</span> ثم «إضافة إلى الشاشة الرئيسية».
                </li>
                <li>افتح الصفحة من أيقونتها على الشاشة الرئيسية.</li>
                <li>اضغط «فعّل إشعارات طلبك» واختر «السماح».</li>
              </ol>
            )}
            <p className="track-hint">بدون الإشعارات تبقى كل التحديثات ظاهرة في هذه الصفحة.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => setHelp(false)}>
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
}
