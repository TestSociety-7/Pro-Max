"use client";

import { useEffect, useState } from "react";
import { customerName, enableNotifications, isFinished, isIos, isStandalone, myOrderStatuses, savedOrders } from "./customer";
import { OrderStage, type StagePic } from "./OrderStage";

type InstallEvt = Event & { prompt: () => Promise<void> };

/**
 * The store as an app, without accounts: a premium welcome back by name, a «طلباتي» button,
 * an install card, and a clear yes / no question before any notification permission.
 */
/** A small greeting with the customer's name at the top of the home page, every visit. */
export function HelloName() {
  const [name, setName] = useState("");
  useEffect(() => setName(customerName().split(/\s+/)[0] ?? ""), []);
  if (!name) return null;
  return (
    <p className="hello-name" dir="rtl">
      <span aria-hidden>👋</span> أهلاً <strong dir="auto">{name}</strong>، سعداء بعودتك
    </p>
  );
}

export function WelcomeBack() {
  const [name, setName] = useState("");
  const [last, setLast] = useState<{ ref: string; statusLabel: string; t: string; pics: StagePic[] } | null>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const n = customerName();
    if (!n || sessionStorage.getItem("pm_welcomed")) return;
    sessionStorage.setItem("pm_welcomed", "1");
    setName(n.split(/\s+/)[0]);
    setShow(true);
    const saved = savedOrders();
    if (saved.length)
      fetch("/api/my-orders", { method: "POST", body: JSON.stringify({ tokens: [saved[0].t] }) })
        .then((r) => r.json())
        .then((d) => d.orders?.[0] && setLast(d.orders[0]))
        .catch(() => {});
    const t = setTimeout(() => setShow(false), 7000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="welcome-back" role="status" aria-live="polite">
      <div className="wb-card">
        <span className="wb-glow" aria-hidden />
        {last ? (
          <OrderStage pics={last.pics ?? []} size="sm" />
        ) : (
          <span className="wb-mark" aria-hidden>
            P
          </span>
        )}
        <div className="wb-text">
          <small>أهلاً بعودتك</small>
          <strong dir="auto">{name} ✨</strong>
          {last ? (
            <a href={`/track/${last.t}`}>
              طلبك <bdi dir="ltr">{last.ref}</bdi>: {last.statusLabel} ←
            </a>
          ) : (
            <span>سعداء برؤيتك من جديد</span>
          )}
        </div>
        <button type="button" className="wb-close" onClick={() => setShow(false)} aria-label="إغلاق">
          ×
        </button>
      </div>
    </div>
  );
}

/** Parcel icon used by the «طلباتي / تتبّع طلبك» entries. */
export function ParcelIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5z" />
      <path d="M3 8.5 12 14l9-5.5M12 14v7" />
      <path d="m7.5 5.8 9 5.4" />
    </svg>
  );
}

/**
 * Badge number: orders from this phone that are still on their way (not delivered,
 * cancelled or failed, and still existing). 0 on the server, so the first paint matches.
 */
export function useOrderCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () =>
      myOrderStatuses().then((l) => {
        if (live) setN(l.filter((o) => !isFinished(o.status) && savedOrders().some((s) => s.t === o.t)).length);
      });
    load();
    window.addEventListener("promax:orders", load);
    return () => {
      live = false;
      window.removeEventListener("promax:orders", load);
    };
  }, []);
  return n;
}

/** «طلباتي» (phones that ordered) or «تتبّع طلبك» in the top bar, always visible. */
export function MyOrdersLink() {
  const n = useOrderCount();
  return (
    <a className={`my-orders-link${n ? " has-orders" : ""}`} href="/track">
      <span className="mol-icon">
        <ParcelIcon />
        {n > 0 && <span className="mol-dot" aria-hidden />}
      </span>
      <span className="mol-text">{n ? "طلباتي" : "تتبّع طلبك"}</span>
      {n > 0 && <span className="mo-count">{n}</span>}
    </a>
  );
}

