import "server-only";
import { can, type Staff } from "./auth";
import { listOrders, type Order } from "./db";
import { ordersVisibleSince } from "./roles";

/** Who may confirm orders by phone: any account that sees the orders and may call (person 2026-12-22). */
export const canConfirm = (me: Staff) => can(me, "orders.view") && can(me, "customers.call");

/** «دورك الآن»: new orders, the ones to call now first; the postponed ones wait for their time. */
export async function callQueue(me: Staff, now = Date.now()): Promise<{ due: Order[]; waiting: Order[] }> {
  const all = await listOrders({ status: "new", createdSince: ordersVisibleSince(me.role), limit: 300 });
  const at = (o: Order) => (o.callAgainAt ? Date.parse(o.callAgainAt) : 0);
  const oldest = (a: Order, b: Order) => at(a) - at(b) || a.createdAt.localeCompare(b.createdAt);
  return { due: all.filter((o) => at(o) <= now).sort(oldest), waiting: all.filter((o) => at(o) > now).sort(oldest) };
}
