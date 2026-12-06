"use client";

import { useActionState } from "react";
import type { FormState } from "./actions";

/** One-tap action on a card (e.g. «جاهز للاستلام»), with its own result message. */
export function ActionButton({
  action,
  fields,
  label,
  className = "a-btn a-btn-primary",
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  fields: Record<string, string | number>;
  label: string;
  className?: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="action-btn">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className} disabled={pending} aria-busy={pending}>
        {pending ? <span className="spinner" aria-hidden /> : null}
        {label}
      </button>
      {state.message && !state.ok && (
        <p className="a-msg a-msg-err" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}
