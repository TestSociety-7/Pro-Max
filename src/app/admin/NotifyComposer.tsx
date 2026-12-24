"use client";

import { SHOP_TZ } from "@/lib/shoptime";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { broadcastToCustomers, deleteNotifyHistory, extendSiteMessageAction, liveNow, stopSiteMessage, type BroadcastResult } from "./actions";
import { IcBell } from "./icons";
import type { NotifAnswerStats, PushStat, SiteMessageStat } from "@/lib/ops";
import { DELAY_SECS, MAX_VIEWS, SHOW_SECS, SITE_MINUTES, TTL_HOURS, delayLabel, hoursLabel, minutesLabel, secsLabel, viewsLabel } from "@/lib/notify-options";

type Link = { url: string; name: string; img: string; price: number; old: number; free: boolean };
type Theme = "plain" | "xmas" | "newyear";
type Cat = "holiday" | "products" | "general";
type Idea = { title: string; body: string; url: string; secs: number; views: number; cat: Cat; theme: Theme; tag?: string };

const CATS: { k: Cat | "all"; label: string }[] = [
  { k: "holiday", label: "🎄 الأعياد" },
  { k: "products", label: "المنتجات" },
  { k: "general", label: "عامة" },
  { k: "all", label: "الكل" },
];
const THEMES: Theme[] = ["plain", "xmas", "newyear"];
const themeLabel = (t: Theme) => (t === "xmas" ? "🎄 كريسماس" : t === "newyear" ? "🎆 رأس السنة" : "عادي");

/** Christmas / New Year season in shop time: 15 Dec to 3 Jan. */
function holidaySeason(): boolean {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: SHOP_TZ }));
  return (d.getMonth() === 11 && d.getDate() >= 15) || (d.getMonth() === 0 && d.getDate() <= 3);
}

/**
 * Ready-made notifications (person 2026-12-18: "options I just pick from, refreshed by a button";
 * 2026-12-24: more of them, nicer, Christmas and New Year). Holiday ones promise no special price.
 */
