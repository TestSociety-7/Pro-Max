/* eslint-disable @next/next/no-img-element */
// The photos of the order's products (store side: «طلباتي», tracking, welcome).
export type StagePic = { src: string; cut: boolean };

export function OrderStage({ pics, size = "md", live = false }: { pics: StagePic[]; size?: "sm" | "md" | "lg"; live?: boolean }) {
  const list = pics.length ? pics : [{ src: "/product/black-480.webp", cut: false }];
  return (
    <span className={`ostage ostage-${size}${live ? " is-live" : ""}${list.length > 1 ? " is-duo" : ""}`} aria-hidden>
      {list.map((p, i) => (
        <img key={p.src + i} src={p.src} alt="" loading="lazy" decoding="async" className={`os-pic${p.cut ? "" : " is-photo"} os-pic-${i}`} />
      ))}
    </span>
  );
}

/** Five tiny segments that fill up as the order moves (new → delivered). */
export function MiniProgress({ step, status }: { step: number; status: string }) {
  return (
    <span className={`mprog mp-${status}`} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={i < step ? "on" : i === step ? "now" : ""} />
      ))}
    </span>
  );
}
