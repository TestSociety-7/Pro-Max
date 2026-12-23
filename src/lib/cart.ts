// «سلتي» pricing, shared by the cart screen and the server (so both always agree).
// Delivery is charged once for the whole cart (person 2026-12-06, «توصيل مرة واحدة»):
// a product whose price already includes delivery counts at its price minus the inside
// delivery fee (the same rule as extra racks: 350, 650, 950), then one delivery is added.

export type PricedLine = {
  qty: number;
  priceCents: number;
  /** price includes delivery inside (الداخل) */
  incl: boolean;
  /** price includes delivery to every area (rack / added products with «شامل التوصيل») */
  inclAll: boolean;
};

export type CartTotals = {
  goodsCents: number;
  deliveryCents: number;
  totalCents: number;
  units: number;
  /** for the customer: products at their shown prices, what one delivery saves, and the delivery still added */
  fullCents: number;
  savedCents: number;
  extraDeliveryCents: number;
  deliveryInPrice: boolean;
};

/**
 * @param insideFeeCents   the inside (الداخل) delivery fee
 * @param zoneFeeCents     what the chosen area adds normally (zoneFee(): a surcharge only when prices include delivery)
 * @param freeFromCents    free delivery from this amount (0 = off)
 */
export function cartTotals(lines: PricedLine[], insideFeeCents: number, zoneFeeCents: number, freeFromCents: number): CartTotals {
  let goods = 0;
  let units = 0;
  let full = 0;
  let inclUnits = 0;
  for (const l of lines) {
    full += l.priceCents * l.qty;
    if (l.incl) inclUnits += l.qty;
    const unit = l.incl ? Math.max(0, l.priceCents - insideFeeCents) : l.priceCents;
    goods += unit * l.qty;
    units += l.qty;
  }
  let delivery: number;
  if (lines.some((l) => l.inclAll)) delivery = insideFeeCents;
  else if (lines.some((l) => l.incl)) delivery = insideFeeCents + zoneFeeCents;
  else delivery = freeFromCents > 0 && goods >= freeFromCents ? 0 : zoneFeeCents;
  const anyIncl = inclUnits > 0;
  const saved = anyIncl ? Math.max(0, insideFeeCents * inclUnits - insideFeeCents) : 0;
  const total = goods + delivery;
  return { goodsCents: goods, deliveryCents: delivery, totalCents: total, units, fullCents: full, savedCents: saved, extraDeliveryCents: Math.max(0, total - full + saved), deliveryInPrice: anyIncl };
}

/** What the phone sends: product key ("salad", "rack" or an added product's id), colour key, quantity. */
export type CartEntry = { k: string; c: string; q: number };

export function parseCartEntries(raw: string): CartEntry[] | null {
  try {
    const a = JSON.parse(raw);
    if (!Array.isArray(a) || !a.length || a.length > 30) return null;
    const out: CartEntry[] = [];
    for (const e of a) {
      if (!e || typeof e.k !== "string" || !/^[a-z0-9]{2,24}$/.test(e.k)) return null;
      const q = Number(e.q);
      if (!Number.isInteger(q) || q < 1 || q > 50) return null;
      const c = typeof e.c === "string" && /^[a-z]{0,16}$/.test(e.c) ? e.c : "";
      out.push({ k: e.k, c, q });
    }
    return out;
  } catch {
    return null;
  }
}

/** The cookie that ties a phone to the cart the store keeps for it. */
export const SAVED_COOKIE = "pm_saved_id";
export const SAVED_ID = /^[0-9a-f-]{36}$/;
