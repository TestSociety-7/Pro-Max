"use client";

import { startTransition, useOptimistic } from "react";
import type { WaMark } from "@/lib/content";
import { IcCheck, IcX } from "./icons";
import { markWaReceived } from "./staff-actions";
import { WA_MARK_EVENT, type WaMarkNotice } from "./WaTeams";

/** «وصلت رسالة واتساب؟» on an order card. Tapping the chosen answer again clears it. */
export function WaMarkBar({ id, name, mark, team }: { id: number; name: string; mark: WaMark; team?: "yes" | "no" }) {
  const [shown, setShown] = useOptimistic(mark);
  // inside a team, an order with another answer slides out of the list
  const leaving = !!team && shown !== team;

  const choose = (answer: "yes" | "no") => {
    const next: WaMark = shown === answer ? "" : answer;
    const prev = shown;
    navigator.vibrate?.(10);
    startTransition(async () => {
      setShown(next);
      const r = await markWaReceived(id, next).catch(() => ({ ok: false }));
      window.dispatchEvent(new CustomEvent<WaMarkNotice>(WA_MARK_EVENT, { detail: { id, name, prev, next, ok: r.ok } }));
    });
  };

  return (
    <div className="wam" data-mark={shown || undefined} data-leaving={leaving || undefined} role="group" aria-label={`رسالة واتساب من ${name}`}>
      <span className="wam-q">وصلت رسالة واتساب؟</span>
      <button type="button" data-logged className="wam-btn yes" aria-pressed={shown === "yes"} onClick={() => choose("yes")}>
        <IcCheck /> وصلت
      </button>
      <button type="button" data-logged className="wam-btn no" aria-pressed={shown === "no"} onClick={() => choose("no")}>
        <IcX /> ما وصلت
      </button>
    </div>
  );
}
