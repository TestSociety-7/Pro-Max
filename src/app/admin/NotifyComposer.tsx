"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { broadcastToCustomers, type BroadcastResult } from "./actions";
import { IcBell } from "./icons";
import type { PushStat } from "@/lib/ops";

type Link = { url: string; name: string; img: string };

/** Developer: write a notification, see how it looks, confirm, send to every customer who allowed notifications. */
export function NotifyComposer({ customers, admins, links, installs, history }: { customers: number; admins: number; links: Link[]; installs: { total: number; ios: number; android: number }; history: PushStat[] }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = title.trim() !== "" && body.trim() !== "";
  const total = customers + admins;
  const target = links.find((l) => l.url === url) ?? links[0];

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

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
    start(async () => {
      const r = await broadcastToCustomers(fd).catch(() => ({ ok: false, msg: "تعذّر الإرسال. حاول مرة أخرى." }) as BroadcastResult);
      setResult(r);
      if (r.ok) {
        setTitle("");
        setBody("");
      }
      router.refresh(); // devices that turned notifications off are gone now: show the new count
    });
  };

  return (
    <div className="nb">
      <div className="nb-reach card">
        <span className="nb-reach-ic">
          <IcBell />
        </span>
        <div>
          <strong>
            <b>{customers}</b> {customers === 1 ? "جهاز زبون" : "أجهزة زبائن"} سيصلها الإشعار
          </strong>
          <span>
            فقط الزبائن الذين وافقوا على الإشعارات يصلهم الإشعار.{admins > 0 ? ` ويصل أيضاً إلى ${admins} ${admins === 1 ? "جهاز" : "أجهزة"} في لوحة التحكم.` : ""}
          </span>
        </div>
      </div>

      {/* how many customers opened the store as an app from the home screen (person 2026-12-17) */}
      <div className="nb-reach card nb-installs">
        <span className="nb-reach-ic">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="6" y="2.5" width="12" height="19" rx="3" />
            <path d="M11 18.5h2" />
          </svg>
        </span>
        <div>
          <strong>
            <b>{installs.total}</b> {installs.total === 1 ? "زبون ثبّت" : "زبائن ثبّتوا"} الموقع كتطبيق
          </strong>
          <span>
            iPhone: {installs.ios} · Android: {installs.android}
            {installs.total - installs.ios - installs.android > 0 ? ` · أخرى: ${installs.total - installs.ios - installs.android}` : ""}. يُحسب الجوال عندما يفتح الموقع من أيقونة الشاشة الرئيسية (العدّ بدأ 17 ديسمبر).
          </span>
        </div>
      </div>

      <div className="nb-grid">
        <div className="card nb-form">
          <div className="a-field">
            <label htmlFor="nb-title">العنوان</label>
            <input id="nb-title" value={title} maxLength={60} placeholder="مثال: وصل منتج جديد" onChange={(e) => (setTitle(e.target.value), setArmed(false))} />
            <small className="nb-count">{title.length}/60</small>
          </div>
          <div className="a-field">
            <label htmlFor="nb-body">النص</label>
            <textarea id="nb-body" rows={3} value={body} maxLength={180} placeholder="مثال: المقلى الصحي وصل! اطلبه الآن والدفع عند الاستلام." onChange={(e) => (setBody(e.target.value), setArmed(false))} />
            <small className="nb-count">{body.length}/180</small>
          </div>
          <div className="a-field">
            <span className="a-label">عند الضغط على الإشعار يفتح</span>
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

          <button type="button" className={`a-btn a-btn-primary a-btn-lg nb-send${armed ? " armed" : ""}`} disabled={!ready || pending || total === 0} onClick={send}>
            <IcBell />
            {pending ? "جارٍ الإرسال…" : armed ? `اضغط مرة أخرى للتأكيد: إرسال إلى ${customers} ${customers === 1 ? "زبون" : "زبائن"}` : "إرسال الإشعار"}
          </button>
          {total === 0 && <p className="a-hint">لا يوجد زبائن فعّلوا الإشعارات بعد.</p>}
          {result && (
            <p className={`a-msg ${result.ok ? "a-msg-ok" : "a-msg-err"}`} role="status">
              {result.msg}
            </p>
          )}
        </div>

        <div className="nb-preview" aria-label="شكل الإشعار على الهاتف">
          <p className="a-label">هكذا يظهر على هاتف الزبون</p>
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
        </div>
      </div>

      {/* what happened to each notification (person 2026-12-17: know how many phones got it) */}
      <div className="card nb-history">
        <h2>الإشعارات المرسلة</h2>
        {history.length ? (
          <ul>
            {history.map((h) => (
              <li key={h.tag}>
                <div className="nbh-top">
                  <strong dir="auto">{h.title}</strong>
                  <small>{new Date(h.sentAt).toLocaleString("ar-u-nu-latn", { timeZone: "Asia/Jerusalem", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
                </div>
                <div className="nbh-nums">
                  <span><b>{h.accepted}</b> من {h.devices} أُرسل</span>
                  <span><b>{h.shown}</b> ظهر على الهاتف</span>
                  <span><b>{h.opened}</b> فتحوه</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="a-hint">لم يُرسل أي إشعار بعد التحديث.</p>
        )}
        <p className="a-hint">
          «أُرسل» = قبلته خدمة Apple أو Google للهاتف. «ظهر» = الهاتف عرضه فعلاً (يتحدّث خلال دقائق، والهاتف المطفأ يُحسب عندما يشتغل). «فتحوه» = ضغطوا عليه.
        </p>
      </div>
    </div>
  );
}
