"use client";
/* eslint-disable @next/next/no-img-element */
// «وضع الأعياد»: one tap dresses the store, saved at once.

import { useState } from "react";
import { SHOP_TZ } from "@/lib/shoptime";
import { seasonNow, seasonPic, type SeasonMode, type SeasonSetting } from "@/lib/season";
import { saveSeason } from "./season-actions";

const LOOKS: { mode: SeasonMode; name: string; line: string; pic: string }[] = [
  { mode: "auto", name: "تلقائي", line: "كريسماس حتى 25/12، وبعده رأس السنة حتى 3/1", pic: "" },
  { mode: "christmas", name: "كريسماس", line: "ثلج وأضواء ملونة وبطاقة «عيد ميلاد مجيد»، حتى 26/12", pic: seasonPic("christmas", 0) },
  { mode: "newyear", name: "رأس السنة", line: "لمعات ذهبية وأضواء وبطاقة العام الجديد، حتى 3/1", pic: seasonPic("newyear", 2027) },
  { mode: "off", name: "بدون زينة", line: "المتجر كما هو في الأيام العادية", pic: "/icon-512.png" },
];

export function SeasonBoard({ initial }: { initial: SeasonSetting }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async (change: { mode?: SeasonMode; motion?: boolean }) => {
    const before = v;
    setV({ ...v, ...change });
    setBusy(true);
    setMsg(null);
    const r = await saveSeason(change).catch(() => ({ ok: false, saved: undefined }));
    setBusy(false);
    setV(r.saved ?? before);
    setMsg(r.ok ? { ok: true, text: r.saved?.mode === "off" ? "تم الحفظ، والمتجر بدون زينة." : "تم الحفظ، والزبائن يرونه الآن." } : { ok: false, text: "تعذّر الحفظ. تأكد من الإنترنت وحاول مرة أخرى." });
  };
  const live = seasonNow(v);
  const last = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: SHOP_TZ }).format(v.until - 1);
  return (
    <div className="sx">
      <h1>وضع الأعياد</h1>
      <p className="sx-now" role="status">
        {live ? (
          <>
            المتجر الآن بزينة <b>{live.kind === "christmas" ? "الكريسماس" : "رأس السنة"}</b>، وتنطفئ وحدها بعد يوم <bdi>{last}</bdi>.
          </>
        ) : (
          "المتجر الآن بدون زينة."
        )}
      </p>
      <div className="sx-looks" role="radiogroup" aria-label="شكل المتجر">
        {LOOKS.map((l) => (
          <button key={l.mode} type="button" role="radio" aria-checked={v.mode === l.mode} disabled={busy} data-logged onClick={() => v.mode !== l.mode && save({ mode: l.mode })}>
            <span className="sx-pic">
              {l.mode === "auto" ? (
                <>
                  <img src={seasonPic("christmas", 0)} alt="" />
                  <img src={seasonPic("newyear", 2027)} alt="" />
                </>
              ) : (
                <img src={l.pic} alt="" className={l.mode === "off" ? "is-logo" : undefined} />
              )}
            </span>
            <b>{l.name}</b>
            <small>{l.line}</small>
          </button>
        ))}
      </div>
      <section className="card">
        <label className="switch">
          <input type="checkbox" checked={v.motion} disabled={busy} data-logged onChange={(e) => save({ motion: e.target.checked })} />
          <span aria-hidden />
          ثلج ولمعات تتحرك فوق البانر
        </label>
      </section>
      {msg && (
        <p className={msg.ok ? "sx-msg" : "sx-msg is-bad"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
      <div className="sx-see">
        <a className="a-btn" href="/?season=christmas" target="_blank" rel="noopener">
          شاهد شكل الكريسماس
        </a>
        <a className="a-btn" href="/?season=newyear" target="_blank" rel="noopener">
          شاهد شكل رأس السنة
        </a>
      </div>
      <p className="sx-hint">زر المشاهدة لك فقط ولا يغيّر شيئاً عند الزبائن.</p>
    </div>
  );
}
