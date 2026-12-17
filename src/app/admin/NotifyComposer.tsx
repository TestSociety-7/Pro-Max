"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { broadcastToCustomers, liveNow, stopSiteMessage, type BroadcastResult } from "./actions";
import { IcBell } from "./icons";
import type { PushStat, SiteMessageStat } from "@/lib/ops";

type Link = { url: string; name: string; img: string };
type Mode = "push" | "site" | "both";

const MINUTES = [
  { v: 5, label: "5 دقائق" },
  { v: 60, label: "ساعة" },
  { v: 1440, label: "24 ساعة" },
];

const when = (iso: string) => new Date(iso).toLocaleString("ar-u-nu-latn", { timeZone: "Asia/Jerusalem", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const timeOnly = (iso: string) => new Date(iso).toLocaleTimeString("ar-u-nu-latn", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" });

function PhoneIc() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <path d="M11 18.5h2" />
    </svg>
  );
}
function SiteIc() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18M7 13.5h6" />
    </svg>
  );
}

/**
 * Developer (person 2026-12-17): one tidy page to reach customers.
 * Phone notification to everyone who allowed notifications, and/or a message inside the store
 * for whoever is browsing now (and whoever opens the store while it is on).
 */
export function NotifyComposer({
  customers,
  admins,
  links,
  installs,
  history,
  siteHistory,
  activeId,
  live: firstLive,
}: {
  customers: number;
  admins: number;
  links: Link[];
  installs: { total: number; ios: number; android: number };
  history: PushStat[];
  siteHistory: SiteMessageStat[];
  activeId: string | null;
  live: { total: number; ordering: number };
}) {
  const [mode, setMode] = useState<Mode>("push");
  const [minutes, setMinutes] = useState(60);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [live, setLive] = useState(firstLive);
  const [pending, start] = useTransition();
  const [stopping, startStop] = useTransition();
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = title.trim() !== "" && body.trim() !== "";
  const target = links.find((l) => l.url === url) ?? links[0];
  const push = mode !== "site";
  const site = mode !== "push";
  const active = activeId ? siteHistory.find((m) => m.id === activeId) ?? null : null;

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => setLive(firstLive), [firstLive]);

  // live count of people on the store, refreshed every 10 seconds while the page is open
  useEffect(() => {
    let off = false;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      liveNow()
        .then((v) => !off && setLive(v))
        .catch(() => {});
    };
    const t = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      off = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const pick = (m: Mode) => (setMode(m), setArmed(false), setResult(null));

  const send = () => {
    if (!ready || pending) return;
    if (!armed) {
      setArmed(true);
      setResult(null);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setArmed(false), 6000);
      return;
    }
    setArmed(false);
    const fd = new FormData();
    fd.set("title", title);
    fd.set("body", body);
    fd.set("url", url);
    fd.set("mode", mode);
    fd.set("minutes", String(minutes));
    start(async () => {
      const r = await broadcastToCustomers(fd).catch(() => ({ ok: false, msg: "تعذّر الإرسال. حاول مرة أخرى." }) as BroadcastResult);
      setResult(r);
      if (r.ok) {
        setTitle("");
        setBody("");
      }
      router.refresh();
    });
  };

  const stop = (id: string) =>
    startStop(async () => {
      await stopSiteMessage(id).catch(() => {});
      router.refresh();
    });

  const who = [push && `${customers} ${customers === 1 ? "هاتف" : "هواتف"}`, site && `${live.total} على الموقع الآن`].filter(Boolean).join(" + ");
  const sendLabel = mode === "push" ? "إرسال الإشعار" : mode === "site" ? "عرض الرسالة في الموقع" : "إرسال الإشعار والرسالة";
  const disabled = !ready || pending || (mode === "push" && customers + admins === 0);

  // phone notifications and site messages in one list, newest first
  const feed = [
    ...history.map((h) => ({ kind: "push" as const, at: h.sentAt, key: h.tag, h })),
    ...siteHistory.map((m) => ({ kind: "site" as const, at: m.createdAt, key: m.id, m })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);

  return (
    <div className="nb">
      {/* the numbers at a glance */}
      <div className="nb-stats">
        <div className="nb-stat nb-stat-live">
          <span className="nb-stat-top">
            <i className={`nb-dot${live.total > 0 ? " on" : ""}`} aria-hidden />
            على الموقع الآن
          </span>
          <b>{live.total}</b>
          <small>{live.ordering > 0 ? `${live.ordering} في صفحة الدفع` : "يتحدّث كل 10 ثوانٍ"}</small>
        </div>
        <div className="nb-stat">
          <span className="nb-stat-top">
            <IcBell /> الإشعارات مفعّلة
          </span>
          <b>{customers}</b>
          <small>{customers === 1 ? "هاتف زبون" : "هواتف زبائن"}{admins > 0 ? ` + ${admins} لوحة التحكم` : ""}</small>
        </div>
        <div className="nb-stat">
          <span className="nb-stat-top">
            <PhoneIc /> مثبّت كتطبيق
          </span>
          <b>{installs.total}</b>
          <small>
            iPhone {installs.ios} · Android {installs.android}
          </small>
        </div>
      </div>

      {active && (
        <div className="nb-active">
          <span className="nb-active-ic">
            <SiteIc />
          </span>
          <div>
            <strong>رسالة ظاهرة الآن في الموقع</strong>
            <span dir="auto">«{active.title}» · حتى {timeOnly(active.untilAt)} · ظهرت لـ {active.shown} · ضغطوا {active.opened}</span>
          </div>
          <button type="button" className="a-btn" disabled={stopping} onClick={() => stop(active.id)}>
            {stopping ? "…" : "إيقاف"}
          </button>
        </div>
      )}

      <div className="nb-grid">
        <div className="card nb-form">
          <div className="a-field">
            <span className="a-label">كيف تصل للزبائن؟</span>
            <div className="nb-modes" role="radiogroup" aria-label="طريقة الإرسال">
              <button type="button" role="radio" aria-checked={mode === "push"} className={mode === "push" ? "on" : undefined} onClick={() => pick("push")}>
                <IcBell />
                <strong>إشعار للهواتف</strong>
                <small>{customers} {customers === 1 ? "هاتف" : "هواتف"}</small>
              </button>
              <button type="button" role="radio" aria-checked={mode === "site"} className={mode === "site" ? "on" : undefined} onClick={() => pick("site")}>
                <SiteIc />
                <strong>رسالة داخل الموقع</strong>
                <small>{live.total} الآن</small>
              </button>
              <button type="button" role="radio" aria-checked={mode === "both"} className={mode === "both" ? "on" : undefined} onClick={() => pick("both")}>
                <span className="nb-both" aria-hidden>
                  <IcBell />
                  <SiteIc />
                </span>
                <strong>الاثنين معاً</strong>
                <small>الأوسع وصولاً</small>
              </button>
            </div>
            <small className="nb-mode-hint">
              {mode === "push"
                ? "يصل كإشعار على شاشة الهاتف لمن وافق على الإشعارات، حتى لو الموقع مغلق."
                : mode === "site"
                  ? "تظهر في أعلى الموقع لكل من يتصفح الآن، ولكل من يفتح الموقع خلال المدة التي تختارها. مرة واحدة لكل زبون."
                  : "إشعار للهواتف + رسالة في أعلى الموقع لمن يتصفح."}
            </small>
          </div>

          <div className="a-field">
            <label htmlFor="nb-title">العنوان</label>
            <input id="nb-title" value={title} maxLength={60} placeholder="مثال: خصم على العصارة اليوم" onChange={(e) => (setTitle(e.target.value), setArmed(false))} />
            <small className="nb-count">{title.length}/60</small>
          </div>
          <div className="a-field">
            <label htmlFor="nb-body">النص</label>
            <textarea id="nb-body" rows={3} value={body} maxLength={180} placeholder="مثال: العصارة البطيئة بسعر خاص اليوم فقط، والدفع عند الاستلام." onChange={(e) => (setBody(e.target.value), setArmed(false))} />
            <small className="nb-count">{body.length}/180</small>
          </div>
          <div className="a-field">
            <span className="a-label">عند الضغط يفتح</span>
            <div className="nb-links" role="radiogroup" aria-label="الصفحة التي تفتح">
              {links.map((l) => (
                <button key={l.url} type="button" role="radio" aria-checked={url === l.url} className={url === l.url ? "on" : undefined} onClick={() => (setUrl(l.url), setArmed(false))}>
                  {l.img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.img} alt="" loading="lazy" />
                  ) : (
                    <span className="nb-home" aria-hidden>
                      ⌂
                    </span>
                  )}
                  <span>{l.name}</span>
                </button>
              ))}
            </div>
          </div>
          {site && (
            <div className="a-field">
              <span className="a-label">تبقى الرسالة في الموقع لمدة</span>
              <div className="nb-chips" role="radiogroup" aria-label="مدة الرسالة">
                {MINUTES.map((m) => (
                  <button key={m.v} type="button" role="radio" aria-checked={minutes === m.v} className={minutes === m.v ? "on" : undefined} onClick={() => (setMinutes(m.v), setArmed(false))}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button type="button" className={`a-btn a-btn-primary a-btn-lg nb-send${armed ? " armed" : ""}`} disabled={disabled} onClick={send}>
            {mode === "site" ? <SiteIc /> : <IcBell />}
            {pending ? "جارٍ الإرسال…" : armed ? `اضغط مرة أخرى للتأكيد: ${who}` : sendLabel}
          </button>
          {mode === "push" && customers + admins === 0 && <p className="a-hint">لا يوجد زبائن فعّلوا الإشعارات بعد.</p>}
          {result && (
            <p className={`a-msg ${result.ok ? "a-msg-ok" : "a-msg-err"}`} role="status">
              {result.msg}
            </p>
          )}
        </div>

        <div className="nb-preview" aria-label="المعاينة">
          {push && (
            <>
              <p className="a-label">إشعار على هاتف الزبون</p>
              <div className="nb-phone">
                <div className="nb-note">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon-192.png" alt="" />
                  <div>
                    <div className="nb-note-top">
                      <strong dir="auto">{title || "عنوان الإشعار"}</strong>
                      <small>الآن</small>
                    </div>
                    <p dir="auto">{body || "نص الإشعار يظهر هنا."}</p>
                  </div>
                </div>
                <p className="nb-opens">يفتح: {target.name}</p>
              </div>
            </>
          )}
          {site && (
            <>
              <p className="a-label">رسالة في أعلى الموقع</p>
              <div className="nb-site">
                <div className="nb-site-bar" />
                <div className="nb-site-note">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon-192.png" alt="" />
                  <span>
                    <strong dir="auto">{title || "عنوان الرسالة"}</strong>
                    <span dir="auto">{body || "نص الرسالة يظهر هنا."}</span>
                  </span>
                  {url !== "/" && <em>شاهد</em>}
                  <i aria-hidden>×</i>
                </div>
                <div className="nb-site-page" aria-hidden>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card nb-history">
        <h2>السجل</h2>
        {feed.length ? (
          <ul>
            {feed.map((f) =>
              f.kind === "push" ? (
                <li key={f.key}>
                  <div className="nbh-top">
                    <span className="nbh-kind">
                      <IcBell /> إشعار
                    </span>
                    <strong dir="auto">{f.h.title}</strong>
                    <small>{when(f.h.sentAt)}</small>
                  </div>
                  <div className="nbh-nums">
                    <span>
                      <b>{f.h.accepted}</b> من {f.h.devices} أُرسل
                    </span>
                    <span>
                      <b>{f.h.shown}</b> ظهر على الهاتف
                    </span>
                    <span>
                      <b>{f.h.opened}</b> فتحوه
                    </span>
                  </div>
                </li>
              ) : (
                <li key={f.key}>
                  <div className="nbh-top">
                    <span className="nbh-kind site">
                      <SiteIc /> في الموقع
                    </span>
                    <strong dir="auto">{f.m.title}</strong>
                    <small>{when(f.m.createdAt)}</small>
                  </div>
                  <div className="nbh-nums">
                    <span>
                      <b>{f.m.online}</b> كانوا على الموقع
                    </span>
                    <span>
                      <b>{f.m.shown}</b> ظهرت لهم
                    </span>
                    <span>
                      <b>{f.m.opened}</b> ضغطوا
                    </span>
                    {f.m.id === activeId ? <span className="nbh-on">ظاهرة الآن</span> : null}
                  </div>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="a-hint">لم يُرسل شيء بعد.</p>
        )}
        <p className="a-hint">
          إشعار: «أُرسل» = قبلته خدمة Apple أو Google، «ظهر» = الهاتف عرضه فعلاً، «فتحوه» = ضغطوا عليه. رسالة الموقع: «ظهرت لهم» = عدد الزبائن الذين رأوها (من كان على الموقع ومن دخل بعدها).
        </p>
      </div>
    </div>
  );
}
