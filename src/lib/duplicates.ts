import "server-only";
import { listOrders, type Order } from "@/lib/db";

/** Same phone + product + color + quantity + total, placed within 24 hours of the first one. */
const WINDOW_MS = 24 * 60 * 60 * 1000;

export type DupGroup = { key: string; keep: Order; extra: Order[] };

export async function findDuplicateGroups(): Promise<DupGroup[]> {
  // every order except cancelled ones, newest first
  const all = await listOrders({ status: "all", limit: 10_000_000 });
  const sorted = [...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  const byKey = new Map<string, Order[][]>();
  for (const o of sorted) {
    const phone = o.phone.replace(/\D/g, "").replace(/^(972|970)/, "0").replace(/^0+/, "");
    const k = [phone, o.productName, o.color, o.quantity, o.totalCents].join("|");
    const runs = byKey.get(k) ?? [];
    const last = runs[runs.length - 1];
    if (last && Date.parse(o.createdAt) - Date.parse(last[0].createdAt) <= WINDOW_MS) last.push(o);
    else runs.push([o]);
    byKey.set(k, runs);
  }
  const groups: DupGroup[] = [];
  for (const [k, runs] of byKey)
    runs.forEach((run, i) => {
      if (run.length > 1) groups.push({ key: `${k}|${i}`, keep: run[0], extra: run.slice(1) });
    });
  return groups.sort((a, b) => b.keep.createdAt.localeCompare(a.keep.createdAt));
}
