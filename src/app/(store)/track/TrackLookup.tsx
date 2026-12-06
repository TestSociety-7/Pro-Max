"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { lookupOrder, type LookupState } from "./actions";
import { savedOrders } from "../customer";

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

type Mine = { t: string; ref: string; status: string; statusLabel: string; product: string; quantity: number; total: string; createdAt: string; text: string };

/** «طلباتي»: orders placed from this phone, with their live status (kept only on the phone). */
export function SavedOrders() {
  const [list, setList] = useState<Mine[] | null>(null);
  useEffect(() => {
    const saved = savedOrders();
    if (!saved.length) return setList([]);
    fetch("/api/my-orders", { method: "POST", body: JSON.stringify({ tokens: saved.map((o) => o.t) }) })
      .then((r) => r.json())
      .then((d) => setList(Array.isArray(d.orders) ? d.orders : []))
      .catch(() => setList([]));
  }, []);
  if (!list || !list.length) return null;
  return (
    <section className="track-card my-orders">
      <h1>طلباتي</h1>
      <ul>
        {list.map((o, i) => (
          <li key={o.t} style={{ ["--i" as string]: i }}>
            <a href={`/track/${o.t}`}>
              <span className="mo-top">
                <strong dir="ltr">{o.ref}</strong>
                <span className={`mo-status st-${o.status}`}>{o.statusLabel}</span>
              </span>
              <span className="mo-product" dir="auto">
                {o.quantity} × {o.product}
              </span>
              <span className="mo-meta">
                {new Date(o.createdAt).toLocaleDateString("ar-u-nu-latn")} · {o.total}
              </span>
              {o.text && <span className="mo-text">{o.text}</span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
