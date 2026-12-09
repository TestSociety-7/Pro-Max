"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { IcTrash } from "./icons";

/** Two-step delete: first tap arms it, second tap (within 4s) deletes. No browser dialogs. */
export function ConfirmDelete({ label = "حذف الطلب", armedLabel = "اضغط مرة أخرى للتأكيد" }: { label?: string; armedLabel?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  return (
    <button
      // always a plain button: the form is sent only on the second tap
      // (switching it to type="submit" could send the form on the first tap)
      type="button"
      className={`a-btn a-btn-danger${armed ? " armed" : ""}`}
      disabled={pending}
      onClick={(e) => {
        if (armed) {
          e.currentTarget.form?.requestSubmit();
          return;
        }
        setArmed(true);
        setTimeout(() => setArmed(false), 4000);
      }}
    >
      <IcTrash />
      {pending ? "جارٍ الحذف…" : armed ? armedLabel : label}
    </button>
  );
}
