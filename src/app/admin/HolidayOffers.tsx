"use client";
/* eslint-disable @next/next/no-img-element */
// «عروض الأعياد» (person 2026-12-24): Christmas and New Year 2027 prices, for the developer and the
// owner. Prices are filled in as suggestions; nothing reaches customers before the switch is on.

import { useEffect, useState, useTransition } from "react";
import { oldPrice, percentOff } from "@/lib/content";
import { HOLIDAYS, holidayNow, holidayPrice, holidayYear, SUGGESTED_OFF, type HolidayKind, type Holidays } from "@/lib/holiday";
import { seasonEnd, seasonPic } from "@/lib/season";
import { SHOP_TZ } from "@/lib/shoptime";
import { saveHoliday } from "./product-actions";
import type { SaleRow } from "./QuickSale";

const PERCENTS = [5, 10, 15, 20, 25];
const day = (ms: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "numeric", timeZone: SHOP_TZ }).format(ms);

export function HolidayOffers({ rows, initial, serverNow }: { rows: SaleRow[]; initial: Holidays; serverNow: number }) {
  const [saved, setSaved] = useState(initial);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="hol" aria-labelledby="hol-t">
      <h2 id="hol-t">عروض الأعياد</h2>
      <p className="hol-lead">الأسعار هنا مقترحة، وغيّرها كما تريد. لا يراها الزبائن قبل أن تشغّل العرض، وبعد العيد ترجع الأسعار العادية وحدها.</p>
      <div className="hol-list">
        {HOLIDAYS.map((kind) => (
          <HolidayCard key={kind} kind={kind} rows={rows} saved={saved} now={now} onSaved={setSaved} />
        ))}
      </div>
    </section>
  );
}

type Line = { on: boolean; price: string };

