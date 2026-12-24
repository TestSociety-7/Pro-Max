"use server";
// One-tap changes from the products board (person 2026-12-22): show / hide, in stock / sold out,
// price, category, banner and order, for every product including the salad maker and the rack.

import { revalidatePath } from "next/cache";
import { actorOf, requirePerm } from "@/lib/auth";
import { builtIn, getAdminTexts } from "@/lib/i18n/server";
import { audit } from "@/lib/ops";
import { deleteMedia, getCustomProducts, getDiscounts, getHolidays, getProduct, getRack, getShelf, saveCustomProducts, saveDiscounts, saveHolidays, saveProduct, saveRack, saveShelf, writeContent } from "@/lib/db";
import { cleanShelf, oldPrice, salePrice, type Category, type Discounts, type ProductImage, type Promo } from "@/lib/content";
import { HOLIDAY_NAME, isHoliday, type HolidayKind, type Holidays } from "@/lib/holiday";
import { seasonEnd } from "@/lib/season";
import { leftText } from "./fmt";

export type ProductPatch = { shown?: boolean; available?: boolean; price?: number; cat?: string; banner?: boolean };
export type BoardResult = { ok: boolean; message?: string };

const FAIL: BoardResult = { ok: false, message: "تعذّر الحفظ. تأكد من الإنترنت وحاول مرة أخرى." };

export async function patchProduct(key: string, patch: ProductPatch): Promise<BoardResult> {
  const me = await requirePerm("products.manage");
  try {
    if (typeof key !== "string" || !patch || typeof patch !== "object") return FAIL;
    const edit: { enabled?: boolean; availability?: "in_stock" | "sold_out"; price?: number } = {};
    const notes: string[] = [];
    if (typeof patch.shown === "boolean") {
      edit.enabled = patch.shown;
      notes.push(patch.shown ? "إظهار" : "إخفاء");
    }
    if (typeof patch.available === "boolean") {
      edit.availability = patch.available ? "in_stock" : "sold_out";
      notes.push(patch.available ? "متوفر" : "نفدت الكمية");
    }
    if (patch.price !== undefined) {
      const n = Math.round(Number(patch.price) * 100) / 100;
      if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return { ok: false, message: "اكتب سعراً صحيحاً أكبر من صفر." };
      edit.price = n;
      notes.push(`السعر ${n}`);
    }
    // an old price that is no longer higher than the new one is dropped, never shown wrong
    const withPrice = <T extends { price: number; compareAtPrice?: number }>(p: T): T => ({ ...p, ...edit, ...(edit.price ? { compareAtPrice: oldPrice(p.compareAtPrice, edit.price) } : {}) });
    let name = "";
    if (key === "salad") {
      const p = await getProduct();
      name = p.name;
      if (notes.length) await saveProduct(withPrice(p));
    } else if (key === "rack") {
      const p = await getRack();
      name = p.name;
      if (notes.length) await saveRack(withPrice(p));
    } else {
      const list = await getCustomProducts();
      const p = list.find((x) => x.id === key);
      if (!p) return { ok: false, message: "هذا المنتج لم يعد موجوداً. حدّث الصفحة." };
      name = p.name;
      if (notes.length) await saveCustomProducts(list.map((x) => (x.id === key ? withPrice(x) : x)));
    }
    if (typeof patch.cat === "string" || typeof patch.banner === "boolean") {
      const shelf = await getShelf();
      if (typeof patch.cat === "string") {
        shelf.cat[key] = patch.cat;
        notes.push(`القسم: ${shelf.cats.find((c) => c.id === patch.cat)?.name ?? "بدون"}`);
      }
      if (typeof patch.banner === "boolean") {
        shelf.noBanner = shelf.noBanner.filter((k) => k !== key);
        if (!patch.banner) shelf.noBanner.push(key);
        notes.push(patch.banner ? "في البانر" : "خارج البانر");
      }
      await saveShelf(shelf);
    }
    if (!notes.length) return FAIL;
    await audit(await actorOf(me), "product.save", name, notes.join(" · "));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("patchProduct", err);
    return FAIL;
  }
}

const MAX_SALE_HOURS = 24 * 60;

