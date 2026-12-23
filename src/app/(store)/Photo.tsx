/* eslint-disable @next/next/no-img-element */
/**
 * A product photo in a frame, always shown whole (person 2026-12-23): when its shape differs from
 * the frame, the same photo, blurred, fills what is left around it.
 */
export function Photo({ src, w, h, frame, cut }: { src: string; w: number; h: number; /** the frame's width / height */ frame: number; /** no background: it stands on the stage colour */ cut?: boolean }) {
  const fits = cut || Math.abs(w / h / frame - 1) < 0.04;
  return (
    <span className={fits ? "ph-in" : "ph-in is-whole"}>
      <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" />
      {!fits && <img className="ph-bk" src={src} alt="" aria-hidden width={w} height={h} loading="lazy" decoding="async" />}
    </span>
  );
}
