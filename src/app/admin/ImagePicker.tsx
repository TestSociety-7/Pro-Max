"use client";

import { useEffect, useRef, useState } from "react";
import { useFormErrors } from "./AdminForm";
import { uploadProductImage } from "./actions";
import { mediaUrl, MAX_PRODUCT_IMAGES, type ProductImage } from "@/lib/content";
import { IcImage } from "./icons";

/** Shrinks a photo on the phone before it is sent: WebP where the browser can, JPEG otherwise. */
async function shrink(file: File, max: number): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const as = (type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  let blob = await as("image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await as("image/jpeg", 0.86);
  if (!blob) throw new Error("encode");
  return { blob, w, h };
}

/** Shrinks a photo to a large and a small copy and saves both. Throws when it is not a picture. */
export async function sendPhoto(file: File, small: number) {
  const [full, thumb] = await Promise.all([shrink(file, 1400), shrink(file, small)]);
  const fd = new FormData();
  fd.set("full", full.blob, "full");
  fd.set("thumb", thumb.blob, "thumb");
  fd.set("w", String(full.w));
  fd.set("h", String(full.h));
  return uploadProductImage(fd);
}

/** Photos of an added product: add from the phone, pick the main one, remove. */
export function ImagePicker({ initial, simple = false }: { initial: ProductImage[]; /** «إضافة منتج»: small tiles under the big stage, which has its own button for the first photo */ simple?: boolean }) {
  const [images, setImages] = useState<ProductImage[]>(initial);
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const errors = useFormErrors();
  // the live preview next to the form shows the main photo
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pm:images", { detail: images }));
  }, [images]);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setMsg("");
    const list = [...files].slice(0, MAX_PRODUCT_IMAGES - images.length);
    if (files.length > list.length) setMsg(`يمكن إضافة ${MAX_PRODUCT_IMAGES} صور كحد أقصى.`);
    // the first photo shows at once, before it is uploaded
    const now = images.length ? "" : URL.createObjectURL(list[0]);
    const sending = (url: string) => window.dispatchEvent(new CustomEvent("pm:sending", { detail: url }));
    if (now) sending(now);
    for (const file of list) {
      setBusy((b) => b + 1);
      try {
        const r = await sendPhoto(file, 480);
        if (r.ok) setImages((x) => [...x, r.image].slice(0, MAX_PRODUCT_IMAGES));
        else setMsg(r.message);
      } catch {
        setMsg("تعذّر قراءة هذه الصورة. جرّب صورة أخرى.");
      } finally {
        setBusy((b) => b - 1);
        if (now && file === list[0]) sending("");
      }
    }
    if (now) URL.revokeObjectURL(now);
    if (input.current) input.current.value = "";
  };

  const makeMain = (i: number) => setImages((x) => [x[i], ...x.filter((_, k) => k !== i)]);
  const remove = (i: number) => setImages((x) => x.filter((_, k) => k !== i));
  const err = errors.images;

  return (
    <div className={`a-field img-picker${err ? " has-err" : ""}${simple ? ` is-simple${images.length ? "" : " is-empty"}` : ""}`}>
      <label htmlFor="images-input">صور المنتج</label>
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <div className="img-grid">
        {images.map((im, i) => (
          <div key={im.full} className={`img-tile${i === 0 ? " main" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(im.thumb)} alt={`صورة ${i + 1}`} />
            {i === 0 && <span className="img-main-tag">الرئيسية</span>}
            <div className="img-tools">
              {i > 0 ? (
                <button type="button" onClick={() => makeMain(i)}>
                  رئيسية
                </button>
              ) : (
                <span />
              )}
              <button type="button" className="img-del" onClick={() => remove(i)} aria-label={`حذف الصورة ${i + 1}`}>
                ✕
              </button>
            </div>
          </div>
        ))}
        {Array.from({ length: busy }, (_, i) => (
          <div key={`u${i}`} className="img-tile uploading">
            <span className="spinner" aria-hidden /> جارٍ الرفع…
          </div>
        ))}
        {images.length + busy < MAX_PRODUCT_IMAGES && (
          <label className="img-add">
            <IcImage />
            {images.length ? "أضف صورة" : "أضف الصور"}
            <input id="images-input" ref={input} type="file" accept="image/*" multiple onChange={(e) => add(e.target.files)} />
          </label>
        )}
      </div>
      <p className="a-hint">{simple ? "أضف صوراً أخرى إن أردت، تظهر داخل صفحة المنتج." : `الصورة الأولى هي الرئيسية في صفحة المنتج. اختر حتى ${MAX_PRODUCT_IMAGES} صور.`}</p>
      {msg && <p className="a-err">{msg}</p>}
      {err && <p className="a-err">{err}</p>}
    </div>
  );
}