/** «تخفيض سريع»: the chosen products cost `percent` less for `hours`; then the normal price is back by itself. */
export async function startDiscount(keys: string[], percent: number, hours: number): Promise<BoardResult & { sales?: Discounts }> {
  const me = await requirePerm("products.manage");
  try {
    if (!Array.isArray(keys) || !keys.length) return { ok: false, message: "اختر منتجاً واحداً على الأقل." };
    if (!Number.isInteger(percent) || percent < 1 || percent > 90) return { ok: false, message: "اكتب نسبة من 1 إلى 90." };
    if (!Number.isInteger(hours) || hours < 1 || hours > MAX_SALE_HOURS) return { ok: false, message: "اختر مدة من ساعة حتى 60 يوماً." };
    const [salad, rack, extras, saved] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getDiscounts()]);
    const all = new Map<string, { name: string; price: number }>([["salad", salad], ["rack", rack], ...extras.map((x) => [x.id, x] as const)]);
    const chosen = [...new Set(keys)].flatMap((k) => (all.get(k)?.price ? [{ key: k, ...all.get(k)! }] : []));
    if (!chosen.length) return { ok: false, message: "المنتجات المختارة بدون سعر." };
    const now = Date.now();
    const next = Object.fromEntries(Object.entries(saved).filter(([, d]) => d.endsAt > now)); // finished ones are dropped here
    for (const p of chosen) next[p.key] = { price: salePrice(p.price, percent), endsAt: now + hours * 3_600_000 };
    await saveDiscounts(next);
    await audit(await actorOf(me), "discount.start", chosen.map((p) => p.name).join("، ").slice(0, 120), `${percent}% · ${leftText(hours * 3_600_000)}`);
    revalidatePath("/", "layout");
    return { ok: true, sales: next };
  } catch (err) {
    console.error("startDiscount", err);
    return FAIL;
  }
}

/** Ends a discount now: the normal price is back at once. */
export async function stopDiscount(key: string): Promise<BoardResult & { sales?: Discounts }> {
  const me = await requirePerm("products.manage");
  try {
    const next = await getDiscounts();
    if (typeof key !== "string" || !Object.hasOwn(next, key)) return { ok: true, sales: next };
    delete next[key];
    await saveDiscounts(next);
    await audit(await actorOf(me), "discount.stop", key);
    revalidatePath("/", "layout");
    return { ok: true, sales: next };
  } catch (err) {
    console.error("stopDiscount", err);
    return FAIL;
  }
}

/** «عروض الأعياد»: the holiday's prices, and whether customers get them. It ends by itself after the holiday. */
export async function saveHoliday(kind: HolidayKind, prices: Record<string, number>, on: boolean): Promise<BoardResult & { holidays?: Holidays }> {
  const me = await requirePerm("products.manage"); // the developer and the owner
  try {
    if (!isHoliday(kind) || !prices || typeof prices !== "object") return FAIL;
    const [salad, rack, extras, saved] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getHolidays()]);
    const clean: Record<string, number> = {};
    for (const p of [{ key: "salad", name: salad.name, price: salad.price }, { key: "rack", name: rack.name, price: rack.price }, ...extras.map((x) => ({ key: x.id, name: x.name, price: x.price }))]) {
      if (!Object.hasOwn(prices, p.key)) continue;
      const n = Math.round(Number(prices[p.key]) * 100) / 100;
      if (!(n > 0 && n < p.price)) return { ok: false, message: `سعر العيد لـ«${p.name}» يجب أن يكون أقل من ${p.price} ₪.` };
      clean[p.key] = n;
    }
    const count = Object.keys(clean).length;
    if (on && !count) return { ok: false, message: "اختر منتجاً واحداً على الأقل." };
    const next: Holidays = { ...saved, [kind]: { until: on ? seasonEnd(kind) : 0, prices: clean } };
    await saveHolidays(next);
    await audit(await actorOf(me), "holiday.save", HOLIDAY_NAME[kind], `${on ? "مفعّل" : "متوقف"} · ${count} منتجات`);
    revalidatePath("/", "layout");
    return { ok: true, holidays: next };
  } catch (err) {
    console.error("saveHoliday", err);
    return FAIL;
  }
}

/** The order of the products, the same everywhere in the store. */
export async function saveProductOrder(keys: string[]): Promise<BoardResult> {
  const me = await requirePerm("products.manage");
  try {
    if (!Array.isArray(keys)) return FAIL;
    const shelf = await getShelf();
    await saveShelf({ ...shelf, order: keys });
    await audit(await actorOf(me), "product.save", "ترتيب المنتجات");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("saveProductOrder", err);
    return FAIL;
  }
}

