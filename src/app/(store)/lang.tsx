"use client";
// The customer's language on the page: t() for every text, and the switch in the top bar.
import { createContext, use, useEffect, useRef, useState } from "react";
import { LANGS, langInfo, translate, type Dict, type Lang } from "@/lib/i18n/core";

type Now = { lang: Lang; dict: Dict };
const Ctx = createContext<Now>({ lang: "ar", dict: null });
// one browser tab has one language (changing it reloads the page), so taps and timers can read it here
let tab: Now = { lang: "ar", dict: null };
const now = () => (typeof window === "undefined" ? use(Ctx) : tab);

export function LangProvider({ lang, dict, children }: Now & { children: React.ReactNode }) {
  if (typeof window !== "undefined" && tab.lang !== lang) tab = { lang, dict };
  return <Ctx value={{ lang, dict }}>{children}</Ctx>;
}

/** The text in the customer's language. On the server, only while rendering. */
export const t = (s: string, ...args: unknown[]) => translate(now().dict, s, args);
export const useLang = () => now().lang;
export const locale = () => langInfo(now().lang).locale;
/** «قطعة واحدة», «قطعتان», «3 قطع», «11 قطعة». */
export const pieces = (n: number) => (n === 1 ? t("قطعة واحدة") : n === 2 ? t("قطعتان") : n <= 10 ? t("{0} قطع", n) : t("{0} قطعة", n));
/** 1 in Arabic and Hebrew, -1 in English: which way "next" moves. */
export const flow = () => (langInfo(now().lang).dir === "rtl" ? 1 : -1);

/** proxy.ts keeps the choice for a year (Safari drops cookies set by a script after a week). */
function setLang(l: Lang) {
  const u = new URL(location.href);
  u.searchParams.set("lang", l);
  u.hash = "";
  location.replace(u);
}

const Globe = () => (
  <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3 3.8 6 3.8 9s-.8 6-3.8 9c-3-3-3.8-6-3.8-9S9 6 12 3z" />
  </svg>
);

/** Top bar: a globe with the current language; one tap opens the three languages. */
export function LangSwitch({ children }: { /** more choices under the languages */ children?: React.ReactNode }) {
  const { lang } = now();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="lg" ref={box}>
      <button type="button" className="lg-btn" aria-expanded={open} aria-haspopup="true" aria-label="اللغة / שפה / Language" onClick={() => setOpen(!open)}>
        <Globe />
        <b>{langInfo(lang).short}</b>
      </button>
      {open && (
        <div className="lg-menu">
          {LANGS.map((l) => (
            <button key={l.id} type="button" lang={l.id} dir={l.dir} aria-pressed={l.id === lang} onClick={() => (l.id === lang ? setOpen(false) : setLang(l.id))}>
              {l.name}
            </button>
          ))}
          {children}
        </div>
      )}
    </div>
  );
}

/** Footer: the three languages written out. */
export function LangRow() {
  const { lang } = now();
  return (
    <div className="lg-row" role="group" aria-label="اللغة / שפה / Language">
      {LANGS.map((l) => (
        <button key={l.id} type="button" lang={l.id} aria-pressed={l.id === lang} onClick={() => l.id !== lang && setLang(l.id)}>
          {l.name}
        </button>
      ))}
    </div>
  );
}
