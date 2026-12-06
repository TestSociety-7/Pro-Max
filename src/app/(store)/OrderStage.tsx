/* eslint-disable @next/next/no-img-element */
// The order's product floating over a glowing 3D pedestal (store side: «طلباتي», tracking, welcome).
export type StagePic = { src: string; cut: boolean };

export function OrderStage({ pics, size = "md", live = false }: { pics: StagePic[]; size?: "sm" | "md" | "lg"; live?: boolean }) {
  const list = pics.length ? pics : [{ src: "/product/cut-black-700.webp", cut: true }];
  return (
    <span className={`ostage ostage-${size}${live ? " is-live" : ""}${list.length > 1 ? " is-duo" : ""}`} aria-hidden>
      <span className="os-halo" />
      <span className="os-ring" />
      <span className="os-floor" />
      {list.map((p, i) => (
        <img key={p.src + i} src={p.src} alt="" loading="lazy" decoding="async" className={`os-pic${p.cut ? "" : " is-photo"} os-pic-${i}`} />
      ))}
      {live && <span className="os-spark" />}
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
