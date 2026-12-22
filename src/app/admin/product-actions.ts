"use server";
// One-tap changes from the products board (person 2026-12-22): show / hide, in stock / sold out,
// price, category, banner and order, for every product including the salad maker and the rack.

import { revalidatePath } from "next/cache";
import { actorOf, requirePerm } from "@/lib/auth";
import { audit } from "@/lib/ops";
import { getCustomProducts, getProduct, getRack, getShelf, saveCustomProducts, saveProduct, saveRack, saveShelf } from "@/lib/db";
import { cleanShelf, oldPrice, type Category } from "@/lib/content";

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
