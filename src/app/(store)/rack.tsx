"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FeatureIcon } from "./FeatureIcon";
import { flushSync } from "react-dom";
import { useTilt } from "./offers";
import { onOpenProduct } from "./catalog";
import { closeCheckout, openCheckout } from "./checkout";

/** Tells the app bar which page is on screen ("home" or a product). */
export const VIEW_EVENT = "promax:view";

/** Tells the order form which product the customer wants. */
export const ITEM_EVENT = "promax:item";
/** "salad", "rack", "bundle", or the id of a product added from the admin. */
export function chooseItem(item: string) {
  // on the home page the order form stays hidden until the customer starts an order
  document.documentElement.dataset.checkout = "1";
  window.dispatchEvent(new CustomEvent(ITEM_EVENT, { detail: item }));
}

export type RackView = {
  name: string;
  priceCents: number; // 0 = price not announced yet
  orderable: boolean;
  headline: string;
  intro: string;
  featuresTitle: string;
  features: string[];
  outro: string;
};

const SHOTS = [
  { src: "/product/rack/open-720.webp", hi: "/product/rack/open-1400.webp", label: "مفتوح للتجفيف" },
  { src: "/product/rack/covered-720.webp", hi: "/product/rack/covered-1400.webp", label: "مع الغطاء الحراري" },
];

/** Splits a leading emoji off a line so it can sit in its own 3D chip. */
function splitIcon(line: string): [string, string] {
  const m = line.match(/^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*(.*)$/u);
  return m ? [m[1], m[2]] : ["", line];
}