function makeIdeas(links: Link[]): Idea[] {
  const out: Idea[] = [];
  const cod = "والدفع عند الاستلام";
  const year = (() => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: SHOP_TZ }));
    return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  })();
  const prods = links.filter((l) => l.url !== "/" && l.price);
  for (const l of prods) {
    const p = `${l.price} ₪`;
    const del = l.free ? " شامل التوصيل" : "";
    const pr = (i: Omit<Idea, "cat" | "theme" | "url">) => out.push({ ...i, url: l.url, cat: "products", theme: "plain" });
    if (l.old > l.price) {
      pr({ title: `خصم على ${l.name}`, body: `بدل ${l.old} ₪ صار ${p}${del}. العرض لفترة محدودة، ${cod}.`, secs: 8, views: 2, tag: "خصم" });
      pr({ title: `وفّر ${l.old - l.price} ₪ اليوم`, body: `${l.name} الآن بـ ${p} بدل ${l.old} ₪. اطلب قبل انتهاء العرض.`, secs: 8, views: 2, tag: "خصم" });
    }
    pr({ title: `${l.name} بـ ${p}`, body: `اطلبه الآن بسعر ${p}${del}، ${cod}.`, secs: 8, views: 1 });
    pr({ title: `الكمية محدودة: ${l.name}`, body: `آخر القطع بسعر ${p}${del}. اطلب قبل نفاد الكمية.`, secs: 12, views: 2, tag: "عاجل" });
    pr({ title: `جرّبت ${l.name}؟`, body: `الأكثر طلباً عند زبائننا. ${p}${del}، ${cod}.`, secs: 12, views: 1 });
    pr({ title: `وصّلناه لعشرات البيوت ✨`, body: `${l.name} صار حديث الزبائن. شوفه بنفسك واطلبه بـ ${p}${del}.`, secs: 12, views: 1 });

    // Christmas and New Year with this product: a gift idea, no holiday price
    const xm = (i: Omit<Idea, "cat" | "theme" | "url" | "tag">) => out.push({ ...i, url: l.url, cat: "holiday", theme: "xmas", tag: "كريسماس" });
    const ny = (i: Omit<Idea, "cat" | "theme" | "url" | "tag">) => out.push({ ...i, url: l.url, cat: "holiday", theme: "newyear", tag: "رأس السنة" });
    xm({ title: `🎁 هدية الكريسماس: ${l.name}`, body: `هدية بتفرّح كل البيت وبتضل معهم طول السنة. اطلبها اليوم، ${cod}.`, secs: 12, views: 2 });
    xm({ title: `🎄 تحت شجرة الميلاد`, body: `${l.name} أحلى مفاجأة لأمك أو لبيتك هالعيد. ${cod}.`, secs: 12, views: 1 });
    ny({ title: `🎆 ابدأ ${year} مع ${l.name}`, body: `سنة جديدة وبيت أسهل. اطلبه اليوم وبيوصلك لباب البيت، ${cod}.`, secs: 12, views: 2 });
    ny({ title: `✨ أول هدية بـ${year}`, body: `فاجئ حدا بتحبه بـ ${l.name}. هدية عملية بتنحب كل يوم، ${cod}.`, secs: 12, views: 1 });
  }
  const hol = (theme: Theme, tag: string, i: Omit<Idea, "cat" | "theme" | "tag" | "url">) => out.push({ ...i, url: "/", cat: "holiday", theme, tag });
  hol("xmas", "كريسماس", { title: "🎄 ميلاد مجيد من برو ماكس", body: "كل عام وأنتم بخير. نتمنى لكم عيداً مليئاً بالفرح ودفء العائلة ❤️", secs: 12, views: 1 });
  hol("xmas", "كريسماس", { title: "🎅 بابا نويل وصل لبرو ماكس", body: `جهّزنا لكم هدايا عملية لكل بيت. اختار هديتك اليوم، ${cod}.`, secs: 12, views: 2 });
  hol("xmas", "كريسماس", { title: "❄️ ليلة الميلاد أحلى بالبيت", body: "حضّر سفرة العيد بسهولة مع أجهزة برو ماكس. ادخل وشوف كل الأجهزة.", secs: 12, views: 1 });
  hol("xmas", "كريسماس", { title: "🎁 لسا ما اخترت هدية العيد؟", body: `عنا هدايا بتفرّح كل البيت وبتوصل لباب البيت، ${cod}.`, secs: 8, views: 2 });
  hol("xmas", "كريسماس", { title: "✨ Merry Christmas", body: "عيد ميلاد مجيد لكل عائلة برو ماكس. شكراً لثقتكم فينا 🎄", secs: 12, views: 1 });
  hol("newyear", "رأس السنة", { title: `🎆 سنة ${year} سعيدة`, body: `كل عام وأنتم بخير! شكراً إنكم كنتم معنا، وبنوعدكم بالأحلى بـ${year} ✨`, secs: 12, views: 1 });
  hol("newyear", "رأس السنة", { title: "🥂 سهرة رأس السنة", body: "حضّر سهرة رأس السنة بسهولة مع أجهزة برو ماكس. ادخل وشوف كل شي.", secs: 12, views: 1 });
  hol("newyear", "رأس السنة", { title: "⏳ العد التنازلي بلّش", body: `قبل ما تخلص السنة، دلّل بيتك بجهاز جديد. ${cod}.`, secs: 8, views: 2 });
  hol("newyear", "رأس السنة", { title: `✨ ${year} بتبلّش من المطبخ`, body: "سنة جديدة، طبخ أسهل ووقت أكتر للعيلة. شوف أجهزة برو ماكس.", secs: 12, views: 1 });
  hol("newyear", "رأس السنة", { title: "🎉 Happy New Year", body: `سنة سعيدة من كل فريق برو ماكس. ${year} أحلى معكم 🧡`, secs: 12, views: 1 });
  const gen = (i: Omit<Idea, "cat" | "theme" | "url">) => out.push({ ...i, url: "/", cat: "general", theme: "plain" });
  gen({ title: "عروض اليوم في برو ماكس", body: `خصومات على أجهزة المطبخ والبيت، ${cod}. شوف العروض الآن.`, secs: 12, views: 1 });
  gen({ title: "اشتقنالك 🧡", body: "في عروض جديدة بانتظارك على برو ماكس. ادخل وشوفها.", secs: 8, views: 1 });
  gen({ title: "توصيل لباب البيت 🚚", body: `اطلب اليوم وبيوصلك لحد البيت، ${cod}.`, secs: 8, views: 1 });
  gen({ title: "آخر يوم للعروض", body: "الأسعار الخاصة تنتهي اليوم. لا تفوّتها.", secs: 12, views: 2, tag: "عاجل" });
  gen({ title: "هدية لبيتك", body: `أجهزة برو ماكس بأسعار خاصة، ${cod}. اختار جهازك الآن.`, secs: 8, views: 1 });
  gen({ title: "شكراً لثقتكم 🙏", body: "كل طلب منكم بيفرّحنا. ادخل وشوف شو الجديد عنا.", secs: 12, views: 1 });
  gen({ title: "عطلة نهاية الأسبوع ☀️", body: `خلّي الويكند أريح مع جهاز جديد للبيت. ${cod}.`, secs: 8, views: 1 });
  return out;
}

/** Four ideas of the chosen kind, a different set each time. */
function pickIdeas(all: Idea[], avoid: Idea[], cat: Cat | "all" = "all"): Idea[] {
  const kind = cat === "all" ? all : all.filter((i) => i.cat === cat);
  const pool = kind.filter((i) => !avoid.some((a) => a.title === i.title));
  const src = pool.length >= 4 ? pool : kind;
  const a = [...src];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, 4);
}
type Mode = "push" | "site" | "both";

