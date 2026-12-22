"use client";
/* eslint-disable @next/next/no-img-element */
// Installing the store as an app, explained with a moving phone (person 2026-12-22): the right
// steps for this phone and browser come up by themselves, one tap where Android allows it.
import { copyText } from "@/lib/copy";
import { t } from "./lang";
import { useCallback, useEffect, useState } from "react";
import { isIos, isStandalone } from "./customer";

type InstallEvt = Event & { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: string }> };
type W = Window & { __pmInstall?: InstallEvt | null };
const OPEN = "promax:install";
/** Fired by the small script in layout.tsx when Android offers one-tap install. */
const READY = "promax:install-ready";

/** One tap where the browser can, otherwise the illustrated steps. */
export async function installApp() {
  const w = window as W;
  const evt = w.__pmInstall;
  if (evt) {
    w.__pmInstall = null;
    await evt.prompt().catch(() => {});
    window.dispatchEvent(new Event(READY));
    return;
  }
  window.dispatchEvent(new Event(OPEN));
}

type Scene = "bar" | "menu" | "sheet" | "add" | "home";
type Step = { scene: Scene; text: string; /** what glows in the picture */ hot: string; where?: "top" | "bottom"; icon?: "dots" | "share" | "kebab" | "lines" };
type Kind = "ios26" | "ios" | "ios-chrome" | "ios-inapp" | "android" | "samsung" | "android-inapp";

const ADD = "إضافة إلى الشاشة الرئيسية";
const STEPS: Record<Kind, Step[]> = {
  ios26: [
    { scene: "bar", icon: "dots", where: "bottom", hot: "", text: "اضغط ⋯ أسفل الشاشة" },
    { scene: "menu", hot: "مشاركة", text: "اختر «مشاركة»" },
    { scene: "sheet", hot: ADD, text: `انزل واختر «${ADD}»` },
    { scene: "add", hot: "إضافة", text: "اضغط «إضافة»، وصار التطبيق على شاشتك" },
  ],
  ios: [
    { scene: "bar", icon: "share", where: "bottom", hot: "", text: "اضغط زر المشاركة أسفل الشاشة" },
    { scene: "sheet", hot: ADD, text: `انزل واختر «${ADD}»` },
    { scene: "add", hot: "إضافة", text: "اضغط «إضافة»، وصار التطبيق على شاشتك" },
  ],
  "ios-chrome": [
    { scene: "bar", icon: "share", where: "top", hot: "", text: "اضغط زر المشاركة بجانب العنوان بالأعلى" },
    { scene: "sheet", hot: ADD, text: `انزل واختر «${ADD}»` },
    { scene: "add", hot: "إضافة", text: "اضغط «إضافة»، وصار التطبيق على شاشتك" },
  ],
  "ios-inapp": [
    { scene: "bar", icon: "dots", where: "top", hot: "", text: "اضغط ⋯ أعلى الشاشة" },
    { scene: "menu", hot: "فتح في متصفح خارجي", text: "اختر الفتح في المتصفح أو Safari" },
    { scene: "sheet", hot: ADD, text: `من Safari: مشاركة، ثم «${ADD}»` },
  ],
  android: [
    { scene: "bar", icon: "kebab", where: "top", hot: "", text: "اضغط ⋮ أعلى الشاشة" },
    { scene: "menu", hot: ADD, text: `اختر «${ADD}» أو «تثبيت التطبيق»` },
    { scene: "add", hot: "تثبيت", text: "اضغط «تثبيت»، وصار التطبيق على شاشتك" },
  ],
  samsung: [
    { scene: "bar", icon: "lines", where: "bottom", hot: "", text: "اضغط زر القائمة أسفل الشاشة" },
    { scene: "menu", hot: "إضافة الصفحة إلى", text: "اختر «إضافة الصفحة إلى» ثم «الشاشة الرئيسية»" },
    { scene: "add", hot: "إضافة", text: "اضغط «إضافة»، وصار التطبيق على شاشتك" },
  ],
  "android-inapp": [
    { scene: "bar", icon: "kebab", where: "top", hot: "", text: "اضغط ⋮ أعلى الشاشة" },
    { scene: "menu", hot: "فتح في Chrome", text: "اختر «فتح في Chrome» أو «فتح في المتصفح»" },
    { scene: "add", hot: "تثبيت", text: "من هناك اضغط «تثبيت التطبيق»" },
  ],
};
const END: Step = { scene: "home", hot: "", text: "افتحه من أيقونة برو ماكس، وكل طلباتك وإشعاراتك فيه" };

function detect(): Kind {
  const ua = navigator.userAgent;
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|Line\//i.test(ua);
  if (isIos()) {
    if (inApp) return "ios-inapp";
    if (/CriOS|EdgiOS|FxiOS/.test(ua)) return "ios-chrome";
    return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 26 ? "ios26" : "ios";
  }
  if (inApp) return "android-inapp";
  return /SamsungBrowser/.test(ua) ? "samsung" : "android";
}
const kindOf = (os: "ios" | "android", mine: Kind): Kind => (mine.startsWith(os) || (os === "android" && mine === "samsung") ? mine : os === "ios" ? "ios26" : "android");

const Glyph = ({ name }: { name: NonNullable<Step["icon"]> }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {name === "share" ? (
      <path d="M12 15V3.5M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
    ) : name === "lines" ? (
      <path d="M4 7h16M4 12h16M4 17h16" />
    ) : name === "kebab" ? (
      <path className="fill" d="M12 4a1.7 1.7 0 1 1 0 3.4A1.7 1.7 0 0 1 12 4m0 6.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4m0 6.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4" />
    ) : (
      <path className="fill" d="M5.5 10.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4m6.5 0a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4m6.5 0a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4" />
    )}
  </svg>
);

