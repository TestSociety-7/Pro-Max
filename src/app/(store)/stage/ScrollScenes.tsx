"use client";

import { useEffect, useRef, useState } from "react";
import type { ScrollHandle } from "./scroll3d";

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** True when the 3D scroll story can run (WebGL, no reduced motion, no data saver). */
function useCan3D() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    setOk(!reduce && !saveData && webglAvailable());
  }, []);
  return ok;
}

/** How far the customer has scrolled through a tall section (0 at its top, 1 at its end). */
function useScrollProgress(section: React.RefObject<HTMLElement | null>, on: (p: number) => void, active: boolean) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    if (!active) return;
    const el = section.current;
    if (!el) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const room = Math.max(1, r.height - innerHeight);
      cb.current(Math.min(1, Math.max(0, -r.top / room)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [section, active]);
}

function Steps({ steps, p, section }: { steps: { at: number; text: string; go?: number }[]; p: number; section?: React.RefObject<HTMLElement | null> }) {
  let cur = 0;
  steps.forEach((s, i) => {
    if (p >= s.at) cur = i;
  });
  // with a section, each step is a button that scrolls the story to that part (air fryer, person 2026-12-09)
  const jump = (v: number) => {
    const el = section?.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + Math.max(0, el.offsetHeight - innerHeight) * v, behavior: "smooth" });
  };
  return (
    <ol className={`ss-steps${section ? " is-nav" : ""}`}>
      {steps.map((s, i) => (
        <li key={s.text} className={i === cur ? "is-on" : i < cur ? "is-done" : undefined}>
          {section ? (
            <button type="button" onClick={() => jump(s.go ?? s.at)} aria-current={i === cur ? "step" : undefined}>
              <span className="ss-num">{i + 1}</span>
              {s.text}
            </button>
          ) : (
            <>
              <span className="ss-num">{i + 1}</span>
              {s.text}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/** 41. The rack opens its arms, the cover comes down, then soft heat rises. */
export function RackUnfold({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ScrollHandle | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createRackScene }) => createRackScene({ canvas: cv, container: el, accent, onReady: () => !gone && setLive(true) }))
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D rack scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  return (
    <section ref={section} className="ss ss-rack" aria-label="شاهد المنشر يفتح">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          steps={[
            { at: 0, text: "يفتح أذرعه" },
            { at: 0.46, text: "ينزل الغطاء" },
            { at: 0.76, text: "حرارة تجفّف" },
          ]}
        />
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

const PHOTOS: Record<string, { src: string; aspect: number }> = {
  black: { src: "/product/cut-black-700.webp", aspect: 388 / 700 },
  beige: { src: "/product/cut-beige-700.webp", aspect: 404 / 700 },
};

/** 42 + 43. Vegetables go into the machine and fill the bowl; then the 7 discs orbit it. */
export function SaladCut({ accent, color }: { accent: string; color: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<(ScrollHandle & { setColor(k: string): void }) | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createSaladScene, DISCS }) => {
        setNames(DISCS.map((d) => d.name));
        return createSaladScene({
          canvas: cv,
          container: el,
          accent,
          photos: PHOTOS,
          color,
          onReady: () => !gone && setLive(true),
          onPick: (i) => !gone && setPicked(i),
        });
      })
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D salad scene unavailable", e));
    const onColor = (e: Event) => handle.current?.setColor(String((e as CustomEvent).detail));
    addEventListener("promax:color", onColor);
    return () => {
      gone = true;
      removeEventListener("promax:color", onColor);
      handle.current?.dispose();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  return (
    <section ref={section} className="ss ss-salad" aria-label="شاهد الماكنة تقطّع">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${p >= 0.7 ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          steps={[
            { at: 0, text: "الخضار تدخل" },
            { at: 0.3, text: "شرائح في الصحن" },
            { at: 0.7, text: "7 أقراص" },
          ]}
        />
        <p className={`ss-pick${p >= 0.72 ? " is-on" : ""}`} aria-live="polite">
          {picked !== null && names[picked] ? (
            <>
              <span className="ss-pick-dot" aria-hidden /> قرص {names[picked]}
            </>
          ) : (
            "المس أي قرص"
          )}
        </p>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The vacuum glides over the rug, crumbs fly up into the clear tank, then 2500W and its heads to try on. */
export function VacuumClean({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<(ScrollHandle & { pick(i: number): void }) | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);
  const [head, setHead] = useState(0);
  const [heads, setHeads] = useState<string[]>([]);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createVacuumScene, VAC_HEADS }) => {
        setHeads(VAC_HEADS);
        return createVacuumScene({
          canvas: cv,
          container: el,
          accent,
          onReady: () => !gone && setLive(true),
          onPick: (i) => !gone && setHead(i),
        });
      })
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D vacuum scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  const tryOn = p >= 0.78;
  return (
    <section ref={section} className="ss ss-vacuum" aria-label="شاهد المكنسة تنظّف">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${tryOn ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          steps={[
            { at: 0, text: "تشفط الأوساخ" },
            { at: 0.58, text: "خزان شفاف" },
            { at: 0.76, text: "2500 واط + ملحقات" },
          ]}
        />
        <div className={`ss-heads${tryOn && live ? " is-on" : ""}`} role="group" aria-label="جرّب الرؤوس على المكنسة">
          <span className="ss-heads-hint">جرّب الرؤوس</span>
          <div className="ss-heads-row">
            {heads.map((n, i) => (
              <button
                key={n}
                type="button"
                className={`ss-head${head === i ? " is-on" : ""}`}
                aria-pressed={head === i}
                tabIndex={tryOn ? 0 : -1}
                onClick={() => handle.current?.pick(i)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The air fryer: touch screen, basket out and fries in, hot air, golden fries, then its 18 programs. */
export function FryerCook({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ScrollHandle | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createFryerScene }) => createFryerScene({ canvas: cv, container: el, accent, onReady: () => !gone && setLive(true) }))
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D fryer scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  return (
    <section ref={section} className="ss ss-fryer" aria-label="شاهد المقلى يطبخ">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${p >= 0.84 ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={[
            { at: 0, go: 0.1, text: "شاشة لمس" },
            { at: 0.18, go: 0.45, text: "حضّر أكلتك" },
            { at: 0.56, go: 0.72, text: "طبخ صحي" },
            { at: 0.82, go: 1, text: "18 برنامج" },
          ]}
        />
        <p className={`ss-pick${p >= 0.88 && live ? " is-on" : ""}`}>المس أي برنامج</p>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The slow juicer: fruit drops in, the screw turns slowly, juice pours into a glass, then pick a fruit. */
export function JuicerPress({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<(ScrollHandle & { pick(i: number): void }) | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);
  const [fruit, setFruit] = useState(0);
  const [fruits, setFruits] = useState<string[]>([]);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createJuicerScene, JUICE_FRUITS }) => {
        setFruits(JUICE_FRUITS);
        return createJuicerScene({ canvas: cv, container: el, accent, onReady: () => !gone && setLive(true), onPick: (i) => !gone && setFruit(i) });
      })
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D juicer scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  const tryOn = p >= 0.84;
  return (
    <section ref={section} className="ss ss-juicer" aria-label="شاهد العصارة تعصر">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${tryOn ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={[
            { at: 0, go: 0.22, text: "حط الفواكه" },
            { at: 0.3, go: 0.46, text: "عصر بطيء" },
            { at: 0.56, go: 0.76, text: "عصير طازج" },
            { at: 0.82, go: 1, text: "اختر الفاكهة" },
          ]}
        />
        <div className={`ss-heads ss-fruits${tryOn && live ? " is-on" : ""}`} role="group" aria-label="اختر الفاكهة">
          <span className="ss-heads-hint">اختر الفاكهة</span>
          <div className="ss-heads-row">
            {fruits.map((n, i) => (
              <button key={n} type="button" className={`ss-head${fruit === i ? " is-on" : ""}`} aria-pressed={fruit === i} tabIndex={tryOn ? 0 : -1} onClick={() => handle.current?.pick(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The electric cooker: the glass glows red, heat rises with 3200W, a pan sizzles, then a shine on the clean glass. */
export function CookerHeat({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ScrollHandle | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createCookerScene }) => createCookerScene({ canvas: cv, container: el, accent, onReady: () => !gone && setLive(true) }))
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D cooker scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  return (
    <section ref={section} className="ss ss-cooker" aria-label="شاهد الغاز الكهربائي">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${p >= 0.84 ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={[
            { at: 0, go: 0.2, text: "زجاج حراري" },
            { at: 0.28, go: 0.42, text: "قوة 3200 واط" },
            { at: 0.56, go: 0.74, text: "اطبخ بسهولة" },
            { at: 0.86, go: 1, text: "سهل التنظيف" },
          ]}
        />
        <p className={`ss-pick${p >= 0.9 && live ? " is-on" : ""}`}>المس الغاز للتشغيل والإطفاء</p>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The meat mincer: the motor starts (2000W), meat drops in and is pressed down, mince pours into a bowl, then pick the food and the plate. */
export function MincerGrind({ accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<(ScrollHandle & { pickFood(i: number): void; pickPlate(i: number): void }) | null>(null);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);
  const [food, setFood] = useState(0);
  const [plate, setPlate] = useState(0);
  const [names, setNames] = useState<{ foods: string[]; plates: string[] }>({ foods: [], plates: [] });

  useEffect(() => {
    if (!ok || !stage.current || !canvas.current) return;
    let gone = false;
    const el = stage.current;
    const cv = canvas.current;
    import("./scroll3d")
      .then(({ createMincerScene, MINCE_FOODS, MINCE_PLATES }) => {
        setNames({ foods: MINCE_FOODS, plates: MINCE_PLATES });
        return createMincerScene({
          canvas: cv,
          container: el,
          accent,
          onReady: () => !gone && setLive(true),
          onPick: (f, pl) => {
            if (gone) return;
            setFood(f);
            setPlate(pl);
          },
        });
      })
      .then((h) => {
        if (gone) h.dispose();
        else handle.current = h;
      })
      .catch((e) => console.warn("3D mincer scene unavailable", e));
    return () => {
      gone = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [ok, accent]);

  useScrollProgress(
    section,
    (v) => {
      handle.current?.setProgress(v);
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  const tryOn = p >= 0.84;
  // before the customer picks, the plate in use follows the story (coarse, then fine)
  const shownPlate = p >= 0.68 || plate ? plate || (p >= 0.68 ? 1 : 0) : 0;
  return (
    <section ref={section} className="ss ss-mincer" aria-label="شاهد المفرمة تفرم">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}${tryOn ? " is-tap" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={[
            { at: 0, go: 0.2, text: "قوة 2000 واط" },
            { at: 0.28, go: 0.46, text: "حط اللحمة" },
            { at: 0.5, go: 0.72, text: "ناعم أو خشن" },
            { at: 0.82, go: 1, text: "لحمة، برغل، كبة" },
          ]}
        />
        <div className={`ss-heads ss-fruits ss-mince${tryOn && live ? " is-on" : ""}`} role="group" aria-label="اختر">
          <div className="ss-heads-row">
            {names.foods.map((n, i) => (
              <button key={n} type="button" className={`ss-head${food === i ? " is-on" : ""}`} aria-pressed={food === i} tabIndex={tryOn ? 0 : -1} onClick={() => handle.current?.pickFood(i)}>
                {n}
              </button>
            ))}
          </div>
          <div className="ss-heads-row">
            {names.plates.map((n, i) => (
              <button key={n} type="button" className={`ss-head${shownPlate === i ? " is-on" : ""}`} aria-pressed={shownPlate === i} tabIndex={tryOn ? 0 : -1} onClick={() => handle.current?.pickPlate(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

/** The gas hob (person 2026-12-11): photo-real frames rendered in Blender, scrubbed by scroll:
 *  the knobs turn and the burners light one by one, close-up of a brass burner, the cast-iron
 *  supports, then the flames go out. */
export const HOB_STORY_FRAMES = 51;
export function HobFlame({ accent: _accent }: { accent: string }) {
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<HTMLImageElement[]>([]);
  const want = useRef(0);
  const shown = useRef(-1);
  const [live, setLive] = useState(false);
  const [p, setP] = useState(0);

  const draw = () => {
    const cv = canvas.current;
    const el = stage.current;
    if (!cv || !el) return;
    // the nearest frame that has loaded
    let i = want.current;
    for (let d = 0; d < HOB_STORY_FRAMES; d++) {
      const a = frames.current[i - d];
      if (a?.complete && a.naturalWidth) { i -= d; break; }
      const b = frames.current[i + d];
      if (b?.complete && b.naturalWidth) { i += d; break; }
    }
    const img = frames.current[i];
    if (!img?.complete || !img.naturalWidth) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      shown.current = -1;
    }
    if (shown.current === i) return;
    shown.current = i;
    const g = cv.getContext("2d")!;
    g.clearRect(0, 0, cv.width, cv.height);
    // fit the square frame in the stage, a little larger on phones
    const s = Math.min(cv.width / img.naturalWidth, (cv.height * 0.8) / img.naturalHeight) * (w < 700 ? 1.08 : 1);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    g.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2 + cv.height * 0.03, dw, dh);
  };

  useEffect(() => {
    if (!ok || !section.current) return;
    const big = window.innerWidth >= 700 ? "960" : "640";
    let first = true;
    // download the frames only when the customer comes near this part of the hob page
    const load = () => {
    frames.current = Array.from({ length: HOB_STORY_FRAMES }, (_, n) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (first) {
          first = false;
          setLive(true);
        }
        draw();
      };
      img.src = `/product/hob/story/${big}/s${String(n).padStart(2, "0")}.webp`;
      return img;
    });
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        load();
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(section.current);
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    return () => {
      io.disconnect();
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok]);

  useScrollProgress(
    section,
    (v) => {
      want.current = Math.round(v * (HOB_STORY_FRAMES - 1));
      draw();
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok) return null;
  return (
    <section ref={section} className="ss ss-hob" aria-label="شاهد الغاز">
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={[
            { at: 0, go: 0.2, text: "4 عيون بلهبة زرقاء" },
            { at: 0.26, go: 0.46, text: "رؤوس نحاسية" },
            { at: 0.48, go: 0.66, text: "مقاعد حديد صب" },
            { at: 0.84, go: 1, text: "4 حساسات أمان" },
          ]}
        />
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}