/** Install the store as an app (Android prompt, or the iPhone steps). */
export function InstallCard({ compact = false, home = false, prompt = false }: { compact?: boolean; home?: boolean; prompt?: boolean }) {
  const [evt, setEvt] = useState<InstallEvt | null>(null);
  const [mode, setMode] = useState<"hidden" | "android" | "ios">("hidden");
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (isStandalone() || localStorage.getItem("pm_install") === "no" || (prompt && sessionStorage.getItem("pm_install_prompted"))) return;
    const phone = isIos() || /Android/i.test(navigator.userAgent);
    if (!phone) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reveal = () => {
      if (prompt) sessionStorage.setItem("pm_install_prompted", "1");
      setMode(isIos() ? "ios" : "android");
    };
    if (prompt) timer = setTimeout(reveal, 9000);
    else reveal();
    const on = (e: Event) => {
      e.preventDefault();
      if (isIos()) return;
      setEvt(e as InstallEvt);
      setMode("android");
    };
    const installed = () => { localStorage.setItem("pm_install", "yes"); setMode("hidden"); };
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", installed);
    return () => { if (timer) clearTimeout(timer); window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", installed); };
  }, [prompt]);
  if (mode === "hidden") return null;
  return (
    <div className={`install-card${compact ? " is-compact" : ""}${home ? " is-home" : ""}${prompt ? " is-prompt" : ""}`}>
      <span className="ic-icon" aria-hidden>
        <img src="/icon-192.png" alt="" width={44} height={44} />
      </span>
      <div className="ic-text">
        <strong>{home || prompt ? "ثبّت برو ماكس على هاتفك" : "ثبّت Pro Max كتطبيق"}</strong>
        <span>{home || prompt ? "أضفه إلى الشاشة الرئيسية لتفتحه بسرعة وتتابع طلبك." : "افتح طلباتك بلمسة، وتصلك إشعارات طلبك على الهاتف."}</span>
      </div>
      <div className="ic-actions">
        <button
          type="button"
          className="btn btn-primary btn-small"
          onClick={async () => {
            if (evt) {
              await evt.prompt();
              setMode("hidden");
            } else setHelp(true);
          }}
        >
          {home || prompt ? "إضافة للشاشة" : "تثبيت"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            localStorage.setItem("pm_install", "no");
            setMode("hidden");
          }}
        >
          لاحقاً
        </button>
      </div>
      {help && (
        <div className="track-sheet-bg" onClick={() => setHelp(false)}>
          <div className="track-sheet" role="dialog" aria-modal="true" aria-labelledby="ins-title" onClick={(e) => e.stopPropagation()}>
            {mode === "ios" ? (
              <>
                <h3 id="ins-title">ثبّت التطبيق على آيفون</h3>
                <ol>
                  <li>
                    اضغط زر المشاركة <span aria-hidden>⎋</span> أسفل Safari.
                  </li>
                  <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
                  <li>افتح Pro Max من أيقونته على الشاشة الرئيسية.</li>
                </ol>
              </>
            ) : (
              <>
                <h3 id="ins-title">ثبّت التطبيق على أندرويد</h3>
                <ol>
                  <li>
                    اضغط زر القائمة <span aria-hidden>⋮</span> أعلى المتصفح.
                  </li>
                  <li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>
                  <li>افتح Pro Max من أيقونته على الشاشة الرئيسية.</li>
                </ol>
              </>
            )}
            <button type="button" className="btn btn-primary btn-block" onClick={() => setHelp(false)}>
              فهمت
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A clear question before the browser's own permission prompt: «نعم» or «لا».
 * Asked ONCE per phone: any answer («نعم» or «لا») or closing it is remembered and the
 * sheet never shows again (the bell on the tracking page still works).
 */
export function NotifyConsent({ vapidKey, delay = 1200, token }: { vapidKey: string; delay?: number; token?: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ask" | "busy" | "on" | "ios-install" | "denied" | "unsupported" | "off">("ask");
  useEffect(() => {
    if (!vapidKey || !("Notification" in window || isIos())) return;
    if ("Notification" in window && Notification.permission !== "default") {
      // already allowed: quietly add this order to the phone's subscription
      if (Notification.permission === "granted") enableNotifications(vapidKey, token).catch(() => {});
      return;
    }
    if (localStorage.getItem("pm_notif")) return;
    const t = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(t);
  }, [vapidKey, delay, token]);
  if (!open) return null;
  const yes = async () => {
    localStorage.setItem("pm_notif", "yes");
    setState("busy");
    const r = await enableNotifications(vapidKey, token).catch(() => "unsupported" as const);
    setState(r);
    if (r === "on") setTimeout(() => setOpen(false), 1600);
  };
  const no = () => {
    if (!localStorage.getItem("pm_notif")) localStorage.setItem("pm_notif", "no");
    setOpen(false);
  };
  return (
    <div className="track-sheet-bg consent-bg" onClick={no}>
      <div className="track-sheet consent" role="dialog" aria-modal="true" aria-labelledby="nc-title" onClick={(e) => e.stopPropagation()}>
        <span className="consent-bell" aria-hidden>
          🔔
        </span>
        <h3 id="nc-title">هل تريد إشعارات طلبك؟</h3>
        {state === "on" ? (
          <p>تم! سيصلك إشعار عند قبول طلبك، وتجهيزه، وخروجه للتوصيل، ووصوله.</p>
        ) : state === "ios-install" ? (
          <p>على آيفون تعمل الإشعارات بعد إضافة الموقع للشاشة الرئيسية: زر المشاركة ⎋ ← «إضافة إلى الشاشة الرئيسية»، ثم افتحه من الأيقونة.</p>
        ) : state === "denied" ? (
          <p>الإشعارات مرفوضة في إعدادات المتصفح. يمكنك السماح بها من إعدادات الموقع لاحقاً.</p>
        ) : state === "unsupported" ? (
          <p>هذا المتصفح لا يدعم الإشعارات. ستجد كل التحديثات في صفحة «طلباتي».</p>
        ) : (
          <p>نرسل لك إشعاراً واضحاً عند كل تحديث: قبول الطلب، التجهيز، الخروج للتوصيل والوصول. بدون إعلانات.</p>
        )}
        {state === "ask" || state === "busy" ? (
          <div className="consent-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={yes} disabled={state === "busy"}>
              {state === "busy" ? "لحظة…" : "نعم، أرسلوا لي"}
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={no}>
              لا، شكراً
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-block" onClick={no}>
            إغلاق
          </button>
        )}
      </div>
    </div>
  );
}
