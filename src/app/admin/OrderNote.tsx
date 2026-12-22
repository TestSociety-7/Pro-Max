"use client";

import { useState, useTransition } from "react";
import { saveOrderNote } from "./staff-actions";
import { IcNote } from "./icons";

/** «ملاحظة داخلية»: the team's note on an order, on every account that opens it. */
export function OrderNote({ id, note }: { id: number; note: string }) {
  const [saved, setSaved] = useState(note);
  const [text, setText] = useState(note);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  const changed = text.trim() !== saved.trim();
  return (
    <form
      className="onote"
      data-logged
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveOrderNote(id, text).catch(() => ({ ok: false, message: "لا يوجد اتصال. لم تُحفظ الملاحظة." }));
          if (r.ok) setSaved(text);
          setMsg(r);
        });
      }}
    >
      <label htmlFor={`note-${id}`}>
        <IcNote /> ملاحظة داخلية <small>للفريق فقط</small>
      </label>
      <textarea id={`note-${id}`} value={text} onChange={(e) => (setText(e.target.value), setMsg(null))} rows={2} maxLength={1000} dir="auto" placeholder="مثال: يريد التوصيل بعد الساعة 5" />
      {changed && (
        <button type="submit" className="a-btn" disabled={busy}>
          {busy ? "جارٍ الحفظ…" : "حفظ الملاحظة"}
        </button>
      )}
      {msg && !changed && <p role="status" className={msg.ok ? "is-ok" : "is-err"}>{msg.message}</p>}
      {msg && changed && !msg.ok && <p role="alert" className="is-err">{msg.message}</p>}
    </form>
  );
}
