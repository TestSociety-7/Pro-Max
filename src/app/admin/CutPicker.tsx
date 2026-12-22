"use client";
/* eslint-disable @next/next/no-img-element */
// The product's main picture in the form, as the store shows it (person 2026-12-22). The photo is used
// as it is; one optional button takes its background off on the admin's own device.

import { useEffect, useRef, useState } from "react";
import { uploadProductImage } from "./actions";
import { IcImage } from "./icons";
import { cropTo, ProductFrame, type Frame } from "./ProductFrame";
import { mediaUrl, type ProductImage } from "@/lib/content";

type Made = { blob: Blob; w: number; h: number };
type Reply = { id: number; w: number; h: number; data: ArrayBuffer; good: boolean; frame?: Frame; error?: string };

let worker: Worker | null = null;
let seq = 0;
/** Runs in the background, so the page stays smooth; the files load once, on first use. */
function removeBackground(px: ImageData): Promise<Reply> {
  worker ??= new Worker("/cutout/v1/worker.js?v=4");
  const w = worker;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const end = (fn: () => void) => {
      clearTimeout(t);
      w.removeEventListener("message", on);
      w.removeEventListener("error", bad);
      fn();
    };
    const on = (e: MessageEvent<Reply>) => e.data.id === id && end(() => (e.data.error ? reject(new Error(e.data.error)) : resolve(e.data)));
    const bad = () =>
      end(() => {
        worker = null;
        reject(new Error("worker"));
      });
    const t = setTimeout(() => {
      w.terminate();
      bad();
    }, 60_000);
    w.addEventListener("message", on);
    w.addEventListener("error", bad);
    w.postMessage({ id, w: px.width, h: px.height, data: px.data.buffer }, [px.data.buffer]);
  });
}

/** A photo that already has no background is only trimmed. */
function trimClear(px: ImageData): Reply | null {
  const { width: w, height: h, data } = px;
  const clear = (x: number, y: number) => data[(y * w + x) * 4 + 3] < 12;
  if ([clear(0, 0), clear(w - 1, 0), clear(0, h - 1), clear(w - 1, h - 1)].filter(Boolean).length < 3) return null;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 40) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < x0) return null;
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) out.set(data.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
  return { id: 0, w: cw, h: ch, data: out.buffer, good: true };
}

async function make(src: Blob): Promise<{ made: Made; good: boolean; frame?: Frame }> {
  const bmp = await createImageBitmap(src);
  const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const px = ctx.getImageData(0, 0, c.width, c.height);
  const r = trimClear(px) ?? (await removeBackground(px));
  c.width = r.w;
  c.height = r.h;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(r.data), r.w, r.h), 0, 0);
  const as = (type: string) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.9));
  let blob = await as("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await as("image/png");
  if (!blob) throw new Error("encode");
  return { made: { blob, w: r.w, h: r.h }, good: r.good, frame: r.frame };
}

