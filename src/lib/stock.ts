import "server-only";
import type { CartEntry } from "./cart";
import { customOrderable, orderingOpen, photoPic, productPic, RACK_PHOTOS, rackOrderable, SALAD_PHOTOS, storefrontCheckoutSettings } from "./content";
import { db, getCustomProducts, getProduct, getRack, getSettings, readContent, writeContent, type CartLine, type Order } from "./db";

// Warehouse stock per product (and per colour for the salad maker). Kept in the
// content table (row "stock"), so no new table. A unit leaves the stock when the
// warehouse marks the order «جاهز للاستلام», and comes back if that is undone.

/** Stock for any product the warehouse has not counted yet (person 2026-12-06: 9999999 for now). */
const DEFAULT_STOCK = 9_999_999;
const MAX_STOCK = 9_999_999;
const STOCK_VERSION = 2;

export type StockItem = { key: string; label: string; qty: number; reserved: number };

async function catalog() {
  const [product, rack, extras] = await Promise.all([getProduct(), getRack(), getCustomProducts().catch(() => [])]);
  const items = [
    ...product.colors.map((c) => ({ key: `salad:${c.key}`, label: `${product.name} · ${c.label}`, colorLabel: c.label })),
    { key: "rack", label: rack.name, colorLabel: "" },
    ...extras.map((x) => ({ key: `x:${x.id}`, label: x.name, colorLabel: "" })),
  ];
  return { product, rack, extras, items };
}

type Catalog = Awaited<ReturnType<typeof catalog>>;

/** Which stock items (and how many) one order takes out of the warehouse. */
function itemsFor(o: Pick<Order, "productName" | "color" | "quantity"> & { cartItems?: Order["cartItems"] }, cat: Catalog): { key: string; qty: number }[] {
  if (o.cartItems?.length) return o.cartItems.map((l) => ({ key: l.key, qty: l.qty }));
  const salad = (label: string) => cat.items.find((i) => i.key.startsWith("salad:") && i.colorLabel === label)?.key;
  const extra = cat.extras.find((x) => x.name === o.productName);
  if (extra) return [{ key: `x:${extra.id}`, qty: o.quantity }];
  // bundle: "<offer> · <rack> + <salad maker>"
  if (o.productName.includes(" + ")) {
    const k = salad(o.color);
    return [{ key: "rack", qty: 1 }, ...(k ? [{ key: k, qty: 1 }] : [])];
  }
  if (o.productName === cat.rack.name || o.productName.startsWith(`${cat.rack.name} ·`) || o.color === "—") return [{ key: "rack", qty: o.quantity }];
  const k = salad(o.color);
  if (k) return [{ key: k, qty: o.quantity }];
  // an offer with a colour for each device: «1 أسود + 1 بيج»
  return o.color.split(" + ").flatMap((part) => {
    const m = part.match(/^(\d+) (.+)$/);
    const key = m && salad(m[2]);
    return key ? [{ key, qty: Number(m[1]) }] : [];
  });
}

export type Again = { items: CartEntry[]; /** some of the products can no longer be ordered */ partial: boolean };
/** «اطلب مرة ثانية» (person 2026-12-23): the products of old orders as a cart, only those that can be ordered now. */
export async function orderAgain<T extends Pick<Order, "id" | "productName" | "color" | "quantity" | "cartItems">>(orders: T[]): Promise<Map<number, Again>> {
  const [cat, raw] = await Promise.all([catalog(), getSettings()]);
  const settings = storefrontCheckoutSettings(raw);
  const { product, rack, extras } = cat;
  const entry = (key: string, qty: number): CartEntry | null => {
    const q = (max: number) => Math.max(1, Math.min(max, qty));
    if (key.startsWith("salad:")) {
      const c = key.slice(6);
      return orderingOpen(product, settings) && product.colors.some((x) => x.key === c && x.available) ? { k: "salad", c, q: q(product.maxPerOrder) } : null;
    }
    if (key === "rack") return rackOrderable(rack, settings) ? { k: "rack", c: "", q: q(rack.maxPerOrder) } : null;
    const x = extras.find((e) => `x:${e.id}` === key);
    return x && customOrderable(x, settings) ? { k: x.id, c: "", q: q(x.maxPerOrder) } : null;
  };
  return new Map(
    orders.map((o) => {
      let items = itemsFor(o, cat);
      // an old single order whose product was renamed or deleted is taken for the rack above: not here
      if (!o.cartItems.length && items.length === 1 && items[0].key === "rack" && !o.productName.startsWith(rack.name)) items = [];
      const now = items.map((i) => entry(i.key, i.qty)).filter((x) => x !== null);
      return [o.id, { items: now, partial: now.length < items.length }];
    }),
  );
}

async function readStock(): Promise<Record<string, number>> {
  const v = (await readContent("stock")) as { items?: Record<string, unknown>; v?: number } | null;
  const out: Record<string, number> = {};
  // counts saved before the 9999999 default (v < 2) are dropped, so every product starts at 9999999
  if ((v?.v ?? 0) < STOCK_VERSION) return out;
  for (const [k, n] of Object.entries(v?.items ?? {})) if (typeof n === "number" && Number.isFinite(n)) out[k] = Math.round(n);
  return out;
}

