"use client";

import { useState } from "react";
import type { CartEntry } from "@/lib/cart";
import { orderAgain } from "../cart";
import { t } from "../lang";

/** «اطلب مرة ثانية» (person 2026-12-23): the same products, ready on the order form with one tap. */
export function AgainButton({ items, partial }: { items: CartEntry[]; partial: boolean }) {
  const [busy, setBusy] = useState(false);
  if (!items.length) return null;
  return (
    <div className="again">
      <button
        type="button"
        className="btn btn-primary btn-block"
        aria-busy={busy}
        onClick={() => {
          setBusy(true);
          orderAgain(items);
          // the page can come back from the phone's memory with the Back button
          setTimeout(() => setBusy(false), 3000);
        }}
      >
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 11a8 8 0 0 0-14.3-4.3L3.5 9" />
          <path d="M3.5 4v5h5" />
          <path d="M4 13a8 8 0 0 0 14.3 4.3l2.2-2.3" />
          <path d="M20.5 20v-5h-5" />
        </svg>
        {t("اطلب مرة ثانية")}
      </button>
      {partial && <small>{t("بعض منتجات هذا الطلب لم تعد متوفرة، والباقي جاهز.")}</small>}
    </div>
  );
}