type Place = "top" | "bottom";
type Filter = "all" | "push" | "site";

/** A row of choices; the chosen one is highlighted. */
function Chips<T extends string | number>({ label, value, options, show, onPick, hint }: { label: string; value: T; options: readonly T[]; show: (v: T) => string; onPick: (v: T) => void; hint?: string }) {
  return (
    <div className="nb-set">
      <span className="nb-set-label">{label}</span>
      <div className="nb-chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o)} type="button" role="radio" aria-checked={value === o} className={value === o ? "on" : undefined} onClick={() => onPick(o)}>
            {show(o)}
          </button>
        ))}
      </div>
      {hint ? <small className="nb-set-hint">{hint}</small> : null}
    </div>
  );
}

/** "2 س 15 د" left until the message stops. */
function left(untilIso: string, now: number): string {
  const ms = new Date(untilIso).getTime() - now;
  if (ms <= 0) return "انتهت";
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return `${m} د`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} س ${m % 60 ? `${m % 60} د` : ""}`.trim();
  return `${Math.floor(h / 24)} يوم ${h % 24 ? `${h % 24} س` : ""}`.trim();
}

const when = (iso: string) => new Date(iso).toLocaleString("ar-u-nu-latn", { timeZone: SHOP_TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const timeOnly = (iso: string) => new Date(iso).toLocaleTimeString("ar-u-nu-latn", { timeZone: SHOP_TZ, hour: "2-digit", minute: "2-digit" });

function PhoneIc() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <path d="M11 18.5h2" />
    </svg>
  );
}
function SiteIc() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18M7 13.5h6" />
    </svg>
  );
}

/**
 * Developer (person 2026-12-17): one tidy page to reach customers.
 * Phone notification to everyone who allowed notifications, and/or a message inside the store
 * for whoever is browsing now (and whoever opens the store while it is on).
 */
export function NotifyComposer({
  customers,
  audience,
  admins,
  links,
  installs,
  history,
  siteHistory,
  activeId,
  live: firstLive,
  answers,
}: {
  customers: number;
  audience: { fromOrders: number; fromAsk: number; total: number };
  admins: number;
  links: Link[];
  installs: { total: number; ios: number; android: number };
  history: PushStat[];
  siteHistory: SiteMessageStat[];
  activeId: string | null;
  live: { total: number; ordering: number };
  answers: NotifAnswerStats;
}) {
  const [mode, setMode] = useState<Mode>("push");
  const [minutes, setMinutes] = useState(60);
  const [showSecs, setShowSecs] = useState(12);
  const [maxViews, setMaxViews] = useState(1);
  const [delaySecs, setDelaySecs] = useState(0);
  const [place, setPlace] = useState<Place>("top");
  const [ttlHours, setTtlHours] = useState(24);
  const [toAdmins, setToAdmins] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [deleting, startDelete] = useTransition();
  const allIdeas = makeIdeas(links);
  const [cat, setCat] = useState<Cat | "all">("all");
  const [theme, setTheme] = useState<Theme>("plain");
  const [ideas, setIdeas] = useState<Idea[]>(() => allIdeas.slice(0, 4));
  const [spin, setSpin] = useState(0);
  // shuffle after the page is on screen (the server and the phone must draw the same first set);
  // in the Christmas / New Year season the holiday ideas come first
  useEffect(() => {
    const c = holidaySeason() ? "holiday" : "all";
    setCat(c);
    setIdeas(pickIdeas(allIdeas, [], c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const refreshIdeas = () => (setIdeas((cur) => pickIdeas(allIdeas, cur, cat)), setSpin((n) => n + 1));
  const pickCat = (c: Cat | "all") => (setCat(c), setIdeas(pickIdeas(allIdeas, [], c)), setSpin((n) => n + 1));
  const applyIdea = (i: Idea) => {
    setTitle(i.title.slice(0, 60));
    setBody(i.body.slice(0, 180));
    setUrl(links.some((l) => l.url === i.url) ? i.url : "/");
    setShowSecs(i.secs);
    setMaxViews(i.views);
    setTheme(i.theme);
    setArmed(false);
    setResult(null);
  };
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [live, setLive] = useState(firstLive);
  const [pending, start] = useTransition();
  const [stopping, startStop] = useTransition();
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = title.trim() !== "" && body.trim() !== "";
  const target = links.find((l) => l.url === url) ?? links[0];
  const push = mode !== "site";
  const site = mode !== "push";
  const active = activeId ? siteHistory.find((m) => m.id === activeId) ?? null : null;

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  // the time left on the message showing now
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  // a delete button waits 5 seconds for the second tap
  useEffect(() => {
    if (!confirmDel) return;
    const t = setTimeout(() => setConfirmDel(null), 5000);
    return () => clearTimeout(t);
  }, [confirmDel]);
  useEffect(() => setLive(firstLive), [firstLive]);

  // live count of people on the store, refreshed every 10 seconds while the page is open
  useEffect(() => {
    let off = false;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      liveNow()
        .then((v) => !off && setLive(v))
        .catch(() => {});
    };
    const t = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      off = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const pick = (m: Mode) => (setMode(m), setArmed(false), setResult(null));

  const send = () => {
    if (!ready || pending) return;
    if (!armed) {
      setArmed(true);
      setResult(null);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setArmed(false), 6000);
      return;
    }
    setArmed(false);
    const fd = new FormData();
    fd.set("title", title);
    fd.set("body", body);
    fd.set("url", url);
    fd.set("mode", mode);
    fd.set("minutes", String(minutes));
    fd.set("showSecs", String(showSecs));
    fd.set("maxViews", String(maxViews));
    fd.set("delaySecs", String(delaySecs));
    fd.set("place", place);
    fd.set("theme", theme);
    fd.set("ttlHours", String(ttlHours));
    fd.set("admins", toAdmins ? "1" : "0");
    start(async () => {
      const r = await broadcastToCustomers(fd).catch(() => ({ ok: false, msg: "تعذّر الإرسال. حاول مرة أخرى." }) as BroadcastResult);
      setResult(r);
      if (r.ok) {
        setTitle("");
        setBody("");
      }
      router.refresh();
    });
  };

  const stop = (id: string) =>
    startStop(async () => {
      await stopSiteMessage(id).catch(() => {});
      router.refresh();
    });

  const extend = (id: string, m: number) =>
    startStop(async () => {
      await extendSiteMessageAction(id, m).catch(() => {});
      router.refresh();
    });

  // two taps: the first arms the button, the second deletes
  const del = (key: string, items: { kind: "push" | "site"; id: string }[] | "all") => {
    if (confirmDel !== key) return setConfirmDel(key);
    setConfirmDel(null);
    startDelete(async () => {
      await deleteNotifyHistory(items).catch(() => {});
      router.refresh();
    });
  };

  // put an old notification back in the form to send it again
  const reuse = (t: string, b: string, u: string, kind: "push" | "site", m?: SiteMessageStat, ttl?: number) => {
    setTitle(t);
    setBody(b);
    setUrl(links.some((l) => l.url === u) ? u : "/");
    setMode(kind);
    if (m) {
      setShowSecs(m.showSecs);
      setMaxViews(m.maxViews);
      setDelaySecs(m.delaySecs);
      setPlace(m.place);
      setTheme(m.theme);
    }
    if (ttl && TTL_HOURS.includes(ttl)) setTtlHours(ttl);
    setArmed(false);
    setResult(null);
    document.getElementById("nb-title")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const ch = <T,>(set: (v: T) => void) => (v: T) => (set(v), setArmed(false));
  // seconds and times are for the message inside the store; picking them with "phone only" adds it
  const simple = <T,>(set: (v: T) => void) => (v: T) => (set(v), setArmed(false), mode === "push" && setMode("both"));

  const who = [push && `${customers} ${customers === 1 ? "هاتف" : "هواتف"}`, site && `${live.total} على الموقع الآن`].filter(Boolean).join(" + ");
  const sendLabel = mode === "push" ? "إرسال الإشعار" : mode === "site" ? "عرض الرسالة في الموقع" : "إرسال الإشعار والرسالة";
  const disabled = !ready || pending || (mode === "push" && customers + (toAdmins ? admins : 0) === 0);

  // phone notifications and site messages in one list, newest first
  const feed = [
    ...history.map((h) => ({ kind: "push" as const, at: h.sentAt, key: h.tag, h })),
    ...siteHistory.map((m) => ({ kind: "site" as const, at: m.createdAt, key: m.id, m })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at));
  const shownFeed = feed.filter((f) => filter === "all" || f.kind === filter);
  const siteSummary = `${viewsLabel(maxViews)} لكل زبون${maxViews === 1 || maxViews === 0 ? "" : " (كل مرة في زيارة)"} · ${showSecs ? `${showSecs} ثانية على الشاشة` : "تبقى حتى يغلقها"} · ${delaySecs ? `تظهر بعد ${delaySecs} ثوانٍ` : "تظهر فوراً"} · ${place === "top" ? "أعلى" : "أسفل"} الشاشة · لمدة ${minutesLabel(minutes)}`;

  return (
    <div className="nb">
      {/* the numbers at a glance */}
      <div className="nb-stats">
        <div className="nb-stat nb-stat-live">
          <span className="nb-stat-top">
            <i className={`nb-dot${live.total > 0 ? " on" : ""}`} aria-hidden />
            على الموقع الآن
          </span>
          <b>{live.total}</b>
          <small>{live.ordering > 0 ? `${live.ordering} في صفحة الدفع` : "يتحدّث كل 10 ثوانٍ"}</small>
        </div>
        <div className="nb-stat">
          <span className="nb-stat-top">
            <IcBell /> الإشعارات مفعّلة
          </span>
          <b>{customers}</b>
          <small>
            {audience.fromOrders} من الطلبات · {audience.fromAsk} من سؤال الدخول{admins > 0 ? ` · + ${admins} لوحة التحكم` : ""}
          </small>
        </div>
        <div className="nb-stat">
          <span className="nb-stat-top">
            <PhoneIc /> مثبّت كتطبيق
          </span>
          <b>{installs.total}</b>
          <small>
            iPhone {installs.ios} · Android {installs.android}
          </small>
        </div>
      </div>

      {/* person 2026-12-18: every customer is asked «فعّل الإشعارات» on entering the store */}
      <div className="card nb-answers">
        <div className="nba-head">
          <h2>سؤال الإشعارات للزبائن</h2>
          <small>يُسأل كل زبون مرة واحدة أول ما يدخل الموقع</small>
        </div>
        <div className="nba-bar" aria-hidden>
          {answers.asked > 0 && (
            <>
              <i className="y" style={{ width: `${(answers.yes / answers.asked) * 100}%` }} />
              <i className="i" style={{ width: `${(answers.ios / answers.asked) * 100}%` }} />
              <i className="n" style={{ width: `${((answers.no + answers.denied) / answers.asked) * 100}%` }} />
            </>
          )}
        </div>
        <div className="nba-grid">
          <div className="y">
            <b>{answers.yes}</b>
            <span>فعّلوا الإشعارات</span>
            <small>{answers.asked ? `${Math.round((answers.yes / answers.asked) * 100)}%` : "—"}</small>
          </div>
          <div className="n">
            <b>{answers.no + answers.denied}</b>
            <span>لم يفعّلوا</span>
            <small>{answers.denied ? `منهم ${answers.denied} من إعدادات المتصفح` : answers.asked ? `${Math.round(((answers.no + answers.denied) / answers.asked) * 100)}%` : "—"}</small>
          </div>
          <div className="i">
            <b>{answers.ios}</b>
            <span>آيفون قالوا نعم</span>
            <small>ينتظرون التثبيت على الشاشة</small>
          </div>
        </div>
        <p className="nba-foot">
          اليوم: <b>{answers.today.yes}</b> فعّلوا · <b>{answers.today.no}</b> لم يفعّلوا · المجموع {answers.asked} زبون جاوب
          {answers.unsupported ? ` · ${answers.unsupported} متصفح لا يدعم الإشعارات` : ""}
        </p>
      </div>

      {active && (
        <div className="nb-active">
          <span className="nb-active-ic">
            <SiteIc />
          </span>
          <div>
            <strong>رسالة ظاهرة الآن في الموقع</strong>
            <span dir="auto">«{active.title}» · باقي {left(active.untilAt, now)} (حتى {timeOnly(active.untilAt)}) · ظهرت لـ {active.shown} · ضغطوا {active.opened}</span>
            <span className="nb-active-set">
              {viewsLabel(active.maxViews)} لكل زبون · {secsLabel(active.showSecs)} · {delayLabel(active.delaySecs)} · {active.place === "top" ? "أعلى" : "أسفل"}
            </span>
            <span className="nb-extend">
              <small>اجعلها تبقى من الآن:</small>
              {[60, 360, 1440, 4320].map((m) => (
                <button key={m} type="button" disabled={stopping} onClick={() => extend(active.id, m)}>
                  {minutesLabel(m)}
                </button>
              ))}
            </span>
          </div>
          <button type="button" className="a-btn" disabled={stopping} onClick={() => stop(active.id)}>
            {stopping ? "…" : "إيقاف"}
          </button>
        </div>
      )}

      <div className="nb-grid">
        <div className="card nb-form">
          <div className="a-field">
            <span className="a-label">كيف تصل للزبائن؟</span>
            <div className="nb-modes" role="radiogroup" aria-label="طريقة الإرسال">
              <button type="button" role="radio" aria-checked={mode === "push"} className={mode === "push" ? "on" : undefined} onClick={() => pick("push")}>
                <IcBell />
                <strong>إشعار للهواتف</strong>
                <small>{customers} {customers === 1 ? "هاتف" : "هواتف"}</small>
              </button>
              <button type="button" role="radio" aria-checked={mode === "site"} className={mode === "site" ? "on" : undefined} onClick={() => pick("site")}>
                <SiteIc />
                <strong>رسالة داخل الموقع</strong>
                <small>{live.total} الآن</small>
              </button>
              <button type="button" role="radio" aria-checked={mode === "both"} className={mode === "both" ? "on" : undefined} onClick={() => pick("both")}>
                <span className="nb-both" aria-hidden>
                  <IcBell />
                  <SiteIc />
                </span>
                <strong>الاثنين معاً</strong>
                <small>الأوسع وصولاً</small>
              </button>
            </div>
            <small className="nb-mode-hint">
              {mode === "push"
                ? "يصل كإشعار على شاشة الهاتف لمن وافق على الإشعارات، حتى لو الموقع مغلق."
                : mode === "site"
                  ? "تظهر في أعلى الموقع لكل من يتصفح الآن، ولكل من يفتح الموقع خلال المدة التي تختارها. مرة واحدة لكل زبون."
                  : "إشعار للهواتف + رسالة في أعلى الموقع لمن يتصفح."}
            </small>
          </div>

          <div className="nb-ideas">
            <div className="nb-ideas-head">
              <span className="a-label">اقتراحات جاهزة: اضغط واحد ليتعبّى كل شيء</span>
              <button type="button" className="nb-refresh" onClick={refreshIdeas} aria-label="اقتراحات جديدة">
                <svg key={spin} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                  <path d="M20 4v7h-7" />
                </svg>
                تحديث
              </button>
            </div>
            <div className="nb-chips nb-cats" role="radiogroup" aria-label="نوع الاقتراحات">
              {CATS.map((c) => (
                <button key={c.k} type="button" role="radio" aria-checked={cat === c.k} className={cat === c.k ? "on" : undefined} onClick={() => pickCat(c.k)}>
                  {c.label}
                </button>
              ))}
            </div>
            <div className="nb-ideas-list" key={spin}>
              {ideas.map((i) => {
                const l = links.find((x) => x.url === i.url);
                const on = title === i.title.slice(0, 60) && body === i.body.slice(0, 180);
                return (
                  <button key={i.title} type="button" className={`nb-idea${on ? " on" : ""}${i.theme !== "plain" ? ` fest ${i.theme}` : ""}`} onClick={() => applyIdea(i)}>
                    {i.tag ? <b className="nb-idea-tag">{i.tag}</b> : null}
                    {l?.img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.img} alt="" loading="lazy" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src="/icon-192.png" alt="" />
                    )}
                    <span>
                      <strong dir="auto">{i.title}</strong>
                      <span dir="auto">{i.body}</span>
                      <small>
                        {secsLabel(i.secs)} · {viewsLabel(i.views)}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="a-field">
            <label htmlFor="nb-title">العنوان</label>
            <input id="nb-title" value={title} maxLength={60} placeholder="مثال: خصم على العصارة اليوم" onChange={(e) => (setTitle(e.target.value), setArmed(false))} />
            <small className="nb-count">{title.length}/60</small>
          </div>
          <div className="a-field">
            <label htmlFor="nb-body">النص</label>
            <textarea id="nb-body" rows={3} value={body} maxLength={180} placeholder="مثال: العصارة البطيئة بسعر خاص اليوم فقط، والدفع عند الاستلام." onChange={(e) => (setBody(e.target.value), setArmed(false))} />
            <small className="nb-count">{body.length}/180</small>
          </div>
          <div className={`nb-simple${mode === "push" ? " dim" : ""}`}>
            <Chips label="شكل الرسالة داخل الموقع" value={theme} options={THEMES} show={themeLabel} onPick={simple(setTheme)} hint={theme === "plain" ? undefined : "تظهر للزبون بألوان العيد مع حركة ثلج أو أضواء خفيفة."} />
            <Chips label="كم ثانية تظهر للزبون" value={showSecs} options={SHOW_SECS} show={secsLabel} onPick={simple(setShowSecs)} />
            <Chips label="كم مرة تظهر للزبون الواحد" value={maxViews} options={MAX_VIEWS} show={viewsLabel} onPick={simple(setMaxViews)} hint={mode === "push" ? "إشعار الهاتف يصل مرة واحدة ويبقى حتى يفتحه الزبون. اختيارك هنا يضيف رسالة داخل الموقع بنفس النص." : "كل مرة في زيارة مختلفة، ولا تتكرر بنفس الزيارة."} />
          </div>

          <div className="a-field">
            <span className="a-label">عند الضغط يفتح</span>
            <div className="nb-links" role="radiogroup" aria-label="الصفحة التي تفتح">
              {links.map((l) => (
                <button key={l.url} type="button" role="radio" aria-checked={url === l.url} className={url === l.url ? "on" : undefined} onClick={() => (setUrl(l.url), setArmed(false))}>
                  {l.img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.img} alt="" loading="lazy" />
                  ) : (
                    <span className="nb-home" aria-hidden>
                      ⌂
                    </span>
                  )}
                  <span>{l.name}</span>
                </button>
              ))}
            </div>
          </div>
          {site && (
            <div className="nb-settings">
              <p className="nb-settings-h">
                <SiteIc /> إعدادات الرسالة داخل الموقع
              </p>
              <Chips label="تبقى شغّالة في الموقع لمدة" value={minutes} options={SITE_MINUTES} show={minutesLabel} onPick={ch(setMinutes)} hint="كل من يفتح الموقع خلال هذه المدة يراها. تقدر توقفها أو تمددها بأي وقت." />
              <Chips label="متى تظهر بعد دخوله" value={delaySecs} options={DELAY_SECS} show={delayLabel} onPick={ch(setDelaySecs)} />
              <Chips<Place> label="مكانها" value={place} options={["top", "bottom"]} show={(v) => (v === "top" ? "أعلى الشاشة" : "أسفل الشاشة")} onPick={ch(setPlace)} />
            </div>
          )}
          {push && (
            <div className="nb-settings">
              <p className="nb-settings-h">
                <IcBell /> إعدادات الإشعار على الهاتف
              </p>
              <Chips label="صلاحية الإشعار" value={ttlHours} options={TTL_HOURS} show={hoursLabel} onPick={ch(setTtlHours)} hint="لو هاتف الزبون مطفأ أو بلا إنترنت، يوصله الإشعار عند رجوعه خلال هذه المدة فقط، وبعدها يُلغى." />
              <label className="nb-toggle">
                <input type="checkbox" checked={toAdmins} onChange={(e) => (setToAdmins(e.target.checked), setArmed(false))} />
                <span aria-hidden className="nb-switch" />
                <span>
                  أرسل نسخة لأجهزة لوحة التحكم أيضاً
                  <small>{admins} {admins === 1 ? "جهاز" : "أجهزة"}</small>
                </span>
              </label>
              <small className="nb-set-hint">الإشعار يصل مرة واحدة لكل هاتف.</small>
            </div>
          )}
          {site && <p className="nb-summary" dir="auto">{siteSummary}</p>}

          <button type="button" className={`a-btn a-btn-primary a-btn-lg nb-send${armed ? " armed" : ""}`} disabled={disabled} onClick={send}>
            {mode === "site" ? <SiteIc /> : <IcBell />}
            {pending ? "جارٍ الإرسال…" : armed ? `اضغط مرة أخرى للتأكيد: ${who}` : sendLabel}
          </button>
          {mode === "push" && customers + (toAdmins ? admins : 0) === 0 && <p className="a-hint">لا يوجد زبائن فعّلوا الإشعارات بعد.</p>}
          {result && (
            <p className={`a-msg ${result.ok ? "a-msg-ok" : "a-msg-err"}`} role="status">
              {result.msg}
            </p>
          )}
        </div>

        <div className="nb-preview" aria-label="المعاينة">
          {push && (
            <>
              <p className="a-label">إشعار على هاتف الزبون</p>
              <div className="nb-phone">
                <div className="nb-note">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon-192.png" alt="" />
                  <div>
                    <div className="nb-note-top">
                      <strong dir="auto">{title || "عنوان الإشعار"}</strong>
                      <small>الآن</small>
                    </div>
                    <p dir="auto">{body || "نص الإشعار يظهر هنا."}</p>
                  </div>
                </div>
                <p className="nb-opens">يفتح: {target.name}</p>
              </div>
            </>
          )}
          {site && (
            <>
              <p className="a-label">{place === "top" ? "رسالة في أعلى الموقع" : "رسالة في أسفل الموقع"}</p>
              <div className={`nb-site${place === "bottom" ? " bottom" : ""}`}>
                <div className="nb-site-bar" />
                <div className={`nb-site-note${theme !== "plain" ? ` fest ${theme}` : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icon-192.png" alt="" />
                  <span>
                    <strong dir="auto">{title || "عنوان الرسالة"}</strong>
                    <span dir="auto">{body || "نص الرسالة يظهر هنا."}</span>
                  </span>
                  {url !== "/" && <em>شاهد</em>}
                  <i aria-hidden>×</i>
                </div>
                <div className="nb-site-page" aria-hidden>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card nb-history">
        <div className="nbh-head">
          <h2>
            السجل <small>{feed.length}</small>
          </h2>
          {feed.length > 0 && (
            <button type="button" className={`nbh-clear${confirmDel === "all" ? " armed" : ""}`} disabled={deleting} onClick={() => del("all", "all")}>
              {confirmDel === "all" ? "اضغط مرة أخرى لحذف الكل" : "حذف كل السجل"}
            </button>
          )}
        </div>
        <div className="nb-chips nbh-filter" role="radiogroup" aria-label="عرض">
          {(
            [
              ["all", `الكل ${feed.length}`],
              ["push", `إشعارات ${history.length}`],
              ["site", `في الموقع ${siteHistory.length}`],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "on" : undefined} onClick={() => setFilter(k)}>
              {l}
            </button>
          ))}
        </div>
        {shownFeed.length ? (
          <ul>
            {shownFeed.map((f) => {
              const isOpen = open === f.key;
              const t = f.kind === "push" ? f.h.title : f.m.title;
              const b = f.kind === "push" ? f.h.body : f.m.body;
              const u = f.kind === "push" ? f.h.url : f.m.url;
              const page = links.find((l) => l.url === u)?.name ?? "الصفحة الرئيسية";
              const on = f.kind === "site" && f.m.id === activeId;
              return (
                <li key={f.key} className={isOpen ? "open" : undefined}>
                  <button type="button" className="nbh-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.key)}>
                    <div className="nbh-top">
                      {f.kind === "push" ? (
                        <span className="nbh-kind">
                          <IcBell /> إشعار
                        </span>
                      ) : (
                        <span className="nbh-kind site">
                          <SiteIc /> في الموقع
                        </span>
                      )}
                      <strong dir="auto">{t}</strong>
                      <small>{when(f.at)}</small>
                    </div>
                    {f.kind === "push" ? (
                      <div className="nbh-nums">
                        {f.h.devices === 0 ? (
                          <span className="nbh-warn">{f.h.note.includes("تعذّر") ? "تعذّر الإرسال وقتها" : "لم يكن هناك أجهزة مفعّلة وقت الإرسال"}</span>
                        ) : (
                          <span>
                            <b>{f.h.accepted}</b> من {f.h.devices} أُرسل
                          </span>
                        )}
                        <span>
                          <b>{f.h.shown}</b> ظهر على الهاتف
                        </span>
                        <span>
                          <b>{f.h.opened}</b> فتحوه
                        </span>
                      </div>
                    ) : (
                      <div className="nbh-nums">
                        <span>
                          <b>{f.m.online}</b> كانوا على الموقع
                        </span>
                        <span>
                          <b>{f.m.shown}</b> ظهرت لهم
                        </span>
                        <span>
                          <b>{f.m.opened}</b> ضغطوا
                        </span>
                        {on ? <span className="nbh-on">ظاهرة الآن · باقي {left(f.m.untilAt, now)}</span> : null}
                      </div>
                    )}
                  </button>
                  {isOpen && (
                    <div className="nbh-more">
                      {b ? <p dir="auto">{b}</p> : null}
                      <div className="nbh-tags">
                        <span>يفتح: {page}</span>
                        {f.kind === "site" ? (
                          <>
                            {f.m.theme !== "plain" && <span>{themeLabel(f.m.theme)}</span>}
                            <span>{viewsLabel(f.m.maxViews)} لكل زبون</span>
                            <span>{secsLabel(f.m.showSecs)}</span>
                            <span>{delayLabel(f.m.delaySecs)}</span>
                            <span>{f.m.place === "top" ? "أعلى الشاشة" : "أسفل الشاشة"}</span>
                            <span>
                              {on ? "حتى" : "انتهت"} {when(f.m.untilAt)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span>صلاحية {hoursLabel(f.h.ttlHours)}</span>
                            {f.h.custDevices >= 0 && <span>هواتف زبائن {f.h.custDevices}</span>}
                            {f.h.adminDevices >= 0 && <span>لوحة التحكم {f.h.adminDevices}</span>}
                            {f.h.failed > 0 && <span>فشل {f.h.failed}</span>}
                            {f.h.removed > 0 && <span>أُلغي التفعيل من {f.h.removed} (حُذفوا من القائمة)</span>}
                            {f.h.note && <span>{f.h.note}</span>}
                          </>
                        )}
                      </div>
                      <div className="nbh-actions">
                        <button type="button" className="a-btn" onClick={() => (f.kind === "push" ? reuse(t, b, u, "push", undefined, f.h.ttlHours) : reuse(t, b, u, "site", f.m))}>
                          إرسال مرة أخرى
                        </button>
                        {on && (
                          <button type="button" className="a-btn" disabled={stopping} onClick={() => stop(f.m.id)}>
                            إيقاف
                          </button>
                        )}
                        <button
                          type="button"
                          className={`a-btn nbh-del${confirmDel === f.key ? " armed" : ""}`}
                          disabled={deleting}
                          onClick={() => del(f.key, [{ kind: f.kind, id: f.key }])}
                        >
                          {confirmDel === f.key ? "اضغط للتأكيد" : "حذف"}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="a-hint">{feed.length ? "لا شيء هنا." : "لم يُرسل شيء بعد."}</p>
        )}
        <p className="a-hint">
          إشعار: «أُرسل» = قبلته خدمة Apple أو Google، «ظهر» = الهاتف عرضه فعلاً، «فتحوه» = ضغطوا عليه. رسالة الموقع: «ظهرت لهم» = عدد الزبائن الذين رأوها (كل زبون يُحسب مرة). اضغط على أي سطر لترى التفاصيل، تعيد إرساله أو تحذفه. الحذف من السجل لا يمسح إشعاراً وصل لهاتف زبون، لكن حذف رسالة ظاهرة في الموقع يوقفها فوراً.
        </p>
      </div>
    </div>
  );
}
