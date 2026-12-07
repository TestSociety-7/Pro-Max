"use client";

import { useEffect, useRef, useState } from "react";
import { mediaUrl, type ProductImage } from "@/lib/content";

/** How the product will look in the store, updated while the owner types. */
export function ProductPreview({ initial }: { initial: { name: string; price: number; incl: boolean; img: string } }) {
  const [v, setV] = useState(initial);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const fd = new FormData(form);
      setV((x) => ({ ...x, name: String(fd.get("name") ?? ""), price: Number(String(fd.get("price") ?? "").replace(",", ".")) || 0, incl: fd.get("includesDelivery") === "on" }));
    };
    const pics = (e: Event) => {
      const list = (e as CustomEvent<ProductImage[]>).detail;
      setV((x) => ({ ...x, img: list[0] ? mediaUrl(list[0].thumb) : "" }));
    };
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    window.addEventListener("pm:images", pics);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("change", read);
      window.removeEventListener("pm:images", pics);
    };
  }, []);
  return (
    <div ref={ref} className="pp-wrap" aria-label="معاينة في المتجر">
      <p className="pp-label">هكذا يظهر في المتجر</p>
      <div className="pp-card">
        <span className="pp-pic">
          {v.img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.img} alt="" />
          ) : (
            <span className="pp-empty">أضف صورة</span>
          )}
        </span>
        <strong className="pp-name">{v.name.trim() || "اسم المنتج"}</strong>
        <span className="pp-price">{v.price > 0 ? `${v.price} ₪` : "السعر"}</span>
        {v.incl && <small className="pp-note">شامل التوصيل</small>}
        <span className="pp-btn">أضف للسلة</span>
      </div>
    </div>
  );
}
