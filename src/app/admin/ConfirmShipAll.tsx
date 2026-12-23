"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { IcCheck, IcTruck } from "./icons";

/** Two-step bulk change: first tap arms it, second tap (within 4s) moves all open orders to «في الطريق», or settles them («ترحيل الكل»;
 *  its question is as short as its name, so the button stays under the finger). */
export function ConfirmShipAll({ count, settle = false }: { count: number; settle?: boolean }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  return (
    <button
      type="button"
      className={`a-btn ship-all${armed ? " armed" : ""}`}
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
      {settle ? <IcCheck /> : <IcTruck />}
      {pending ? "جارٍ التحديث…" : armed ? (settle ? "تأكيد الترحيل؟" : `اضغط مرة أخرى لتأكيد (${count})`) : <>{settle ? "ترحيل الكل" : "الكل في الطريق"} <b className="count">{count}</b></>}
    </button>
  );
}
