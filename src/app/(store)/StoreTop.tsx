import { MyOrdersLink } from "./CustomerApp";
import { AppBar } from "./appbar";
import { LangSwitch } from "./lang";
import { ThemeSwitch } from "./theme";
import { getI18n } from "@/lib/i18n/server";
import { getSeason } from "@/lib/db";
import { seasonNow, type Season } from "@/lib/season";
import { SeasonLights, SantaHat } from "./season";

/** The store's name in the middle of the top bar, in the customer's language. */
export async function Wordmark({ season = null }: { season?: Season | null }) {
  const { t } = await getI18n();
  return (
    <a href="/" className="wordmark tb-center" aria-label={t("برو ماكس")}>
      <span className="wordmark-mark" aria-hidden>
        P
        {season?.kind === "christmas" && <SantaHat />}
      </span>
      <span className="wordmark-ar">{t("برو")}{" "}<span className="wm-max">{t("ماكس")}</span></span>
    </a>
  );
}

/** Tracking and policies: the same top bar and bottom bar as the store itself. */
export async function SubPage({ on = "page", children }: { on?: "track" | "page"; children: React.ReactNode }) {
  const [{ t }, season] = await Promise.all([getI18n(), getSeason().then((s) => seasonNow(s)).catch(() => null)]);
  return (
    <>
      <header className="topbar topbar-app">
        <div className="tb-side tb-start">
          <a href="/" className="tb-back" aria-label={t("العودة للمتجر")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </a>
          <ThemeSwitch />
        </div>
        <Wordmark season={season} />
        <div className="tb-side tb-end">
          <LangSwitch>
            <ThemeSwitch row />
          </LangSwitch>
          {on === "page" && <MyOrdersLink />}
        </div>
        {season && <SeasonLights kind={season.kind} />}
      </header>
      <main className="track-page">{children}</main>
      <AppBar away={on} />
    </>
  );
}