/** Stock list for the warehouse: on hand, and still needed by confirmed orders not packed yet. */
export async function stockOverview(openOrders: Order[]): Promise<StockItem[]> {
  const [cat, stock] = await Promise.all([catalog(), readStock()]);
  const reserved: Record<string, number> = {};
  for (const o of openOrders) {
    if (o.readyAt || (o.status !== "confirmed" && o.status !== "preparing")) continue;
    for (const it of itemsFor(o, cat)) reserved[it.key] = (reserved[it.key] ?? 0) + it.qty;
  }
  return cat.items.map((i) => ({ key: i.key, label: i.label, qty: stock[i.key] ?? DEFAULT_STOCK, reserved: reserved[i.key] ?? 0 }));
}

export async function stockKeys(): Promise<{ key: string; label: string }[]> {
  return (await catalog()).items.map(({ key, label }) => ({ key, label }));
}

/** Products the warehouse has none left of (the salad maker: in no colour that is on sale), by their key in the store. */
export async function emptyKeys(): Promise<Set<string>> {
  const stock = await readStock();
  const out = new Set(Object.keys(stock).filter((k) => stock[k] <= 0 && !k.startsWith("salad:")).map((k) => k.replace(/^x:/, "")));
  const colors = (await getProduct()).colors.filter((c) => c.available);
  if (colors.length && colors.every((c) => (stock[`salad:${c.key}`] ?? DEFAULT_STOCK) <= 0)) out.add("salad");
  return out;
}

export async function setStock(key: string, qty: number) {
  const stock = await readStock();
  stock[key] = Math.max(0, Math.min(MAX_STOCK, Math.round(qty)));
  await writeContent("stock", { v: STOCK_VERSION, items: stock });
}

/** Take an order out of stock (sign -1) or put it back (+1). Returns a short description. */
export async function moveStockFor(o: Order, sign: 1 | -1): Promise<string> {
  const [cat, stock] = await Promise.all([catalog(), readStock()]);
  const items = itemsFor(o, cat);
  for (const it of items) stock[it.key] = Math.max(0, Math.min(MAX_STOCK, (stock[it.key] ?? DEFAULT_STOCK) + sign * it.qty));
  if (items.length) await writeContent("stock", { v: STOCK_VERSION, items: stock });
  return items.map((it) => `${cat.items.find((c) => c.key === it.key)?.label ?? it.key} ${sign < 0 ? "−" : "+"}${it.qty}`).join("، ");
}

/** Product photos for an order (one per item, at most 2), for cards and the tracking page. */
export type OrderPic = { src: string; cut: boolean };
function picsFor(o: Pick<Order, "productName" | "color" | "quantity"> & { cartItems?: Order["cartItems"] }, cat: Catalog): OrderPic[] {
  const out: OrderPic[] = [];
  for (const it of itemsFor(o, cat)) {
    if (it.key.startsWith("salad:")) {
      // the first colour is the main photo, the other has its own shipped one
      const first = it.key.slice(6) === cat.product.colors[0]?.key;
      out.push({ src: first ? photoPic(cat.product.images[0] ?? SALAD_PHOTOS[0]).src : `/product/${it.key.slice(6)}-480.webp`, cut: false });
    } else if (it.key === "rack") out.push({ src: photoPic(cat.rack.images[0] ?? RACK_PHOTOS[0]).src, cut: false });
    else {
      const x = cat.extras.find((e) => `x:${e.id}` === it.key);
      // background-free photo when the product has one, like the salad maker and the rack
      const pic = x ? productPic(x) : null;
      if (pic?.src) out.push({ src: pic.src, cut: pic.cut });
    }
  }
  if (!out.length) out.push({ src: SALAD_PHOTOS[0].thumb, cut: false });
  return out.slice(0, 2);
}

export async function orderPics<T extends Pick<Order, "id" | "productName" | "color" | "quantity"> & { cartItems?: Order["cartItems"] }>(orders: T[]): Promise<Map<number, OrderPic[]>> {
  const cat = await catalog();
  return new Map(orders.map((o) => [o.id, picsFor(o, cat)]));
}

/**
 * The product customers ordered most in the last 7 days (real orders, cancelled and failed left
 * out), for the «الأكثر طلباً» tag (person 2026-12-17). Only when it clearly leads: at least 3
 * pieces and more than any other product. Kept for 10 minutes.
 */
let bestCache: { at: number; key: string } | null = null;
export async function bestSellerKey(): Promise<string> {
  if (bestCache && Date.now() - bestCache.at < 10 * 60_000) return bestCache.key;
  const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
  const rows = await (await db()).query(
    "SELECT product_name, color, quantity, cart_items FROM orders WHERE created_at >= ? AND status NOT IN ('cancelled', 'failed')",
    [since],
  );
  const cat = await catalog();
  const units = new Map<string, number>();
  for (const r of rows) {
    let cartItems: CartLine[] = [];
    try {
      const v = r.cart_items ? JSON.parse(String(r.cart_items)) : [];
      if (Array.isArray(v)) cartItems = v;
    } catch {}
    const o = { productName: String(r.product_name ?? ""), color: String(r.color ?? ""), quantity: Number(r.quantity ?? 1) || 1, cartItems };
    for (const it of itemsFor(o, cat)) {
      // the page keys: "salad", "rack" or the added product's id
      const k = it.key.startsWith("salad:") ? "salad" : it.key.startsWith("x:") ? it.key.slice(2) : it.key;
      units.set(k, (units.get(k) ?? 0) + Math.max(1, Math.min(it.qty, 20)));
    }
  }
  const ranked = [...units].sort((a, b) => b[1] - a[1]);
  const key = ranked[0] && ranked[0][1] >= 3 && ranked[0][1] > (ranked[1]?.[1] ?? 0) ? ranked[0][0] : "";
  bestCache = { at: Date.now(), key };
  return key;
}