/** Details of the rack under the hero: the owner's text, features and the video. */
export function RackSection({ r }: { r: RackView }) {
  return (
    <section className="rack" id="rack" aria-labelledby="rack-title">
      <div className="rack-bg" aria-hidden />
      <div className="rack-grid">
        <div className="rack-copy">
          <h2 className="sr-only" id="rack-title">مميزات {r.name}</h2>
          {r.features.length > 0 && (
            <>
              <ul className="rack-features">
                {r.features.map((f, i) => {
                  const [, text] = splitIcon(f);
                  return (
                    <li key={f} data-reveal style={{ ["--d" as string]: `${i * 70}ms` }}>
                      <span className="rack-icon" aria-hidden>
                        <FeatureIcon text={text} />
                      </span>
                      <span>{text}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
        <div className="rack-video-wrap" data-reveal>
          <p className="eyebrow">شاهد المنشر</p>
          <video
            className="rack-video"
            src="/product/rack/video.mp4"
            poster="/product/rack/video-poster.webp"
            controls
            playsInline
            preload="none"
            width={464}
            height={832}
            aria-label={`فيديو ${r.name}`}
          />
        </div>
      </div>
    </section>
  );
}

type Tab = { key: string; label: string; img: string; photo?: boolean };

/** Full product pages under one switch: the customer picks which product to see. */
export function ProductPages({ initial, tabs, rack, salad, extra = {}, home }: { initial: string; tabs: Tab[]; rack: ReactNode; salad: ReactNode; extra?: Record<string, ReactNode>; home?: ReactNode }) {
  const [view, setView] = useState<string>(home ? "home" : initial);
  const valid = (k: string) => (k === "home" && !!home) || tabs.some((t) => t.key === k) || k === initial;

  // remember the choice in the address (?p=salad) so a reload or a shared link keeps it
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("p");
    const start = q && valid(q) ? q : home ? "home" : initial;
    setView(start);
    // let the order form mount first, then pick the same product there
    const t = setTimeout(() => {
      if (start === "home") return;
      chooseItem(start);
      // opening a product page is not starting an order
      delete document.documentElement.dataset.checkout;
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // with more than two products the switch scrolls sideways: keep the chosen one in view
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = tabsRef.current;
    const b = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !b || bar.scrollWidth <= bar.clientWidth) return;
    const bl = b.getBoundingClientRect();
    const r = bar.getBoundingClientRect();
    bar.scrollLeft += bl.left + bl.width / 2 - (r.left + r.width / 2);
  }, [view]);

  const pick = (k: string, scroll = true) => {
    if (k !== view) {
      // slide like an app: into a product one way, back to all products the other way
      const d = document.documentElement;
      d.dataset.nav = k === "home" ? "back" : "fwd";
      const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (doc.startViewTransition && !reduce) {
        d.classList.add("vt-page");
        const vt = doc.startViewTransition(() => {
          flushSync(() => setView(k));
          if (scroll) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        }) as { finished: Promise<void> };
        vt.finished.finally(() => d.classList.remove("vt-page"));
      } else setView(k);
      if (k !== "home") {
        chooseItem(k);
        delete document.documentElement.dataset.checkout;
      }
      const u = new URL(location.href);
      if (k === "home") u.searchParams.delete("p");
      else u.searchParams.set("p", k);
      u.hash = "";
      history.replaceState(null, "", u);
    }
    if (scroll) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  // cards on the home page and the app bar open pages through an event
  useEffect(() => onOpenProduct((k) => valid(k) && pickRef.current(k)), []); // eslint-disable-line react-hooks/exhaustive-deps
  // a link to #order (top bar, shared links) always shows the order form
  useEffect(() => {
    const d = document.documentElement;
    // the order form now opens as a sheet over the page
    d.dataset.sheetReady = "1";
    const on = () => {
      if (location.hash === "#order") openCheckout();
      else if (d.dataset.sheet) {
        delete d.dataset.sheet;
      }
    };
    on();
    addEventListener("hashchange", on);
    addEventListener("popstate", on);
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href="#order"]');
      if (a) {
        e.preventDefault();
        openCheckout();
      }
      if ((e.target as HTMLElement).closest?.("[data-close-sheet]")) closeCheckout();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && d.dataset.sheet && !document.querySelector(".cart-sheet")) closeCheckout();
    };
    document.addEventListener("click", click);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("hashchange", on);
      removeEventListener("popstate", on);
      document.removeEventListener("click", click);
      removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(VIEW_EVENT, { detail: view }));
    document.documentElement.dataset.view = view;
    if (view === "home" && location.hash !== "#order") delete document.documentElement.dataset.checkout;
  }, [view]);

  return (
    <>
      {view !== "home" && (tabs.length > 1 || home) && (
        <div ref={tabsRef} className="page-tabs pt-bubbles" role="tablist" aria-label="منتجاتنا">
          {home && (
            <button type="button" role="tab" aria-selected={false} className="tab-home" onClick={() => pick("home")}>
              <span className="tab-pic">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
                <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
                <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
              </svg>
              </span>
              <span className="tab-name">كل المنتجات</span>
            </button>
          )}
          {tabs.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={view === x.key} onClick={() => pick(x.key)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className={`tab-pic${x.photo ? " is-photo" : ""}`}>
                <img src={x.img} alt="" width={64} height={64} className={x.photo ? "tab-photo" : undefined} />
              </span>
              <span className="tab-name">{x.label}</span>
            </button>
          ))}
        </div>
      )}
      <div key={view} className="page-view">
        {view === "home" && home ? home : view === "rack" ? rack : view === "salad" ? salad : (extra[view] ?? salad)}
      </div>
    </>
  );
}

/** The other product, small, so it can be bought too without leaving the page. */
export function MiniProduct({ item, name, price, note, img, open, photo = false }: { item: string; name: string; price: string; note: string; img: string; open: boolean; photo?: boolean }) {
  const tilt = useTilt<HTMLDivElement>();
  return (
    <section className="mini-wrap" aria-label={`اطلب أيضاً ${name}`}>
      <div ref={tilt} className={`mini-card ${photo ? "mini-photo" : `mini-${item}`}`} data-reveal>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt="" width={item === "rack" ? 150 : photo ? 96 : 70} height={item === "rack" ? 97 : photo ? 96 : 126} loading="lazy" />
        <div className="mini-info">
          <p className="eyebrow">اطلب أيضاً</p>
          <h3>{name}</h3>
          <div className="mini-buy">
            <strong>{price || "السعر يُعلن قريباً"}</strong>
            {note && price && <span className="mini-note">{note}</span>}
          </div>
        </div>
        {open && (
          <a
            className="btn btn-primary mini-btn"
            href="#order"
            onClick={(e) => {
              e.preventDefault();
              chooseItem(item);
              openCheckout();
            }}
          >
            اطلب
          </a>
        )}
      </div>
    </section>
  );
}

const RACK_FRAMES = 36;
const rackFrame = (set: "open" | "covered", size: number, i: number) =>
  `/product/rack/${set === "open" ? "turn" : "turn-covered"}/${size}/t${String(i).padStart(2, "0")}.webp`;

/**
 * Hero turntable for the rack: a 360° turn rendered in Blender (36 pictures per state), on the
 * glowing platform. It turns slowly by itself, drag to turn it, and the cover comes on and off.
 */
export function RackTurntable({ name }: { name: string }) {
  const tilt = useTilt<HTMLDivElement>();
  const [covered, setCovered] = useState(false);
  const [frame, setFrame] = useState(0);
  const paused = useRef(false);
  const drag = useRef<{ x: number; f: number } | null>(null);
  // 700 px pictures for every screen: the rack hero is never wider than that
  const size = 700;
  // until the turn pictures are published, show the rack photos
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spin = setInterval(() => {
      if (!drag.current) setFrame((f) => (f + 1) % RACK_FRAMES);
    }, 140);
    const flip = setInterval(() => {
      if (!paused.current) setCovered((c) => !c);
    }, 6000);
    return () => {
      clearInterval(spin);
      clearInterval(flip);
    };
  }, []);

  const choose = (c: boolean) => {
    paused.current = true;
    setCovered(c);
  };

  return (
    <div className="rt">
      <div ref={tilt} className="rt-scene">
        <span className="rt-halo" aria-hidden />
        <div className="rt-platform" aria-hidden>
          <span className="rt-ring" />
          <span className="rt-ring r2" />
        </div>
        <div
          className="rt-product rt-turn"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, f: frame };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const d = Math.round((e.clientX - drag.current.x) / 9);
            setFrame((((drag.current.f - d) % RACK_FRAMES) + RACK_FRAMES) % RACK_FRAMES);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/product/rack/cut-${covered ? "covered" : "open"}-700.webp`}
              alt={covered ? `${name} مع الغطاء الحراري` : `${name} مفتوح`}
              width={700}
              height={449}
            />
          ) : (
            // every angle is in the page already decoded; turning only changes which one is visible
            (["open", "covered"] as const).map((set) =>
              Array.from({ length: RACK_FRAMES }, (_, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${set}${i}`}
                  className={`rt-f${(set === "covered") === covered && i === frame ? " is-on" : ""}`}
                  src={rackFrame(set, size, i)}
                  alt={i === 0 && (set === "covered") === covered ? (covered ? `${name} مع الغطاء الحراري` : `${name} مفتوح`) : ""}
                  width={1000}
                  height={720}
                  draggable={false}
                  decoding="async"
                  loading="eager"
                  fetchPriority={i === 0 && set === "open" ? "high" : "low"}
                  onError={i === 0 && set === "open" ? () => setBroken(true) : undefined}
                />
              )),
            )
          )}
        </div>
      </div>
      <div className="rt-pills" role="group" aria-label="شكل المنشر">
        <button type="button" aria-pressed={!covered} onClick={() => choose(false)}>
          <span className="dot" aria-hidden /> مفتوح
        </button>
        <button type="button" aria-pressed={covered} onClick={() => choose(true)}>
          <span className="dot dot-cover" aria-hidden /> مع الغطاء
        </button>
      </div>
    </div>
  );
}

/** Shares a link that opens this exact product page (?p=rack / ?p=salad). */
export function ShareButton({ item, name }: { item: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/?p=${item}`;
    if (navigator.share) {
      try {
        // Many apps (WhatsApp, Instagram…) drop the url field when text is set, so the link goes inside the text.
        await navigator.share({ title: name, text: `${name}\n${url}` });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("انسخ الرابط", url);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };
  return (
    <button type="button" className="btn btn-ghost share-btn" onClick={share} aria-label={`مشاركة ${name}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {copied ? "تم نسخ الرابط" : "مشاركة"}
    </button>
  );
}