/** Add, rename, reorder or remove the store's categories. */
export async function saveCategories(cats: Category[]): Promise<BoardResult & { cats?: Category[] }> {
  const me = await requirePerm("products.manage");
  try {
    if (!Array.isArray(cats)) return FAIL;
    const shelf = await getShelf();
    const next = cleanShelf({ ...shelf, cats });
    await saveShelf(next);
    await audit(await actorOf(me), "product.save", "الأقسام", next.cats.map((c) => c.name).join("، "));
    revalidatePath("/", "layout");
    return { ok: true, cats: next.cats };
  } catch (err) {
    console.error("saveCategories", err);
    return FAIL;
  }
}

/** The big banner at the top of the home page: hidden or not, its order, and one product's words or photo. */
export type BannerPatch = { off?: boolean; order?: string[]; key?: string; phrase?: string; /** null = back to the product's own photo */ img?: ProductImage | null };
export async function saveBanner(patch: BannerPatch): Promise<BoardResult> {
  const me = await requirePerm("products.manage");
  try {
    if (!patch || typeof patch !== "object") return FAIL;
    const shelf = await getShelf();
    const key = typeof patch.key === "string" ? patch.key : "";
    const old = Object.hasOwn(shelf.banner.img, key) ? shelf.banner.img[key] : null;
    const notes: string[] = [];
    if (typeof patch.off === "boolean") {
      shelf.banner.off = patch.off;
      notes.push(patch.off ? "إخفاء" : "إظهار");
    }
    if (Array.isArray(patch.order)) {
      shelf.banner.order = patch.order;
      notes.push("الترتيب");
    }
    if (key && typeof patch.phrase === "string") {
      shelf.phrase[key] = patch.phrase;
      notes.push(`الكلام: ${patch.phrase.trim().slice(0, 24) || "الأصلي"}`);
    }
    if (key && patch.img !== undefined) {
      if (patch.img) shelf.banner.img[key] = patch.img;
      else delete shelf.banner.img[key];
      notes.push(patch.img ? "صورة جديدة" : "الصورة الأصلية");
    }
    if (!notes.length) return FAIL;
    const next = cleanShelf(shelf);
    if (patch.img && !next.banner.img[key]) return FAIL;
    await saveShelf(next);
    if (old && patch.img !== undefined && old.full !== patch.img?.full) await deleteMedia([old.full, old.thumb]).catch(() => {});
    await audit(await actorOf(me), "product.save", key ? `البانر الكبير: ${key}` : "البانر الكبير", notes.join(" · "));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("saveBanner", err);
    return FAIL;
  }
}

/** The wide picture between the categories and the products. */
export async function savePromo(promo: Promo): Promise<BoardResult> {
  const me = await requirePerm("products.manage");
  try {
    const shelf = await getShelf();
    const old = shelf.promo.img;
    const next = cleanShelf({ ...shelf, promo });
    if (next.promo.on && !next.promo.img) return { ok: false, message: "أضف صورة للبانر أولاً." };
    await saveShelf(next);
    const gone = old ? [old.full, old.thumb].filter((x) => !x.startsWith("/") && x !== next.promo.img?.full && x !== next.promo.img?.thumb) : [];
    if (gone.length) await deleteMedia(gone).catch(() => {});
    await audit(await actorOf(me), "product.save", "البانر الصغير", next.promo.on ? next.promo.title : "إخفاء");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("savePromo", err);
    return FAIL;
  }
}

/** One text of the store in Hebrew or English (Admin → الترجمة). Empty = back to the built-in translation. */
export async function saveTranslation(text: string, lang: "he" | "en", value: string): Promise<BoardResult> {
  const me = await requirePerm("products.manage");
  try {
    if (typeof text !== "string" || typeof value !== "string" || (lang !== "he" && lang !== "en")) return FAIL;
    const key = text.trim();
    const v = value.trim();
    if (!key || key.length > 6000 || v.length > 6000) return { ok: false, message: "النص طويل جداً." };
    const all = await getAdminTexts();
    const row = { ...(Object.hasOwn(all, key) ? all[key] : {}), [lang]: v && v !== builtIn(lang, key) ? v : undefined };
    const next = { ...all, [key]: row };
    if (!row.he && !row.en) delete next[key];
    await writeContent("i18n", next);
    await audit(await actorOf(me), "translation.save", lang === "he" ? "عبراني" : "إنجليزي", key.slice(0, 120));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    console.error("saveTranslation", err);
    return FAIL;
  }
}
