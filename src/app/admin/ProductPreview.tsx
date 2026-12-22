"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";

type View = { name: string; price: number; was: number; incl: boolean; badge: string; img: string; cut: boolean };
const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", ".")) || 0;

/** The product's card exactly as customers see it, updated while the admin types. */
export function ProductPreview({ initial }: { initial: View }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const read = () => {
      const fd = new FormData(form);
      setV((x) => ({ ...x, name: String(fd.get("name") ?? ""), price: num(fd.get("price")), was: num(fd.get("compareAtPrice")), badge: String(fd.get("badge") ?? "").trim(), incl: !fd.has("price") || fd.get("includesDelivery") === "on" || !form.querySelector('[name="includesDelivery"]') }));
    };
    const pics = (e: Event) => {
      const d = (e as CustomEvent<{ src: string; cut: boolean; busy: boolean }>).detail;
      setV((x) => ({ ...x, img: d.src, cut: d.cut }));
      setBusy(d.busy);
    };
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    window.addEventListener("pm:stage", pics);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("change", read);
      window.removeEventListener("pm:stage", pics);
    };
  }, []);
  const off = v.was > v.price && v.price > 0 ? Math.round((1 - v.price / v.was) * 100) : 0;
  return (
    <div ref={ref} className="pv" aria-label="معاينة في المتجر">
      <p className="pv-label">هكذا يظهر للزبون</p>
      <div className="pv-card">
        <span className={`st${v.cut || !v.img ? "" : " is-photo"}`}>
          {v.img ? <img src={v.img} alt="" /> : <span className="cp-wait">أضف صورة المنتج</span>}
          {busy && <span className="spinner" aria-hidden />}
        </span>
        {(off > 0 || v.badge) && <span className="pv-badge">{off ? <>خصم <bdi dir="ltr">{off}%</bdi></> : v.badge}</span>}
        <strong>{v.name.trim() || "اسم المنتج"}</strong>
        <span className="pv-price">
          <bdi>{v.price > 0 ? `${v.price} ₪` : "السعر"}</bdi>
          {off > 0 && (
            <s>
              <bdi>{v.was} ₪</bdi>
            </s>
          )}
        </span>
        <small>{v.incl ? "شامل التوصيل" : "\u00a0"}</small>
        <span className="pv-btn">أضف للسلة</span>
      </div>
    </div>
  );
}
