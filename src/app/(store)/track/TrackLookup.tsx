"use client";

import type { CartEntry } from "@/lib/cart";
import { locale, t } from "../lang";
import { startTransition, useActionState, useEffect, useState } from "react";
import { lookupOrder, type LookupState } from "./actions";
import { customerName, forgetOrder, rememberCustomer, rememberOrder, savedOrders } from "../customer";
import { AgainButton } from "./AgainButton";
import { canOrderAgain } from "@/lib/content";
import { MiniProgress, OrderStage, type StagePic } from "../OrderStage";

export function LookupForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupOrder, {});
  // found orders join «طلباتي» on this phone; one order opens directly
  useEffect(() => {
    const f = state.found;
    if (!f?.length) return;
    [...f].reverse().forEach((o) => rememberOrder(o));
    // the customer is recognised on this phone from now on (greeting with their name)
    if (state.name && !customerName()) rememberCustomer({ name: state.name });
    if (f.length === 1) window.location.href = `/track/${f[0].t}`;
    else {
      window.scrollTo({ top: 0 });
      window.location.reload();
    }
  }, [state.found, state.name]);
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
        <span>{t("رقم الهاتف")}</span>
        <input name="phone" type="tel" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="05X XXX XXXX" maxLength={30} required />
      </label>
      {state.message && (
        <p className="form-error" role="alert">
          {t(state.message)}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending} aria-busy={pending}>
        {pending || state.found?.length ? t("جارٍ البحث…") : t("عرض طلباتي")}
      </button>
    </form>
  );
}

type Mine = { t: string; ref: string; status: string; statusLabel: string; step: number; pics: StagePic[]; again?: { items: CartEntry[]; partial: boolean }; product: string; quantity: number; total: string; createdAt: string; text: string };

/** «طلباتي»: orders placed from this phone, with their live status (kept only on the phone). */
export function SavedOrders() {
  const [list, setList] = useState<Mine[] | null>(null);
  const [want, setWant] = useState(false);
  useEffect(() => {
    const saved = savedOrders();
    if (!saved.length) return setList([]);
    setWant(true);
    fetch("/api/my-orders", { method: "POST", body: JSON.stringify({ tokens: saved.map((o) => o.t) }) })
      .then((r) => r.json())
      .then((d) => {
        const l: Mine[] = Array.isArray(d.orders) ? d.orders : [];
        // orders that no longer exist leave «طلباتي»
        const keep = new Set(l.map((o) => o.t));
        saved.filter((o) => !keep.has(o.t)).forEach((o) => forgetOrder(o.t));
        setList(l);
      })
      .catch(() => setList([]));
  }, []);
  if (list === null && !want) return null;
  if (list === null)
    return (
      <section className="my-orders" aria-busy="true">
        <div className="mo-head">
          <h1>{t("طلباتي")}</h1>
        </div>
        <div className="mo-skeleton" />
      </section>
    );
  if (!list.length) return null;
  const active = list.filter((o) => !["delivered", "cancelled", "failed"].includes(o.status)).length;
  return (
    <section className="my-orders">
      <div className="mo-head">
        <p className="mo-eyebrow">{t("حسابك بدون كلمة مرور")}</p>
        <h1>{t("طلباتي")}</h1>
        <p className="mo-sub">{active ? active === 1 ? t("طلب واحد في الطريق إليك") : t("{0} طلبات قيد التنفيذ", active) : t("كل طلباتك في مكان واحد")}</p>
      </div>
      <ul>
        {list.map((o, i) => {
          const live = !["delivered", "cancelled", "failed"].includes(o.status);
          return (
            <li key={o.t} style={{ ["--i" as string]: i }} className={`mo-card st-${o.status}${live ? " is-live" : ""}`}>
              <a href={`/track/${o.t}`}>
                <OrderStage pics={o.pics} live={live} />
                <span className="mo-body">
                  <span className="mo-top">
                    <strong dir="ltr">{o.ref}</strong>
                    <span className={`mo-status st-${o.status}`}>
                      <i aria-hidden />
                      {t(o.statusLabel)}
                    </span>
                  </span>
                  <span className="mo-product" dir="auto">
                    {t(o.product)}
                    {o.quantity > 1 && <em> × {o.quantity}</em>}
                  </span>
                  {o.status !== "cancelled" && <MiniProgress step={o.step} status={o.status} />}
                  {o.text && <span className="mo-text">{t(o.text)}</span>}
                  <span className="mo-meta">
                    <span>{new Date(o.createdAt).toLocaleDateString(locale(), { day: "numeric", month: "long" })}</span>
                    <b>{o.total}</b>
                  </span>
                </span>
                <span className="mo-go" aria-hidden>
                  ‹
                </span>
              </a>
              {o.again && canOrderAgain(o.status, o.createdAt) && <AgainButton {...o.again} />}
              <button
                type="button"
                className="mo-remove"
                aria-label={t("إزالة الطلب {0} من طلباتي", o.ref)}
                title={t("إزالة من طلباتي")}
                onClick={() => {
                  forgetOrder(o.t);
                  setList((x) => (x ?? []).filter((y) => y.t !== o.t));
                }}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
