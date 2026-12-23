"use client";

import { useLayoutEffect } from "react";
import { t } from "./lang";

const root = () => document.documentElement;
/** The phone's own bar above the page follows the store's top bar. */
const paintBar = () => document.querySelector('meta[name="theme-color"]')?.setAttribute("content", root().dataset.theme === "light" ? "#fffaf4" : "#060505");

/** A page drawn only in the browser («not found») never ran the script in layout.tsx: apply the saved choice here. */
const start = () => {
  try {
    if (localStorage.getItem("pm_theme") === "light") root().dataset.theme = "light";
  } catch {}
  paintBar();
};

/** Light or dark (person 2026-12-22): in the top bar, or as a row in the language menu on phones. layout.tsx sets the saved choice before the page shows. */
export function ThemeSwitch({ row = false }: { row?: boolean }) {
  useLayoutEffect(start, []);
  return (
    <button
      type="button"
      className={row ? "th-row" : "th"}
      aria-label={t("تبديل بين الفاتح والداكن")}
      onClick={() => {
        const light = root().dataset.theme !== "light";
        if (light) root().dataset.theme = "light";
        else delete root().dataset.theme;
        try {
          localStorage.setItem("pm_theme", light ? "light" : "dark");
        } catch {}
        paintBar();
      }}
    >
      <svg className="th-sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
      <svg className="th-moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 14.5A8.3 8.3 0 0 1 9.5 4a8.3 8.3 0 1 0 10.5 10.5z" />
      </svg>
      {row && (
        <>
          <span className="th-sun">{t("الوضع الفاتح")}</span>
          <span className="th-moon">{t("الوضع الداكن")}</span>
        </>
      )}
    </button>
  );
}
