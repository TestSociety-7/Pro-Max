"use client";
// «البانر الصغير» between the categories and the products (person 2026-12-22): the admin sees it as
// the customer does, taps it to change the photo, and picks what it opens.

import { useState } from "react";
import { mediaUrl, type Category, type Promo } from "@/lib/content";
import { sendPhoto } from "./ImagePicker";
import { savePromo } from "./product-actions";

export function PromoEditor({ promo, products, cats }: { promo: Promo; products: { key: string; name: string }[]; cats: Category[] }) {
  const [v, setV] = useState(promo);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (x: Partial<Promo>) => {
    setMsg(null);
    setV((o) => ({ ...o, ...x }));
  };
  const save = async (next: Promo) => {
    setBusy("نحفظ…");
    const r = await savePromo(next).catch(() => ({ ok: false, message: "تعذّر الحفظ. تأكد من الإنترنت وحاول مرة أخرى." }));
    setBusy("");
    setMsg({ ok: r.ok, text: r.ok ? (next.on ? "تم الحفظ، والبانر يظهر الآن في المتجر." : "تم إخفاء البانر.") : (r.message ?? "تعذّر الحفظ.") });
    return r.ok;
  };
  const photo = async (file?: File) => {
    if (!file) return;
    setBusy("نرفع الصورة…");
    setMsg(null);
    try {
      const r = await sendPhoto(file, 720);
      if (r.ok) set({ img: r.image });
      else setMsg({ ok: false, text: r.message });
    } catch {
      setMsg({ ok: false, text: "تعذّر قراءة هذه الصورة. جرّب صورة أخرى." });
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="card pr" aria-labelledby="pr-title">
      <h2 id="pr-title">البانر الصغير فوق المنتجات</h2>
      <label className="switch">
        <input
          type="checkbox"
          checked={v.on}
          disabled={!!busy}
          onChange={async (e) => {
            const next = { ...v, on: e.target.checked };
            setV(next);
            if (!(await save(next))) setV({ ...next, on: !next.on });
          }}
        />
        <span aria-hidden />
        ظاهر في الصفحة الرئيسية
      </label>
      {v.on && (
        <>
          <label className="pr-pic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {v.img && <img src={mediaUrl(v.img.full)} alt="" />}
            <em>{v.img ? "غيّر الصورة" : "أضف صورة"}</em>
            <span>
              <strong>{v.title}</strong>
              <small>{v.line}</small>
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={!!busy}
              onChange={(e) => {
                photo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="grid-3">
            <div className="a-field">
              <label htmlFor="pr-t">العنوان</label>
              <input id="pr-t" value={v.title} maxLength={40} onChange={(e) => set({ title: e.target.value })} dir="auto" />
            </div>
            <div className="a-field">
              <label htmlFor="pr-l">سطر تحته (اختياري)</label>
              <input id="pr-l" value={v.line} maxLength={90} onChange={(e) => set({ line: e.target.value })} dir="auto" />
            </div>
            <div className="a-field">
              <label htmlFor="pr-to">عند الضغط يفتح</label>
              <select id="pr-to" value={v.to} onChange={(e) => set({ to: e.target.value })}>
                <option value="">كل المنتجات</option>
                {cats.map((c) => (
                  <option key={c.id} value={`cat:${c.id}`}>
                    قسم {c.name}
                  </option>
                ))}
                {products.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button type="button" className="a-btn a-btn-primary" disabled={!!busy} onClick={() => save(v)}>
            {busy || "احفظ البانر"}
          </button>
        </>
      )}
      {msg && (
        <p className={msg.ok ? "a-msg a-msg-ok" : "a-msg a-msg-err"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
