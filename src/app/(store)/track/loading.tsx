"use client";
import { t } from "../lang";
/** Shown while an order is loading. */
export default function Loading() {
  return (
    <div className="skel-page skel-track" aria-busy="true" aria-label={t("جارٍ التحميل")}>
      <div className="skel-top">
        <span className="skel" />
        <span className="skel" />
        <span className="skel" />
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="skel-card">
          <span className="skel" />
          <span className="skel" />
          <span className="skel" />
        </div>
      ))}
    </div>
  );
}
