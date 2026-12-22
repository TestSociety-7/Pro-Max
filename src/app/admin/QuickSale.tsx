"use client";
/* eslint-disable @next/next/no-img-element */
// «تخفيض سريع» (person 2026-12-22): choose products, a percent and how long. The store strikes the
// old price and counts down; when the time is up the normal price is back with nothing to do.

import { useEffect, useState, useTransition } from "react";
import { liveDiscount, salePrice, type Discounts } from "@/lib/content";
import { leftText } from "./fmt";
import { startDiscount, stopDiscount } from "./product-actions";

export type SaleRow = { key: string; name: string; img: string; price: number; /** why it cannot be discounted, "" = it can */ no: string };

const PERCENTS = [10, 15, 20, 25, 30];
const TIMES = [
  [6, "6 ساعات"],
  [24, "يوم"],
  [72, "3 أيام"],
  [168, "أسبوع"],
] as const;

export function QuickSale({ rows, initial, serverNow }: { rows: SaleRow[]; initial: Discounts; serverNow: number }) {
  const [sales, setSales] = useState(initial);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [percent, setPercent] = useState(20);
  const [hours, setHours] = useState(72);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const running = rows.flatMap((r) => {
    const d = liveDiscount(sales[r.key], r.price, now);
    return d ? [{ ...r, d }] : [];
  });
  const send = (go: () => ReturnType<typeof startDiscount>, done: string, after?: () => void) =>
    start(async () => {
      const r = await go().catch(() => ({ ok: false, message: "لا يوجد اتصال. لم يُحفظ التغيير." }) as Awaited<ReturnType<typeof startDiscount>>);
      if (r.sales) setSales(r.sales);
      if (r.ok) after?.();
      setNow(Date.now());
      setNote({ ok: r.ok, text: r.ok ? done : (r.message ?? "تعذّر الحفظ.") });
    });

  return (
    <section className="card qs" aria-labelledby="qs-t">
      <header className="qs-head">
        <div>
          <h2 id="qs-t">تخفيض سريع</h2>
          <p>اختر المنتجات والنسبة والمدة. السعر القديم يظهر مشطوباً مع عدّاد، ويرجع السعر وحده عند انتهاء الوقت.</p>
        </div>
        <button type="button" className={open ? "a-btn" : "a-btn a-btn-primary"} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          {open ? "إغلاق" : "ابدأ تخفيضاً"}
        </button>
      </header>

      {running.length > 0 && (
        <ul className="qs-live">
          {running.map((r) => (
            <li key={r.key}>
              <img src={r.img} alt="" width={48} height={48} loading="lazy" decoding="async" />
              <div>
                <b>{r.name}</b>
                <span>
                  <s>{r.price} ₪</s> <strong>{r.d.price} ₪</strong>
                </span>
                <small>باقي {leftText(r.d.endsAt - now)}</small>
              </div>
              <button type="button" className="a-btn" disabled={busy} onClick={() => send(() => stopDiscount(r.key), `رجع سعر «${r.name}» إلى ${r.price} ₪.`)}>
                إيقاف
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div className="qs-form">
          <fieldset>
            <legend>1. المنتجات</legend>
            <div className="qs-items">
              {rows.map((r) => {
                const on = picked.includes(r.key);
                return (
                  <label key={r.key} className={`${on ? "on" : ""}${r.no ? " is-no" : ""}`}>
                    <input type="checkbox" checked={on} disabled={!!r.no} onChange={() => setPicked((x) => (on ? x.filter((k) => k !== r.key) : [...x, r.key]))} />
                    <img src={r.img} alt="" width={52} height={52} loading="lazy" decoding="async" />
                    <span>
                      <b>{r.name}</b>
                      <small>{r.no || (on ? <><s>{r.price} ₪</s> <strong>{salePrice(r.price, percent)} ₪</strong></> : `${r.price} ₪`)}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>2. النسبة</legend>
            <div className="ob-quick">
              {PERCENTS.map((n) => (
                <button key={n} type="button" aria-pressed={percent === n} onClick={() => setPercent(n)}>
                  {n}%
                </button>
              ))}
              <label className="qs-other">
                <span className="sr-only">نسبة أخرى</span>
                <input inputMode="numeric" value={PERCENTS.includes(percent) ? "" : percent || ""} placeholder="أخرى" onChange={(e) => setPercent(Math.min(90, Number(e.target.value.replace(/\D/g, "")) || 0))} />%
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>3. المدة</legend>
            <div className="ob-quick">
              {TIMES.map(([h, label]) => (
                <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            className="a-btn a-btn-primary qs-go"
            disabled={busy || !picked.length || !percent}
            onClick={() => send(() => startDiscount(picked, percent, hours), "بدأ التخفيض وهو يظهر الآن في المتجر.", () => (setPicked([]), setOpen(false)))}
          >
            {busy ? "جارٍ الحفظ…" : picked.length ? `ابدأ خصم ${percent}% لمدة ${leftText(hours * 3_600_000)}` : "اختر منتجاً أولاً"}
          </button>
        </div>
      )}
      {note && (
        <p className={`qs-note${note.ok ? "" : " is-err"}`} role={note.ok ? "status" : "alert"}>
          {note.text}
        </p>
      )}
    </section>
  );
}
