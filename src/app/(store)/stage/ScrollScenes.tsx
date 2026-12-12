"use client";

import { useEffect, useRef, useState } from "react";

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

/** 41. The rack (Blender frames): its arms open, the cover comes down, then the bars glow warm. */
export function RackUnfold(_: { accent: string }) {
  return (
    <FrameStory
      dir="rack"
      count={40}
      label="شاهد المنشر"
      className="ss-rack"
      steps={[
        { at: 0, go: 0.2, text: "يفتح أذرعه" },
        { at: 0.46, go: 0.55, text: "ينزل الغطاء" },
        { at: 0.76, go: 0.9, text: "حرارة تجفّف" },
      ]}
    />
  );
}

/** 42 + 43. The salad maker (Blender frames): vegetables go into the machine and slices fill the bowl. */
export function SaladCut(_: { accent: string; color: string }) {
  return (
    <FrameStory
      dir="salad"
      count={60}
      label="شاهد ماكينة السلطة"
      className="ss-salad"
      steps={[
        { at: 0, go: 0.15, text: "الخضار تدخل" },
        { at: 0.3, go: 0.5, text: "شرائح في الصحن" },
        { at: 0.7, go: 0.95, text: "7 أقراص" },
      ]}
    />
  );
}

/** The vacuum (Blender frames): the floor head sweeps up crumbs, dust spins in the clear tank, then its tools. */
export function VacuumClean(_: { accent: string }) {
  return (
    <FrameStory
      dir="vacuum"
      count={60}
      label="شاهد المكنسة تنظّف"
      className="ss-vacuum"
      steps={[
        { at: 0, go: 0.25, text: "تشفط الأوساخ" },
        { at: 0.58, go: 0.7, text: "خزان شفاف" },
        { at: 0.8, go: 1, text: "2500 واط + ملحقات" },
      ]}
    />
  );
}

/** The air fryer: touch screen, basket out and fries in, hot air, golden fries, then its 18 programs. */
export function FryerCook(_: { accent: string }) {
  return (
    <FrameStory
      dir="fryer"
      count={60}
      label="شاهد المقلى يطبخ"
      className="ss-fryer"
      steps={[
        { at: 0, go: 0.1, text: "شاشة لمس" },
        { at: 0.18, go: 0.45, text: "حضّر أكلتك" },
        { at: 0.56, go: 0.72, text: "طبخ صحي" },
        { at: 0.82, go: 1, text: "18 برنامج" },
      ]}
    />
  );
}

/** The slow juicer (Blender frames): switch on, fruit drops in, the screw turns, juice pours into a glass. */
export function JuicerPress(_: { accent: string }) {
  return (
    <FrameStory
      dir="juicer"
      count={60}
      label="شاهد العصارة"
      className="ss-juicer"
      steps={[
        { at: 0, go: 0.22, text: "حط الفواكه" },
        { at: 0.3, go: 0.46, text: "عصر بطيء" },
        { at: 0.56, go: 0.76, text: "عصير طازج" },
        { at: 0.82, go: 1, text: "برتقال، ليمون، رمان" },
      ]}
    />
  );
}

/** The electric cooker (Blender frames, person 2026-12-11): a low cinematic pass over the glass, it rises
 *  while the zone glows red and 3200 lights, a steel pot comes down, then the controls and the knob. */
export function CookerHeat(_: { accent: string }) {
  return (
    <FrameStory
      dir="cooker"
      count={60}
      label="شاهد الغاز الكهربائي"
      className="ss-cooker"
      steps={[
        { at: 0, go: 0.2, text: "زجاج حراري" },
        { at: 0.28, go: 0.42, text: "قوة 3200 واط" },
        { at: 0.56, go: 0.74, text: "اطبخ بسهولة" },
        { at: 0.86, go: 1, text: "سهل التنظيف" },
      ]}
    />
  );
}

