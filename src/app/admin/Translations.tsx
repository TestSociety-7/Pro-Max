"use client";
// Every text the admin wrote, in Hebrew and English. A field saves by itself when it is left.

import { useState } from "react";
import type { TextGroup, TextRow } from "@/lib/i18n/texts";
import { saveTranslation } from "./product-actions";

const LANGS = [
  { id: "he", name: "عبراني", google: "iw", dir: "rtl" },
  { id: "en", name: "إنجليزي", google: "en", dir: "ltr" },
] as const;

export function Translations({ groups }: { groups: TextGroup[] }) {
  // the list to work through stays the same while typing, so a finished text does not jump away
  const [missing] = useState(() => new Set(groups.flatMap((g) => g.rows.filter((r) => !r.ok).map((r) => r.text))));
  const [all, setAll] = useState(!missing.size);
  const shown = groups.map((g) => ({ ...g, rows: g.rows.filter((r) => all || missing.has(r.text)) })).filter((g) => g.rows.length);
  return (
    <>
      <p className="a-hint">
        نصوص الموقع والأزرار مترجمة جاهزة. هنا أسماء المنتجات والأوصاف التي كتبتها أنت. افتح ترجمة جوجل، انسخ النتيجة والصقها، وتُحفظ وحدها.
      </p>
      <div className="chips tr-chips" role="tablist" aria-label="تصفية النصوص">
        <button type="button" role="tab" className="bd-chip" aria-selected={!all} onClick={() => setAll(false)}>
          ينقصها ترجمة <span>{missing.size}</span>
        </button>
        <button type="button" role="tab" className="bd-chip" aria-selected={all} onClick={() => setAll(true)}>
          كل النصوص <span>{groups.reduce((n, g) => n + g.rows.length, 0)}</span>
        </button>
      </div>
      {shown.length ? (
        shown.map((g) => (
          <section key={g.title} className="card tr">
            <h2>{g.title}</h2>
            {g.rows.map((r) => (
              <Row key={r.text} r={r} titled={r.text === g.title} />
            ))}
          </section>
        ))
      ) : (
        <div className="empty">
          <h2>كل النصوص مترجمة</h2>
          <p>عند إضافة منتج جديد يظهر هنا ما يحتاج ترجمة.</p>
        </div>
      )}
    </>
  );
}

function Row({ r, titled }: { r: TextRow; /** the group already carries this text as its title */ titled: boolean }) {
  return (
    <div className="tr-row">
      {!titled && <p dir="auto">{r.text}</p>}
      <div className="grid-2">
        {LANGS.map((l) => (
          <Field key={l.id} text={r.text} lang={l} initial={r[l.id]} />
        ))}
      </div>
    </div>
  );
}

function Field({ text, lang, initial }: { text: string; lang: (typeof LANGS)[number]; initial: string }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    if (v.trim() === saved.trim()) return;
    setNote({ ok: true, text: "نحفظ…" });
    const res = await saveTranslation(text, lang.id, v).catch(() => ({ ok: false, message: "لا يوجد اتصال. لم تُحفظ الترجمة." }));
    if (res.ok) setSaved(v);
    setNote({ ok: res.ok, text: res.ok ? "تم الحفظ" : (res.message ?? "تعذّر الحفظ.") });
  };
  return (
    <div className="a-field">
      <label>
        {lang.name}
        <textarea
          value={v}
          rows={Math.min(8, Math.max(1, Math.ceil(text.length / 34), text.split("\n").length))}
          dir={lang.dir}
          lang={lang.id}
          maxLength={6000}
          onChange={(e) => {
            setV(e.target.value);
            setNote(null);
          }}
          onBlur={save}
        />
      </label>
      <div className="tr-foot">
        <a href={`https://translate.google.com/?sl=ar&tl=${lang.google}&op=translate&text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          ترجمة جوجل
        </a>
        {note && (
          <small className={note.ok ? "" : "is-err"} role={note.ok ? "status" : "alert"}>
            {note.text}
          </small>
        )}
      </div>
    </div>
  );
}