/** A small phone that acts the step out. */
function Phone({ s, bar }: { s: Step; bar: Step }) {
  const where = bar.where ?? "bottom";
  const browser = (
    <span className={`ph-bar${s.scene === "bar" ? " is-hot" : ""}`}>
      <i className="ph-url">pro-max.store</i>
      <i className="ph-key">
        <Glyph name={bar.icon ?? "share"} />
      </i>
    </span>
  );
  return (
    <div className={`ph is-${s.scene}`} aria-hidden>
      <div className="ph-screen">
        {s.scene === "home" ? (
          <div className="ph-home">
            {Array.from({ length: 6 }, (_, i) => (
              <i key={i} />
            ))}
            <span className="ph-app">
              <img src="/icon-192.png" alt="" width={44} height={44} />
              <small>{t("برو ماكس")}</small>
            </span>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        ) : (
          <>
            {where === "top" && browser}
            <div className="ph-page">
              <b>P</b>
              <i className="wide" />
              <i />
              <i />
              <i />
              <i />
            </div>
            {where === "bottom" && browser}
            {s.scene === "menu" && (
              <ul className={`ph-menu at-${where}`}>
                <li />
                <li className="hot">{t(s.hot)}</li>
                <li />
              </ul>
            )}
            {s.scene === "sheet" && (
              <ul className="ph-sheet">
                <li />
                <li />
                <li className="hot">
                  {t(s.hot)}
                  <em>+</em>
                </li>
                <li />
              </ul>
            )}
            {s.scene === "add" && (
              <div className="ph-add">
                <span className="hot">{t(s.hot)}</span>
                <img src="/icon-192.png" alt="" width={40} height={40} />
                <b>{t("برو ماكس")}</b>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Home page: why the app, and one button that does the right thing on this phone. */
export function InstallSection() {
  const [show, setShow] = useState(true);
  const [oneTap, setOneTap] = useState(false);
  useEffect(() => {
    const read = () => {
      setShow(!isStandalone());
      setOneTap(!!(window as W).__pmInstall);
    };
    read();
    const done = () => setShow(false);
    window.addEventListener(READY, read);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener(READY, read);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  if (!show) return null;
  return (
    <section className="ins" aria-labelledby="ins-sec-title" data-reveal>
      <div className="ins-copy">
        <h2 id="ins-sec-title">{t("خلّي برو ماكس تطبيق على هاتفك")}</h2>
        <p>{t("بدون متجر تطبيقات وبدون تحميل. أيقونة على شاشتك تفتح المتجر بلمسة، وتوصلك إشعارات طلبك.")}</p>
        <button type="button" className="btn btn-primary btn-large" onClick={installApp}>
          {oneTap ? t("ثبّت التطبيق الآن") : t("شاهد الطريقة")}
        </button>
        <small>{t("يعمل على آيفون وأندرويد")}</small>
      </div>
      <Phone s={END} bar={STEPS.ios[0]} />
    </section>
  );
}

/** The sheet with the steps; mounted once in the store's layout and opened from anywhere. */
export function InstallGuide() {
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<Kind>("ios26");
  const [os, setOs] = useState<"ios" | "android">("ios");
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const on = () => {
      const k = detect();
      setMine(k);
      setOs(k.startsWith("ios") ? "ios" : "android");
      setI(0);
      setAuto(!matchMedia("(prefers-reduced-motion: reduce)").matches);
      setOpen(true);
    };
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, []);
  const kind = kindOf(os, mine);
  const steps = [...STEPS[kind], END];
  const n = steps.length;
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open || !auto) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), i === n - 1 ? 3400 : 2600);
    return () => clearTimeout(t);
  }, [open, auto, i, n]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, close]);
  if (!open) return null;
  const pick = (o: "ios" | "android") => {
    setOs(o);
    setI(0);
    setAuto(true);
  };
  return (
    <div className="track-sheet-bg ig-bg" onClick={close}>
      <div className="track-sheet ig" role="dialog" aria-modal="true" aria-labelledby="ig-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ig-close" onClick={close} aria-label={t("إغلاق")}>
          ×
        </button>
        <h3 id="ig-title">{t("ثبّت التطبيق بأقل من دقيقة")}</h3>
        <div className="ig-os" role="tablist" aria-label={t("نوع الهاتف")}>
          <button type="button" role="tab" aria-selected={os === "ios"} onClick={() => pick("ios")}>
            {t("آيفون")}
          </button>
          <button type="button" role="tab" aria-selected={os === "android"} onClick={() => pick("android")}>
            {t("أندرويد")}
          </button>
        </div>
        {kind === "android-inapp" && (
          <a className="btn btn-primary btn-block" href={`intent://${location.host}/#Intent;scheme=https;package=com.android.chrome;end`}>
            {t("افتح المتجر في Chrome")}
          </a>
        )}
        {kind === "ios-inapp" && (
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={async () => setCopied(await copyText(location.origin))}
          >
            {copied ? t("تم النسخ، الصقه في Safari") : t("انسخ الرابط وافتحه في Safari")}
          </button>
        )}
        <div className="ig-body">
          <Phone key={`${kind}-${i}`} s={steps[i]} bar={steps[0]} />
          <ol className="ig-steps">
            {steps.map((s, k) => (
              <li key={k}>
                <button
                  type="button"
                  aria-current={k === i ? "step" : undefined}
                  onClick={() => {
                    setAuto(false);
                    setI(k);
                  }}
                >
                  <b>{k + 1}</b>
                  <span>{t(s.text)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <button type="button" className="btn btn-ghost btn-block" onClick={close}>
          {t("فهمت")}
        </button>
      </div>
    </div>
  );
}
