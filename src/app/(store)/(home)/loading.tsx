"use client";
import { t } from "../lang";
/** Shown while the store is loading: the shape of the page, shimmering, instead of a blank screen. */
export default function Loading() {
  return (
    <div className="skel-page" aria-busy="true" aria-label={t("جارٍ التحميل")}>
      <div className="skel-top">
        <span className="skel" />
        <span className="skel" />
        <span className="skel" />
      </div>
      <div className="skel skel-search" />
      <div className="skel skel-hero" />
      <div className="skel-head">
        <span className="skel" />
        <span className="skel" />
      </div>
      <div className="skel-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skel-card">
            <span className="skel" />
            <span className="skel" />
            <span className="skel" />
            <span className="skel" />
          </div>
        ))}
      </div>
    </div>
  );
}
