"use client";
/* eslint-disable @next/next/no-img-element */
// What the store wears in «وضع الأعياد»: lights under the top bar, a hat on the P, snow or sparkles
// over the banner and a greeting card. Plain CSS movement, and none of it can be pressed.
import { seasonPic, type Season } from "@/lib/season";
import { t } from "./lang";

export function SeasonLights({ kind }: { kind: Season["kind"] }) {
  return (
    <span className={`sn-lights is-${kind}`} aria-hidden>
      {/* two halves that glow in turn, each moving as one piece */}
      {[0, 1].map((half) => (
        <span key={half}>
          {Array.from({ length: 36 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ))}
    </span>
  );
}

export function SantaHat() {
  return (
    <svg className="sn-hat" viewBox="0 0 40 30" aria-hidden="true">
      <path d="M6 22C8 9 17 2 26 4c6 1.5 9 6 9 12-3-3-5-3-7-1l3 7z" fill="#d3201f" />
      <path d="M26 4c6 1.5 9 6 9 12-3-3-5-3-7-1-1-4-1-7-2-11z" fill="#a31416" />
      <rect x="3" y="20" width="31" height="8" rx="4" fill="#fff" />
      <circle cx="35" cy="17.5" r="4" fill="#fff" />
    </svg>
  );
}

// fixed places, so the server and the phone draw the same sky: [left %, size px, seconds, delay, sway px]
const SKY = [
  [4, 5, 11, 0, 18], [11, 8, 9, 5, -22], [18, 4, 13, 2, 26], [27, 6, 10, 7, -16], [37, 9, 8, 3, 20], [47, 6, 9.5, 1, 14],
  [55, 5, 11.5, 6, -20], [63, 8, 8.5, 4, 24], [72, 4, 13, 8, -14], [86, 9, 9, 6.5, -26], [95, 6, 10, 2.5, 16],
];

export function SeasonSky({ kind }: { kind: Season["kind"] }) {
  return (
    <div className={`sn-sky is-${kind}`} aria-hidden>
      {SKY.map(([x, size, s, d, sway]) => (
        <i key={x} style={{ insetInlineStart: `${x}%`, width: size, height: size, animationDuration: `${s}s`, animationDelay: `${d}s`, "--sway": `${sway}px` } as React.CSSProperties} />
      ))}
    </div>
  );
}

export function SeasonCard({ season: { kind, year } }: { season: Season }) {
  return (
    <section className="sn-card" data-reveal aria-labelledby="sn-title">
      <img src={seasonPic(kind, year)} alt="" width={1280} height={1024} loading="lazy" decoding="async" />
      <div>
        <h2 id="sn-title">{kind === "newyear" ? t("وداعاً {0}… أهلاً {1}", year - 1, year) : t("عيد ميلاد مجيد")}</h2>
        <p>{kind === "newyear" ? t("برو ماكس تتمنى لكم عاماً مليئاً بالخير والفرح. كل عام وأنتم بخير!") : t("برو ماكس تتمنى لكم أعياداً مليئة بالدفء والفرح مع كل العائلة.")}</p>
      </div>
    </section>
  );
}