/** The meat mincer (Blender frames): the motor starts, meat is pressed down, mince pours into a dish. */
export function MincerGrind(_: { accent: string }) {
  return (
    <FrameStory
      dir="mincer"
      count={60}
      label="شاهد المفرمة"
      className="ss-mincer"
      steps={[
        { at: 0, go: 0.2, text: "قوة 2000 واط" },
        { at: 0.28, go: 0.46, text: "حط اللحمة" },
        { at: 0.5, go: 0.72, text: "ناعم أو خشن" },
        { at: 0.82, go: 1, text: "لحمة، برغل، كبة" },
      ]}
    />
  );
}

/** The gas hob (person 2026-12-11): photo-real frames rendered in Blender, scrubbed by scroll:
 *  the knobs turn and the burners light one by one, close-up of a brass burner, the cast-iron
 *  supports, then the flames go out. */
type Step = { at: number; text: string; go?: number };
/** A cinematic scroll story made of frames rendered in Blender (public/product/<dir>/story/<size>/sNN.webp). */
function FrameStory({ dir, count, label, className, steps }: { dir: string; count: number; label: string; className: string; steps: Step[] }) {
  const HOB_STORY_FRAMES = count;
  const ok = useCan3D();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<HTMLImageElement[]>([]);
  const requested = useRef(new Set<number>());
  const loading = useRef(0);
  const loadNearRef = useRef<(index: number) => void>(() => {});
  const want = useRef(0);
  const shown = useRef(-1);
  const [live, setLive] = useState(false);
  const [missing, setMissing] = useState(false);
  const [p, setP] = useState(0);

  const draw = () => {
    const cv = canvas.current;
    const el = stage.current;
    if (!cv || !el) return;
    // the nearest frame that has loaded
    let i = want.current;
    for (let d = 0; d < HOB_STORY_FRAMES; d++) {
      const before = i - d;
      const after = i + d;
      const a = before >= 0 ? frames.current[before] : undefined;
      if (a?.complete && a.naturalWidth) { i = before; break; }
      const b = after < HOB_STORY_FRAMES ? frames.current[after] : undefined;
      if (b?.complete && b.naturalWidth) { i = after; break; }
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
        loading.current = Math.max(0, loading.current - 1);
        if (first) {
          first = false;
          setLive(true);
        }
        draw();
        loadNear(want.current);
      };
      img.onerror = () => {
        loading.current = Math.max(0, loading.current - 1);
        if (n === 0) setMissing(true);
        loadNear(want.current);
      };
      return img;
    });
    requested.current.clear();
    loading.current = 0;
    loadNear(0);
    };
    const loadNear = (center: number) => {
      // Keep only a small number of story images decoding at once. As the customer scrolls,
      // pending work follows the newest frame instead of flooding a phone with all 60 renders.
      const wanted = [center, center + 1, center - 1, center + 2, center - 2]
        .filter((n) => n >= 0 && n < HOB_STORY_FRAMES);
      while (loading.current < 3) {
        const n = wanted.find((index) => !requested.current.has(index));
        if (n === undefined) break;
        const img = frames.current[n];
        if (!img) break;
        requested.current.add(n);
        loading.current++;
        img.src = `/product/${dir}/story/${big}/s${String(n).padStart(2, "0")}.webp`;
      }
    };
    loadNearRef.current = loadNear;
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
      loadNearRef.current(want.current);
      draw();
      setP(Math.round(v * 50) / 50);
    },
    ok,
  );

  if (!ok || missing) return null;
  return (
    <section ref={section} className={`ss ${className}`} aria-label={label}>
      <div className="ss-sticky">
        <div ref={stage} className={`ss-stage${live ? " is-live" : ""}`}>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <Steps
          p={p}
          section={section}
          steps={steps}
        />
        <span className="ss-cue" aria-hidden style={{ opacity: p < 0.04 ? 1 : 0 }} />
      </div>
    </section>
  );
}

export function HobFlame(_: { accent: string }) {
  return (
    <FrameStory
      dir="hob"
      count={51}
      label="شاهد الغاز"
      className="ss-hob"
      steps={[
        { at: 0, go: 0.2, text: "4 عيون بلهبة زرقاء" },
        { at: 0.26, go: 0.46, text: "رؤوس نحاسية" },
        { at: 0.48, go: 0.66, text: "مقاعد حديد صب" },
        { at: 0.84, go: 1, text: "4 حساسات أمان" },
      ]}
    />
  );
}
