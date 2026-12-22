"use client";
/* eslint-disable @next/next/no-img-element */
// «صورة العرض»: the photo that stands on the store's stage, in the banner, the cards and the
// product page (person 2026-12-22). The background comes off by itself on the admin's own phone,
// so a new product looks like the rest without a designer or a programmer.

import { useEffect, useRef, useState } from "react";
import { uploadProductImage } from "./actions";
import { cropTo, ProductFrame, type Frame } from "./ProductFrame";
import { mediaUrl, type ProductImage, type ProductPic } from "@/lib/content";

type Made = { url: string; blob: Blob; w: number; h: number; image?: ProductImage };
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
  return { made: { url: URL.createObjectURL(blob), blob, w: r.w, h: r.h }, good: r.good, frame: r.frame };
}

export function CutPicker({ initial, first, shipped }: { initial: ProductImage | null; /** the product's main photo now */ first: ProductImage | null; /** the photo a main product already has */ shipped?: ProductPic }) {
  const [made, setMade] = useState<Made | null>(initial ? { url: mediaUrl(initial.full), blob: new Blob(), w: initial.w, h: initial.h, image: initial } : null);
  const [use, setUse] = useState<"cut" | "photo">(initial ? "cut" : "photo");
  const [main, setMain] = useState<ProductImage | null>(first);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [warn, setWarn] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(first?.full ?? "");
  const run = useRef(0);
  // the photo behind the current cut-out, and where the product seems to stand in it
  const last = useRef<{ blob: Blob; frame: Frame } | null>(null);
  const [framing, setFraming] = useState<{ url: string; blob: Blob; frame: Frame } | null>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  const upload = async (m: Made): Promise<Made | null> => {
    if (m.image) return m;
    const fd = new FormData();
    fd.set("full", m.blob, "cut");
    fd.set("w", String(m.w));
    fd.set("h", String(m.h));
    const r = await uploadProductImage(fd);
    if (!r.ok) {
      setMsg(r.message);
      return null;
    }
    return { ...m, image: r.image };
  };

  const work = async (source: () => Promise<Blob>, forced: boolean, framed = false) => {
    const mine = ++run.current;
    setBusy(true);
    setMsg("");
    setWarn("");
    try {
      const blob = await source();
      const { made: m, good, frame } = await make(blob);
      if (mine !== run.current) return;
      if (!framed) last.current = { blob, frame: frame ?? [0.15, 0.1, 0.85, 0.9] };
      if (good || forced) {
        const up = await upload(m);
        if (mine !== run.current) return;
        setMade(up ?? m);
        setUse(up ? "cut" : "photo");
        if (!good && !framed) setWarn("تأكد من الصورة: قد يكون فيها أكثر من المنتج. اضغط «حدد المنتج في الصورة» ليبقى المنتج وحده.");
      } else {
        setMade(m);
        setUse("photo");
        setWarn("في الصورة أشياء غير المنتج. اضغط «حدد المنتج في الصورة» ليظهر وحده مثل بقية المنتجات.");
      }
    } catch {
      if (mine !== run.current) return;
      setMade(null);
      setUse("photo");
      setMsg("تعذّرت إزالة الخلفية على هذا الجهاز. ستظهر الصورة الأصلية داخل إطار بنفس الخلفية.");
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  const fromMain = (im: ProductImage, forced: boolean) => work(() => fetch(mediaUrl(im.full)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("photo")))), forced);

  const openFrame = async () => {
    if (!last.current && main) {
      const blob = await fetch(mediaUrl(main.full)).then((r) => (r.ok ? r.blob() : null), () => null);
      if (blob) last.current = { blob, frame: [0.15, 0.1, 0.85, 0.9] };
    }
    const l = last.current;
    if (!l) return setMsg("تعذّر فتح الصورة. حاول مرة أخرى.");
    setFraming({ ...l, url: URL.createObjectURL(l.blob) });
  };
  const closeFrame = () => {
    if (framing) URL.revokeObjectURL(framing.url);
    setFraming(null);
  };

  // a new main photo gets its background removed by itself
  useEffect(() => {
    const on = (e: Event) => {
      const im = (e as CustomEvent<ProductImage[]>).detail[0] ?? null;
      setMain(im);
      const same = seen.current === (im?.full ?? "");
      seen.current = im?.full ?? "";
      if (same) return;
      last.current = null;
      if (!im) {
        run.current++;
        setBusy(false);
        if (shipped) return;
        setMade(null);
        setUse("photo");
        return;
      }
      if (shipped) return;
      fromMain(im, false);
    };
    window.addEventListener("pm:images", on);
    return () => window.removeEventListener("pm:images", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // saving waits for the photo that is being prepared
  useEffect(() => {
    const form = box.current?.closest("form");
    const on = (e: Event) => {
      if (!busyRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      setMsg("لحظة، نجهّز صورة العرض. احفظ بعد ثوانٍ.");
      box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    form?.addEventListener("submit", on, true);
    return () => form?.removeEventListener("submit", on, true);
  }, []);

  const photo = shipped?.src || (main ? mediaUrl(main.thumb) : "");
  const cutOn = use === "cut" && !!made?.image;
  // the live preview shows the same choice
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pm:stage", { detail: { src: cutOn ? made!.url : photo, cut: cutOn || !!shipped, busy } }));
  }, [cutOn, made, photo, busy, shipped]);

  return (
    <div ref={box} className="cp" hidden={!photo && !made && !busy}>
      <input type="hidden" name="cut" value={JSON.stringify(cutOn ? [made!.image] : [])} />
      <div className="cp-head">
        <strong>صورة العرض في المتجر</strong>
        <p className="a-hint">هذه التي تقف على الخلفية البرتقالية في الرئيسية وصفحة المنتج.</p>
      </div>
      <div className="cp-two" role="radiogroup" aria-label="صورة العرض">
        <button
          type="button"
          role="radio"
          aria-checked={cutOn}
          disabled={busy || !made}
          onClick={async () => {
            if (!made) return;
            if (made.image) return setUse("cut");
            setBusy(true);
            const up = await upload(made).catch(() => null);
            setBusy(false);
            if (up) {
              setMade(up);
              setUse("cut");
            }
          }}
        >
          <span className="st">
            {busy ? (
              <span className="cp-wait">
                <span className="spinner" aria-hidden /> نزيل الخلفية…
              </span>
            ) : made ? (
              <img src={made.url} alt="" />
            ) : (
              <span className="cp-wait">غير جاهزة</span>
            )}
          </span>
          بدون خلفية
        </button>
        <button type="button" role="radio" aria-checked={!cutOn} disabled={busy} onClick={() => setUse("photo")}>
          <span className={`st${shipped ? "" : " is-photo"}`}>{photo && <img src={photo} alt="" />}</span>
          {shipped ? "الصورة الحالية" : "الصورة كما هي"}
        </button>
      </div>
      <div className="cp-tools">
        {(main || made) && !(shipped && !main) && (
          <button type="button" className={`a-btn${warn ? " a-btn-primary" : ""}`} disabled={busy} onClick={openFrame}>
            حدد المنتج في الصورة
          </button>
        )}
        {main && (
          <button type="button" className="a-btn" disabled={busy} onClick={() => fromMain(main, true)}>
            أزل خلفية الصورة الرئيسية
          </button>
        )}
        <label className={`a-btn${busy ? " is-off" : ""}`}>
          صورة أخرى للعرض
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) work(async () => f, true);
            }}
          />
        </label>
      </div>
      <p className="cp-warn" role="status">
        {warn}
      </p>
      {framing && (
        <ProductFrame
          src={framing.url}
          start={framing.frame}
          onClose={closeFrame}
          onDone={(f) => {
            const { blob } = framing;
            last.current = { blob, frame: f };
            closeFrame();
            work(() => cropTo(blob, f), true, true);
          }}
        />
      )}
      {msg && (
        <p className="a-err" role="alert">
          {msg}
        </p>
      )}
    </div>
  );
}