export function CutPicker({ initial, first }: { initial: ProductImage | null; /** the product's main photo now */ first: ProductImage | null }) {
  const [cut, setCut] = useState<ProductImage | null>(initial);
  const [main, setMain] = useState<ProductImage | null>(first);
  const [sending, setSending] = useState(""); // the photo just chosen, shown while it uploads
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [warn, setWarn] = useState("");
  const seen = useRef(first?.full ?? "");
  const run = useRef(0);
  // the main photo, and where the product seems to stand in it
  const last = useRef<{ blob: Blob; frame: Frame } | null>(null);
  const [framing, setFraming] = useState<{ url: string; blob: Blob; frame: Frame } | null>(null);

  const photo = async () => {
    if (!last.current && main) {
      const r = await fetch(mediaUrl(main.full));
      if (!r.ok) throw new Error("photo");
      last.current = { blob: await r.blob(), frame: [0.15, 0.1, 0.85, 0.9] };
    }
    return last.current!;
  };

  const work = async (framed?: Frame) => {
    const mine = ++run.current;
    setBusy(true);
    setMsg("");
    setWarn("");
    try {
      const l = await photo();
      if (framed) l.frame = framed;
      const { made, good, frame } = await make(framed ? await cropTo(l.blob, framed) : l.blob);
      if (mine !== run.current) return;
      if (!framed && frame) l.frame = frame;
      const fd = new FormData();
      fd.set("full", made.blob, "cut");
      fd.set("w", String(made.w));
      fd.set("h", String(made.h));
      const r = await uploadProductImage(fd);
      if (mine !== run.current) return;
      if (!r.ok) return setMsg(r.message);
      setCut(r.image);
      if (!good && !framed) setWarn("في الصورة أشياء غير المنتج. حدد المنتج ليبقى وحده، أو أرجع الصورة كما كانت.");
    } catch {
      if (mine === run.current) setMsg("تعذّرت إزالة الخلفية على هذا الجهاز. الصورة تبقى كما هي.");
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  const openFrame = async () => {
    try {
      const l = await photo();
      setFraming({ ...l, url: URL.createObjectURL(l.blob) });
    } catch {
      setMsg("تعذّر فتح الصورة. حاول مرة أخرى.");
    }
  };
  const closeFrame = () => {
    if (framing) URL.revokeObjectURL(framing.url);
    setFraming(null);
  };

  // another main photo: start again from the photo itself
  useEffect(() => {
    const on = (e: Event) => {
      const im = (e as CustomEvent<ProductImage[]>).detail[0] ?? null;
      setMain(im);
      if (seen.current === (im?.full ?? "")) return;
      seen.current = im?.full ?? "";
      last.current = null;
      run.current++;
      setBusy(false);
      setCut(null);
      setWarn("");
      setMsg("");
    };
    const send = (e: Event) => setSending((e as CustomEvent<string>).detail);
    window.addEventListener("pm:images", on);
    window.addEventListener("pm:sending", send);
    return () => {
      window.removeEventListener("pm:images", on);
      window.removeEventListener("pm:sending", send);
    };
  }, []);

  const wait = busy || !!sending;
  const shown = cut ? mediaUrl(cut.full) : main ? mediaUrl(main.full) : sending;
  // the publish button waits for the photo
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pm:stage", { detail: { src: shown, busy: wait } }));
  }, [shown, wait]);

  return (
    <div className="ap-photo">
      <input type="hidden" name="cut" value={JSON.stringify(cut ? [cut] : [])} />
      <div className={`st ap-stage${cut || !shown ? "" : " is-photo"}${wait ? " is-busy" : ""}`}>
        {shown ? (
          <img key={cut ? "cut" : "photo"} src={shown} alt="صورة المنتج كما تظهر في المتجر" />
        ) : (
          <label htmlFor="images-input" className="ap-pick">
            <span>
              <IcImage />
            </span>
            <strong>أضف صورة المنتج</strong>
            <small>صوّره الآن أو اختر من صورك</small>
          </label>
        )}
        {wait && (
          <p className="ap-wait" role="status">
            <span className="spinner" aria-hidden /> {busy ? "نزيل الخلفية…" : "نرفع الصورة…"}
          </p>
        )}
      </div>
      {main && !wait && (
        <div className="ap-tools">
          {warn && <p className="cp-warn">{warn}</p>}
          {cut ? (
            <>
              <button type="button" className="a-btn" onClick={() => { setCut(null); setWarn(""); }}>
                أرجع الخلفية
              </button>
              <button type="button" className={`a-btn${warn ? " a-btn-primary" : ""}`} onClick={openFrame}>
                حدد المنتج في الصورة
              </button>
            </>
          ) : (
            <button type="button" className="a-btn" onClick={() => work()}>
              أزل الخلفية (اختياري)
            </button>
          )}
        </div>
      )}
      {msg && (
        <p className="a-err" role="alert">
          {msg}
        </p>
      )}
      {framing && (
        <ProductFrame
          src={framing.url}
          start={framing.frame}
          onClose={closeFrame}
          onDone={(f) => {
            closeFrame();
            work(f);
          }}
        />
      )}
    </div>
  );
}
