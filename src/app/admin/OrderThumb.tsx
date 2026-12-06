/* eslint-disable @next/next/no-img-element */
import type { OrderPic } from "@/lib/stock";

/** The order's product on a small glowing pedestal (warehouse, delivery, driver cards). */
export function OrderThumb({ pics }: { pics?: OrderPic[] }) {
  const list = pics?.length ? pics : [{ src: "/product/cut-black-700.webp", cut: true }];
  return (
    <span className={`othumb${list.length > 1 ? " is-duo" : ""}`} aria-hidden>
      <span className="ot-glow" />
      {list.map((p, i) => (
        <img key={p.src + i} src={p.src} alt="" loading="lazy" decoding="async" className={`ot-pic ot-pic-${i}${p.cut ? "" : " is-photo"}`} />
      ))}
    </span>
  );
}
