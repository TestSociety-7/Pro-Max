"use client";
import { t } from "./lang";

/** Shown if a page could not open (a cut in the connection, for example). */
export default function StoreError() {
  return (
    <main className="track-page">
      <section className="track-card oops">
        <h1>{t("تعذر فتح الصفحة")}</h1>
        <p>{t("تأكد من الإنترنت وحاول مرة أخرى. سلتك محفوظة.")}</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          {t("حاول مرة أخرى")}
        </button>
      </section>
    </main>
  );
}
