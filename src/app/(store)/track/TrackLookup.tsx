"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { lookupOrder, type LookupState } from "./actions";

export function LookupForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupOrder, {});
  return (
    <form
      action={action}
      // keep what the customer typed if the order is not found (React would clear the form)
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="track-form"
      noValidate
    >
      <label>
        <span>رقم الطلب</span>
        <input name="ref" dir="ltr" autoCapitalize="characters" autoComplete="off" placeholder="PM-XXXXXX" maxLength={20} required />
      </label>
      <label>
        <span>رقم الهاتف</span>
        <input name="phone" type="tel" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="05X XXX XXXX" maxLength={30} required />
      </label>
      {state.message && (
        <p className="form-error" role="alert">
          {state.message}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending} aria-busy={pending}>
        {pending ? "جارٍ البحث…" : "عرض حالة الطلب"}
      </button>
    </form>
  );
}

/** Orders placed from this phone (kept only on the phone itself). */
export function SavedOrders() {
  const [list, setList] = useState<{ ref: string; t: string; at: number }[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("pm_orders") || "[]");
      if (Array.isArray(v)) setList(v.filter((x) => typeof x?.t === "string" && typeof x?.ref === "string"));
    } catch {}
  }, []);
  if (!list.length) return null;
  return (
    <div className="track-saved">
      <p className="track-muted">طلباتك من هذا الجهاز:</p>
      <ul>
        {list.map((o) => (
          <li key={o.t}>
            <a href={`/track/${o.t}`}>
              <strong dir="ltr">{o.ref}</strong>
              <span>{new Date(o.at).toLocaleDateString("ar-u-nu-latn")}</span>
              <span aria-hidden>←</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