function HolidayCard({ kind, rows, saved, now, onSaved }: { kind: HolidayKind; rows: SaleRow[]; saved: Holidays; now: number; onSaved: (h: Holidays) => void }) {
  const sale = saved[kind];
  const start = (): Record<string, Line> =>
    Object.fromEntries(
      rows.map((r) => {
        const own = sale.prices?.[r.key];
        return [r.key, { on: !r.no && (sale.prices ? !!own : true), price: String(own ?? holidayPrice(r.price, SUGGESTED_OFF[kind])) }];
      }),
    );
  const [lines, setLines] = useState(start);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, run] = useTransition();

  const on = now < sale.until;
  const waiting = on && holidayNow(saved, now) !== kind;
  const end = on ? sale.until : seasonEnd(kind, now);
  const year = holidayYear(kind, now);
  const title = kind === "christmas" ? "عروض الكريسماس" : `عروض سنة جديدة ${year}`;
  const chosen = rows.filter((r) => !r.no && lines[r.key]?.on);

  const change = (next: Record<string, Line>) => {
    setLines(next);
    setDirty(true);
    setNote(null);
  };
  const save = (turnOn: boolean, done: string) =>
    run(async () => {
      const prices = Object.fromEntries(chosen.map((r) => [r.key, Number(lines[r.key].price) || 0]));
      const r = await saveHoliday(kind, prices, turnOn).catch(() => ({ ok: false, message: "لا يوجد اتصال. لم يُحفظ التغيير." }) as Awaited<ReturnType<typeof saveHoliday>>);
      if (r.ok && r.holidays) {
        onSaved(r.holidays);
        setDirty(false);
      } else setOpen(true);
      setNote({ ok: r.ok, text: r.ok ? done : (r.message ?? "تعذّر الحفظ.") });
    });
  const startText = kind === "newyear" && now < saved.christmas.until ? `تم التشغيل. تبدأ وحدها بعد انتهاء عروض الكريسماس، يوم ${day(saved.christmas.until)}.` : "تم التشغيل، والزبائن يرون العروض الآن.";

  return (
    <article className={`card hol-card${on ? " is-on" : ""}`}>
      <header>
        <img src={seasonPic(kind, year)} alt="" width={1280} height={794} loading="lazy" decoding="async" />
        <div>
          <h3>{title}</h3>
          <p role="status">
            <b>{waiting ? `تبدأ يوم ${day(saved.christmas.until)}` : on ? "ظاهرة للزبائن الآن" : "متوقفة"}</b>
            <span>تنتهي بعد يوم {day(end - 1)}</span>
          </p>
        </div>
        <label className="switch" title={on ? "إيقاف" : "تشغيل"}>
          <input type="checkbox" checked={on} disabled={busy} data-logged aria-label={`${on ? "إيقاف" : "تشغيل"} ${title}`} onChange={() => save(!on, on ? "تم الإيقاف، ورجعت الأسعار العادية." : startText)} />
          <span aria-hidden />
        </label>
      </header>

      {!open && (
        <ul className="hol-sum" aria-label="المنتجات وأسعارها">
          {chosen.map((r) => (
            <li key={r.key}>
              <img src={r.img} alt="" width={44} height={44} loading="lazy" decoding="async" />
              <span>{r.name}</span>
              <span>
                <s>{r.price} ₪</s> <strong>{lines[r.key].price} ₪</strong>
              </span>
            </li>
          ))}
          {!chosen.length && <li className="is-none">لا يوجد منتج مختار.</li>}
        </ul>
      )}

      {open && (
        <div className="hol-edit">
          <fieldset>
            <legend>خصم واحد لكل المنتجات المختارة</legend>
            <div className="ob-quick">
              {PERCENTS.map((n) => (
                <button key={n} type="button" onClick={() => change(Object.fromEntries(rows.map((r) => [r.key, lines[r.key].on ? { on: true, price: String(holidayPrice(r.price, n)) } : lines[r.key]])))}>
                  {n}%
                </button>
              ))}
            </div>
          </fieldset>
          <ul className="hol-rows">
            {rows.map((r) => {
              const l = lines[r.key];
              const price = Number(l.price) || 0;
              const bad = l.on && !(price > 0 && price < r.price);
              return (
                <li key={r.key} className={r.no ? "is-no" : l.on ? "on" : ""}>
                  <label className="hol-pick">
                    <input type="checkbox" checked={l.on} disabled={!!r.no} onChange={() => change({ ...lines, [r.key]: { ...l, on: !l.on } })} />
                    <i aria-hidden />
                    <img src={r.img} alt="" width={48} height={48} loading="lazy" decoding="async" />
                    <span>
                      <b>{r.name}</b>
                      <small className={bad ? "is-bad" : undefined}>
                        {r.no || (bad ? `اكتب سعراً أقل من ${r.price} ₪` : l.on ? `بدل ${r.price} ₪، يوفّر ${Math.round((oldPrice(r.price, price) - price) * 100) / 100} ₪ (${percentOff(r.price, price)}%)` : `${r.price} ₪، بدون عرض`)}
                      </small>
                    </span>
                  </label>
                  {l.on && !r.no && (
                    <label className="hol-price">
                      <span className="sr-only">سعر {r.name} في العيد</span>
                      <input
                        inputMode="decimal"
                        value={l.price}
                        aria-invalid={bad || undefined}
                        onChange={(e) => change({ ...lines, [r.key]: { ...l, price: e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^\d.]/g, "") } })}
                      />
                      ₪
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {note && (
        <p className={`qs-note${note.ok ? "" : " is-err"}`} role={note.ok ? "status" : "alert"}>
          {note.text}
        </p>
      )}
      <div className="hol-acts">
        {open ? (
          <>
            <button type="button" className="a-btn a-btn-primary" disabled={busy || !dirty} onClick={() => save(on, on && !waiting ? "تم الحفظ، والزبائن يرون الأسعار الجديدة." : "تم حفظ الأسعار.")}>
              {busy ? "جارٍ الحفظ…" : "حفظ الأسعار"}
            </button>
            <button
              type="button"
              className="a-btn"
              disabled={busy}
              onClick={() => {
                if (dirty) setLines(start());
                setDirty(false);
                setNote(null);
                setOpen(false);
              }}
            >
              {dirty ? "إلغاء" : "إغلاق"}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="a-btn" onClick={() => (setOpen(true), setNote(null))}>
              تعديل الأسعار
            </button>
            <a className="a-btn" href={`/?season=${kind}&offers=${kind}`} target="_blank" rel="noopener">
              شاهدها في المتجر
            </a>
          </>
        )}
      </div>
    </article>
  );
}
