"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { normalizeDigits } from "@/lib/validation";
import { IcCheck, IcOrders, IcPhone, IcSearch, IcUsers, IcWhatsApp, IcX } from "./icons";

export type CustomerRow = {
  key: string;
  name: string;
  phone: string;
  /** the number as WhatsApp needs it, "" when it is not a usable number */
  wa: string;
  area: string;
  orders: number;
  open: number;
  last: string;
  /** when their chat was last opened from here, "" = never */
  messaged: string;
  /** developer only */
  collected: string;
  ordersLink: boolean;
};

type Target = { key: string; name: string; wa: string; phone: string };
/** One sending round. Kept on the phone, so it goes on where it stopped if the phone closes the panel meanwhile. */
type Run = { text: string; list: Target[]; at: number; opened: string[] };

const RUN_KEY = "pm_wa_run";
const TEXT_KEY = "pm_wa_text";
const NAME = "{الاسم}";
const MAX = 1000;
const PAGE = 60; // long lists must stay light on iPhone

const FILTERS = [
  { key: "all", label: "الكل", test: () => true },
  { key: "new", label: "لم نراسلهم", test: (c: CustomerRow) => !c.messaged },
  { key: "open", label: "طلبهم مفتوح", test: (c: CustomerRow) => c.open > 0 },
  { key: "again", label: "طلبوا أكثر من مرة", test: (c: CustomerRow) => c.orders > 1 },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const people = (n: number) => (n === 1 ? "زبون واحد" : n === 2 ? "زبونين" : `${n} ${n <= 10 ? "زبائن" : "زبون"}`);
const ordersText = (n: number) => (n === 1 ? "طلب واحد" : n === 2 ? "طلبان" : `${n} ${n <= 10 ? "طلبات" : "طلباً"}`);
const fill = (text: string, name: string) => text.trim().replaceAll(NAME, name.trim());

const store = {
  get(k: string): string {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, v: string) {
    try {
      if (v) localStorage.setItem(k, v);
      else localStorage.removeItem(k);
    } catch {}
  },
};
function savedRun(): Run | null {
  try {
    const r = JSON.parse(store.get(RUN_KEY) || "null") as Run | null;
    return r && typeof r.text === "string" && Array.isArray(r.list) && Array.isArray(r.opened) && Number.isInteger(r.at) && r.at >= 0 && r.at < r.list.length ? r : null;
  } catch {
    return null;
  }
}
const keepRun = (r: Run | null) => store.set(RUN_KEY, r && r.at < r.list.length ? JSON.stringify(r) : "");

export function CustomersBoard({ customers, initialQuery }: { customers: CustomerRow[]; initialQuery: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [run, setRun] = useState<Run | null>(null);
  const [waiting, setWaiting] = useState<Run | null>(null);
  const [needText, setNeedText] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setText(store.get(TEXT_KEY).slice(0, MAX));
    setWaiting(savedRun());
  }, []);

  const write = (v: string) => {
    setText(v);
    setNeedText(false);
    store.set(TEXT_KEY, v);
  };
  const addName = () => {
    const el = area.current;
    const from = el?.selectionStart ?? text.length;
    const to = el?.selectionEnd ?? from;
    const next = text.slice(0, from) + NAME + text.slice(to);
    if (next.length > MAX) return;
    write(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(from + NAME.length, from + NAME.length);
    });
  };

  const q = useDeferredValue(query);
  const shown = useMemo(() => {
    const t = normalizeDigits(q).trim().toLowerCase();
    const n = t.replace(/\D/g, "").replace(/^0+/, "");
    const test = FILTERS.find((f) => f.key === filter)!.test;
    return customers.filter((c) => test(c) && (!t || c.name.toLowerCase().includes(t) || c.area.toLowerCase().includes(t) || (!!n && c.phone.replace(/\D/g, "").includes(n))));
  }, [customers, q, filter]);
  const usable = useMemo(() => shown.filter((c) => c.wa), [shown]);
  const allPicked = usable.length > 0 && usable.every((c) => picked.has(c.key));
  const targets = useMemo(() => customers.filter((c) => c.wa && picked.has(c.key)), [customers, picked]);

  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const toggleAll = () =>
    setPicked((p) => {
      const next = new Set(p);
      for (const c of usable) if (allPicked) next.delete(c.key);
        else next.add(c.key);
      return next;
    });

  const start = () => {
    if (!text.trim()) {
      setNeedText(true);
      area.current?.focus();
      area.current?.scrollIntoView({ block: "center" });
      return;
    }
    const r: Run = { text: text.trim(), at: 0, opened: [], list: targets.map(({ key, name, wa, phone }) => ({ key, name, wa, phone })) };
    keepRun(r);
    setWaiting(null);
    setRun(r);
  };
  const close = (r: Run) => {
    setRun(null);
    if (r.at >= r.list.length) {
      setPicked(new Set());
      setWaiting(null);
    } else setWaiting(r);
    router.refresh(); // «راسلناه» marks
  };

  const sample = targets[0]?.name ?? customers[0]?.name ?? "";

  return (
    <div className="cu">
      {waiting && (
        <section className="cu-resume" aria-label="إرسال لم يكتمل">
          <span className="cu-resume-ic">
            <IcWhatsApp />
          </span>
          <p>
            <strong>عندك إرسال لم يكتمل</strong>
            <span>
              وصلت إلى {waiting.at} من {waiting.list.length}
            </span>
          </p>
          <button
            type="button"
            className="cu-go"
            onClick={() => {
              setRun(waiting);
              setWaiting(null);
            }}
          >
            أكمل
          </button>
          <button
            type="button"
            className="cu-x"
            aria-label="إلغاء الإرسال الذي لم يكتمل"
            onClick={() => {
              keepRun(null);
              setWaiting(null);
            }}
          >
            <IcX />
          </button>
        </section>
      )}

      <section className="card cu-write" aria-labelledby="cu-write-h">
        <h2 id="cu-write-h">
          <IcWhatsApp /> رسالة واتساب للزبائن
        </h2>
        <label htmlFor="cu-text" className="sr-only">
          نص الرسالة
        </label>
        <textarea
          id="cu-text"
          ref={area}
          rows={3}
          maxLength={MAX}
          dir={text ? "auto" : "rtl"}
          value={text}
          onChange={(e) => write(e.target.value)}
          placeholder="اكتب رسالتك هنا"
          aria-invalid={needText || undefined}
          aria-describedby={needText ? "cu-need" : undefined}
        />
        <div className="cu-write-foot">
          <button type="button" className="cu-name-btn" onClick={addName}>
            + اسم الزبون
          </button>
          <small dir="ltr">
            {text.length} / {MAX}
          </small>
        </div>
        {needText && (
          <p id="cu-need" className="a-err" role="alert">
            اكتب الرسالة أولاً.
          </p>
        )}
        {text.includes(NAME) && sample && (
          <div className="cu-preview">
            <small>هكذا تصل إلى {sample}</small>
            <p className="cu-bubble" dir="auto">
              {fill(text, sample)}
            </p>
          </div>
        )}
      </section>

      <section aria-labelledby="cu-list-h">
        <div className="cu-list-head">
          <h2 id="cu-list-h">حدد الزبائن</h2>
          {usable.length > 0 && (
            <button type="button" className="cu-all" aria-pressed={allPicked} onClick={toggleAll}>
              {allPicked ? "إلغاء تحديدهم" : `تحديد الكل (${usable.length})`}
            </button>
          )}
        </div>
        <div className="search" role="search">
          <label htmlFor="cq" className="sr-only">
            ابحث في الزبائن
          </label>
          <IcSearch />
          <input
            id="cq"
            name="q"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="ابحث بالاسم أو الهاتف أو المدينة"
            autoComplete="off"
          />
        </div>
        <div className="cu-chips" role="group" aria-label="فرز الزبائن">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => {
                setFilter(f.key);
                setLimit(PAGE);
              }}
            >
              {f.label} <span>{customers.filter(f.test).length}</span>
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="empty">
            <h2>{customers.length ? "لا توجد نتائج" : "لا يوجد زبائن بعد"}</h2>
          </div>
        ) : (
          <ul className="cu-list">
            {shown.slice(0, limit).map((c) => (
              <li key={c.key} data-on={picked.has(c.key) || undefined}>
                <label className="cu-pick">
                  <input type="checkbox" aria-label={c.name} checked={picked.has(c.key)} disabled={!c.wa} onChange={() => toggle(c.key)} />
                  <span className="cu-check" aria-hidden>
                    <IcCheck />
                  </span>
                  <span className="cu-who">
                    <strong dir="auto">{c.name}</strong>
                    <span>
                      <bdi dir="ltr">{c.phone}</bdi>
                      {c.area && (
                        <>
                          {" · "}
                          <bdi>{c.area}</bdi>
                        </>
                      )}
                    </span>
                    <span>
                      {ordersText(c.orders)}
                      {c.open > 0 && <em> · {c.open} مفتوح</em>} · آخر طلب {c.last}
                    </span>
                    {c.collected && <span>تم تحصيله {c.collected}</span>}
                    {c.messaged && (
                      <span className="cu-sent">
                        <IcWhatsApp /> راسلناه {c.messaged}
                      </span>
                    )}
                    {!c.wa && <span className="cu-bad">الرقم غير صالح لواتساب</span>}
                  </span>
                </label>
                <span className="cu-side">
                  <a href={`tel:${c.phone}`} aria-label={`اتصل بـ ${c.name}`}>
                    <IcPhone />
                  </a>
                  {c.ordersLink && (
                    <Link href={`/admin?q=${encodeURIComponent(c.phone)}`} aria-label={`طلبات ${c.name}`}>
                      <IcOrders />
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {shown.length > limit && (
          <button type="button" className="a-btn cu-more" onClick={() => setLimit((n) => n + PAGE)}>
            عرض المزيد ({shown.length - limit})
          </button>
        )}
      </section>

      {targets.length > 0 && (
        <div className="cu-bar">
          <button type="button" className="cu-send" onClick={start}>
            <IcWhatsApp /> أرسل إلى {people(targets.length)}
          </button>
          <button type="button" className="cu-x" aria-label="إلغاء التحديد" onClick={() => setPicked(new Set())}>
            <IcX />
          </button>
        </div>
      )}

      {run && <SendRun initial={run} onClose={close} />}
    </div>
  );
}

/** One customer after another: a tap opens the chat with the message written, coming back shows the next one. */
function SendRun({ initial, onClose }: { initial: Run; onClose: (r: Run) => void }) {
  const [run, setRun] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  const moving = useRef(0);
  // what the next tap continues from, also while the chat is opening
  const latest = useRef(initial);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => clearTimeout(moving.current);
  }, []);

  const go = (at: number, opened = latest.current.opened) => {
    const next = { ...latest.current, at, opened };
    latest.current = next;
    keepRun(next);
    return next;
  };
  const who = run.list[run.at];
  const total = run.list.length;

  const open = (e: React.MouseEvent) => {
    if (moving.current) {
      e.preventDefault(); // a double tap must not skip anyone
      return;
    }
    if (!navigator.sendBeacon?.("/api/admin-customer-wa", who.key)) {
      fetch("/api/admin-customer-wa", { method: "POST", body: who.key, keepalive: true }).catch(() => {});
    }
    const next = go(run.at + 1, [...new Set([...run.opened, who.key])]);
    // only after the link has opened: changing it now would open the next customer's chat instead
    moving.current = window.setTimeout(() => {
      moving.current = 0;
      setRun(next);
    }, 700);
  };
  const jump = (at: number) => {
    if (!moving.current) setRun(go(at));
  };

  return (
    <dialog
      ref={dialog}
      className="cu-run"
      aria-labelledby="cu-run-h"
      onCancel={(e) => {
        e.preventDefault();
        onClose(latest.current);
      }}
    >
      <header>
        <h2 id="cu-run-h">{who ? `${run.at + 1} من ${total}` : "انتهى الإرسال"}</h2>
        <button type="button" className="cu-x" aria-label="إغلاق" onClick={() => onClose(latest.current)}>
          <IcX />
        </button>
      </header>
      <div className="cu-track" role="progressbar" aria-label="تقدم الإرسال" aria-valuemin={0} aria-valuemax={total} aria-valuenow={run.at}>
        <i style={{ transform: `scaleX(${run.at / total})` }} />
      </div>

      {who ? (
        <>
          <div className="cu-now" key={who.key}>
            <p className="cu-now-who">
              <strong dir="auto">{who.name}</strong>
              <bdi dir="ltr">{who.phone}</bdi>
            </p>
            <p className="cu-bubble" dir="auto">
              {fill(run.text, who.name)}
            </p>
          </div>
          <footer>
            {/* api.whatsapp.com, not wa.me: wa.me breaks the icons in the text */}
            <a
              className="cu-send"
              data-logged
              href={`https://api.whatsapp.com/send?phone=${who.wa}&text=${encodeURIComponent(fill(run.text, who.name))}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={open}
            >
              <IcWhatsApp /> افتح واتساب
            </a>
            <p className="cu-tip">اضغط إرسال في واتساب، ثم ارجع هنا للزبون التالي.</p>
            <div className="cu-run-more">
              <button type="button" disabled={run.at === 0} onClick={() => jump(run.at - 1)}>
                السابق
              </button>
              <button type="button" onClick={() => jump(run.at + 1)}>
                تخطَّ هذا الزبون
              </button>
            </div>
          </footer>
        </>
      ) : (
        <>
          <div className="cu-done">
            <span>
              <IcCheck />
            </span>
            <p>{run.opened.length > 0 ? `فتحنا محادثة ${people(run.opened.length)}.` : "لم تُفتح أي محادثة."}</p>
          </div>
          <footer>
            <button type="button" className="cu-send" onClick={() => onClose(latest.current)}>
              <IcUsers /> رجوع للزبائن
            </button>
            <div className="cu-run-more">
              <button type="button" onClick={() => jump(run.at - 1)}>
                السابق
              </button>
            </div>
          </footer>
        </>
      )}
    </dialog>
  );
}
