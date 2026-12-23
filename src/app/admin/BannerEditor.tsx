"use client";
/* eslint-disable @next/next/no-img-element */
// «البانر الكبير» at the top of the home page (person 2026-12-23): which products, their order,
// photo and words, or no banner at all. Every change is saved at once.

import { useEffect, useRef, useState } from "react";
import { MAX_BANNER } from "@/lib/content";
import { sendPhoto } from "./ImagePicker";
import { patchProduct, saveBanner, type BoardResult } from "./product-actions";
import { IcPlus } from "./icons";

export type BannerRow = {
  key: string;
  name: string;
  img: string;
  /** the photo chosen for the banner only, "" = the product's own */
  own: string;
  phrase: string;
  /** what is shown while `phrase` is empty */
  first: string;
  on: boolean;
  /** why customers do not see it now although it is chosen, "" = they do */
  why: string;
};

export function BannerEditor({ rows: initial, off: initialOff }: { rows: BannerRow[]; off: boolean }) {
  const [rows, setRows] = useState(initial);
  const [off, setOff] = useState(initialOff);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // the server's list wins whenever the page is loaded again
  useEffect(() => setRows(initial), [initial]);
  useEffect(() => setOff(initialOff), [initialOff]);

  /** The screen changes at once; if saving fails it goes back and says why. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = (send: () => Promise<BoardResult>, undo: () => void, done: string) => {
    queue.current = queue.current.then(async () => {
      const r = await send().catch((): BoardResult => ({ ok: false, message: "لا يوجد اتصال. لم يُحفظ التغيير." }));
      if (!r.ok) undo();
      setMsg({ ok: r.ok, text: r.ok ? done : (r.message ?? "تعذّر الحفظ.") });
    });
    return queue.current;
  };
  const put = (key: string, v: Partial<BannerRow>) => setRows((x) => x.map((r) => (r.key === key ? { ...r, ...v } : r)));

  const chosen = rows.filter((r) => r.on);
  const rest = rows.filter((r) => !r.on);
  const seen = chosen.filter((r) => !r.why).slice(0, MAX_BANNER);

  const move = (r: BannerRow, d: -1 | 1) => {
    const next = [...chosen];
    const at = next.indexOf(r);
    [next[at], next[at + d]] = [next[at + d], next[at]];
    const all = [...next, ...rest];
    const before = rows;
    setRows(all);
    save(() => saveBanner({ order: all.map((x) => x.key) }), () => setRows(before), `«${r.name}» صار رقم ${at + d + 1} في البانر`);
  };
  const toggle = (r: BannerRow, on: boolean) => {
    put(r.key, { on });
    save(() => patchProduct(r.key, { banner: on }), () => put(r.key, { on: !on }), on ? `«${r.name}» في البانر` : `«${r.name}» خارج البانر`);
  };
  const words = (r: BannerRow, value: string) => {
    const phrase = value.trim();
    if (phrase === r.phrase) return;
    put(r.key, { phrase });
    save(() => saveBanner({ key: r.key, phrase }), () => put(r.key, { phrase: r.phrase }), "تم حفظ الكلام");
  };
  const photo = async (r: BannerRow, file?: File) => {
    if (!file) return;
    setBusy(r.key);
    setMsg(null);
    try {
      const up = await sendPhoto(file, 480);
      if (!up.ok) return setMsg({ ok: false, text: up.message });
      const url = URL.createObjectURL(file);
      put(r.key, { own: url });
      await save(() => saveBanner({ key: r.key, img: up.image }), () => put(r.key, { own: r.own }), "تم تغيير الصورة");
    } catch {
      setMsg({ ok: false, text: "تعذّر قراءة هذه الصورة. جرّب صورة أخرى." });
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="card bd-cats bb" aria-labelledby="bb-t">
      <h2 id="bb-t">
        <button type="button" aria-expanded={show} onClick={() => setShow((x) => !x)}>
          البانر الكبير
          <small>{off ? "مخفي" : `يظهر فيه الآن: ${seen.length}`}</small>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      {show && (
        <>
          <label className="switch">
            <input
              type="checkbox"
              checked={!off}
              onChange={(e) => {
                const v = !e.target.checked;
                setOff(v);
                save(() => saveBanner({ off: v }), () => setOff(!v), v ? "تم إخفاء البانر من الرئيسية" : "البانر ظاهر في الرئيسية");
              }}
            />
            <span aria-hidden />
            ظاهر أعلى الصفحة الرئيسية
          </label>
          {!off && (
            <>
              <ul className="bb-list">
                {chosen.map((r, i) => (
                  <li key={r.key} className={r.why ? "is-out" : ""}>
                    <label className="bb-pic">
                      {(r.own || r.img) && <img src={r.own || r.img} alt="" loading="lazy" decoding="async" />}
                      <em>{busy === r.key ? "نرفع…" : "غيّر"}</em>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={!!busy}
                        aria-label={`غيّر صورة ${r.name} في البانر`}
                        onChange={(e) => {
                          photo(r, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <div className="bb-info">
                      <strong>{r.name}</strong>
                      {r.why && <small className="bb-why">{r.why}، لا يظهر الآن</small>}
                      <input
                        key={r.phrase}
                        defaultValue={r.phrase}
                        placeholder={r.first}
                        maxLength={24}
                        dir="rtl"
                        enterKeyHint="done"
                        aria-label={`كلام البانر فوق ${r.name}`}
                        onBlur={(e) => words(r, e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      />
                    </div>
                    <div className="bd-order">
                      <button type="button" disabled={i === 0} onClick={() => move(r, -1)} aria-label={`قدّم ${r.name}`}>
                        ↑
                      </button>
                      <button type="button" disabled={i === chosen.length - 1} onClick={() => move(r, 1)} aria-label={`أخّر ${r.name}`}>
                        ↓
                      </button>
                      <button type="button" onClick={() => toggle(r, false)}>
                        إزالة
                      </button>
                      {r.own && (
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => {
                            put(r.key, { own: "" });
                            save(() => saveBanner({ key: r.key, img: null }), () => put(r.key, { own: r.own }), "رجعت صورة المنتج الأصلية");
                          }}
                        >
                          الصورة الأصلية
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {rest.length > 0 && (
                <div className="bd-cat-row">
                  {rest.map((r) => (
                    <button key={r.key} type="button" className="bd-cat-add" onClick={() => toggle(r, true)}>
                      <IcPlus /> {r.name}
                    </button>
                  ))}
                </div>
              )}
              <p className="a-hint">يظهر أول {MAX_BANNER} منتجات. المنتج الذي تنفد كميته يختفي من البانر وحده، ويرجع عندما يتوفر.</p>
            </>
          )}
          {msg && (
            <p className={msg.ok ? "a-msg a-msg-ok" : "a-msg a-msg-err"} role={msg.ok ? "status" : "alert"}>
              {msg.text}
            </p>
          )}
        </>
      )}
    </section>
  );
}
