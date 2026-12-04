"use client";

import { useEffect, useRef, useState } from "react";
import { useTilt } from "./offers";

export type ExtraPhoto = { full: string; thumb: string; w: number; h: number };

/** Splits a leading emoji off a line so it can sit in its own 3D chip (same as the rack). */
function splitIcon(line: string): [string, string] {
  const m = line.match(/^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*(.*)$/u);
  return m ? [m[1], m[2]] : ["", line];
}

/**
 * The 3D photo card of a product added from the admin, in the rack's style:
 * it floats, tilts with the finger, and flips over to the next photo.
 */
export function PhotoStage({ name, photos, eager = false, dots = true }: { name: string; photos: ExtraPhoto[]; eager?: boolean; dots?: boolean }) {
  const tilt = useTilt<HTMLDivElement>();
  const [idx, setIdx] = useState(0);
  // the two faces of the card: the one showing and the one behind it
  const [faces, setFaces] = useState<[number, number]>([0, photos.length > 1 ? 1 : 0]);
  const [flipped, setFlipped] = useState(false);
  const paused = useRef(false);
  const n = photos.length;

  const go = (next: number) => {
    if (n < 2 || next === idx) return;
    setFaces((f) => (flipped ? [next, f[1]] : [f[0], next]));
    setFlipped((x) => !x);
    setIdx(next);
  };

  useEffect(() => {
    if (n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!paused.current) go((idx + 1) % n);
    }, 4200);
    return () => clearInterval(t);
  });

  if (!n) return null;
  const main = photos[0];
  // keep the card close to the photo's own shape
  const ratio = Math.min(Math.max(main.w / main.h, 0.75), 1.6);

  return (
    <div className="rack-stage-wrap">
      <div
        ref={tilt}
        className="rack-stage x-stage"
        style={{ aspectRatio: String(ratio) }}
        onPointerEnter={() => (paused.current = true)}
        onPointerLeave={() => (paused.current = false)}
        onClick={() => go((idx + 1) % n)}
      >
        <div className={`rack-flip${flipped ? " flipped" : ""}`}>
          {faces.map((k, i) => (
            <figure key={i} className={`rack-face f${i}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photos[k].full}
                alt={`${name}، صورة ${k + 1}`}
                width={photos[k].w}
                height={photos[k].h}
                loading={eager && i === 0 ? "eager" : "lazy"}
                fetchPriority={eager && i === 0 ? "high" : undefined}
                decoding="async"
              />
            </figure>
          ))}
        </div>
        <span className="rack-shine" aria-hidden />
      </div>
      {dots && n > 1 && (
        <div className="x-thumbs" role="group" aria-label={`صور ${name}`}>
          {photos.map((p, i) => (
            <button key={p.full} type="button" aria-pressed={idx === i} onClick={() => ((paused.current = true), go(i))} aria-label={`الصورة ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumb} alt="" width={56} height={56} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Under the hero: the features (rack style), and the photos when there are several. */
export function ExtraSection({ id, name, featuresTitle, features, photos }: { id: string; name: string; featuresTitle: string; features: string[]; photos: ExtraPhoto[] }) {
  if (!features.length && photos.length < 2) return null;
  return (
    <section className="rack" id={`x-${id}`} aria-label={name}>
      <div className="rack-bg" aria-hidden />
      <div className="rack-grid">
        {features.length > 0 && (
          <div className="rack-copy">
            {featuresTitle && (
              <p className="rack-ftitle" data-reveal>
                {featuresTitle}
              </p>
            )}
            <ul className="rack-features">
              {features.map((f, i) => {
                const [icon, text] = splitIcon(f);
                return (
                  <li key={f} data-reveal style={{ ["--d" as string]: `${i * 70}ms` }}>
                    <span className="rack-icon" aria-hidden>
                      {icon || "✓"}
                    </span>
                    <span>{text}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {photos.length > 1 && (
          <div className="x-gallery" data-reveal>
            <p className="eyebrow">صور حقيقية</p>
            <div className="x-grid">
              {photos.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.full} src={p.full} alt={`${name}، صورة ${i + 1}`} width={p.w} height={p.h} loading="lazy" decoding="async" />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
