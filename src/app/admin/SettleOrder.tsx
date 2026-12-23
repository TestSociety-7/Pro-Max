"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { OrderStatus } from "@/lib/content";
import { IcCheck } from "./icons";
import { settleOrder } from "./staff-actions";

const SETTLED_EVENT = "pm:settled";

/**
 * «ترحيل»: the order reached the customer and the cash was received, so it is complete.
 * Two taps (second within 4s), because the customer is told at once.
 */
export function SettleOrder({ id, name, status }: { id: number; name: string; status: OrderStatus }) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (status === "cancelled") return null;
  if (status === "delivered")
    return (
      <p className="settle is-done">
        <IcCheck /> <b>تم الترحيل</b>
      </p>
    );

  const tap = () => {
    clearTimeout(timer.current);
    setError("");
    navigator.vibrate?.(10);
    if (!armed) {
      setArmed(true);
      timer.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    setArmed(false);
    start(async () => {
      const r = await settleOrder(id).catch(() => ({ ok: false, message: "لم يتم الترحيل. تحقّق من الإنترنت وحاول مرة أخرى." }));
      if (r.ok) window.dispatchEvent(new CustomEvent<string>(SETTLED_EVENT, { detail: name }));
      else setError(r.message);
    });
  };

  return (
    <div className="settle-box">
      <button type="button" data-logged className="settle" data-armed={armed || undefined} disabled={pending} onClick={tap} aria-label={armed ? `تأكيد ترحيل طلب ${name}` : `ترحيل طلب ${name}`}>
        <IcCheck />
        {pending ? (
          <b>جارٍ الترحيل…</b>
        ) : armed ? (
          <b>اضغط مرة أخرى للتأكيد</b>
        ) : (
          <>
            <b>ترحيل</b> <small>تم التوصيل واستلام النقود</small>
          </>
        )}
      </button>
      {error && (
        <p className="settle-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Says where the order went, since its card leaves the list at once. */
export function SettledToast() {
  const [name, setName] = useState("");
  useEffect(() => {
    const on = (e: Event) => setName((e as CustomEvent<string>).detail);
    window.addEventListener(SETTLED_EVENT, on);
    return () => window.removeEventListener(SETTLED_EVENT, on);
  }, []);
  useEffect(() => {
    if (!name) return;
    const t = setTimeout(() => setName(""), 4000);
    return () => clearTimeout(t);
  }, [name]);
  if (!name) return null;
  // on <body>: the page wrapper is animated, which would pin a fixed message to the page end
  return createPortal(
    <div role="status" className="ob-toast ok wat-toast">
      <IcCheck />
      <span className="wat-toast-text">
        طلب <bdi>{name}</bdi> انتقل إلى «تم ترحيلهم»
      </span>
    </div>,
    document.body,
  );
}
