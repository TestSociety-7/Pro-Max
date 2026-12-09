"use client";

import { useState } from "react";
import { ConfirmDelete } from "./ConfirmDelete";

const LABEL: Record<number, string> = { 2: "يومين", 3: "3 أيام", 5: "5 أيام" };

/** Developer cleanup: pick how many recent days to keep (2, 3 or 5); the rest is deleted after two taps. */
export function KeepDaysCleaner({
  counts,
  action,
}: {
  counts: { days: number; count: number }[];
  action: (fd: FormData) => Promise<void>;
}) {
  const [keep, setKeep] = useState(counts[0]?.days ?? 2);
  const count = counts.find((c) => c.days === keep)?.count ?? 0;
  return (
    <div className="dev-tool dev-tool-keep">
      <div className="dev-tool-text">
        <strong>الاحتفاظ بطلبات آخر {LABEL[keep] ?? `${keep} أيام`}</strong>
        <span>اختر عدد الأيام، وتُحذف الطلبات الأقدم منها (اليوم محسوب).</span>
      </div>
      <span className="dev-tool-count">{count}</span>
      <div className="dev-keep" role="radiogroup" aria-label="عدد الأيام">
        {counts.map((c) => (
          <button
            key={c.days}
            type="button"
            role="radio"
            aria-checked={keep === c.days}
            className={keep === c.days ? "on" : undefined}
            onClick={() => setKeep(c.days)}
          >
            آخر {LABEL[c.days] ?? `${c.days} أيام`}
            <small>{c.count} للحذف</small>
          </button>
        ))}
      </div>
      {count > 0 ? (
        // key resets the two-tap confirm when the choice changes
        <form action={action} key={keep}>
          <input type="hidden" name="keep" value={keep} />
          <ConfirmDelete label={`حذف ${count} طلب`} armedLabel="اضغط مرة أخرى للتأكيد" />
        </form>
      ) : (
        <span className="dev-tool-none">لا يوجد طلبات أقدم للحذف</span>
      )}
    </div>
  );
}
