"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { IcTruck } from "./icons";

/** Two-step bulk change: first tap arms it, second tap (within 4s) moves all open orders to «في الطريق». */
export function ConfirmShipAll({ count }: { count: number }) {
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
      <IcTruck />
      {pending ? "جارٍ التحديث…" : armed ? `اضغط مرة أخرى لتأكيد (${count})` : <>الكل في الطريق <b className="count">{count}</b></>}
    </button>
  );
}
