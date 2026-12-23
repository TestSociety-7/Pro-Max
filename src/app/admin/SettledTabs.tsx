import Link from "next/link";
import { STATUS_LABEL } from "@/lib/content";
import type { Order } from "@/lib/db";
import { IcCheck, IcOrders } from "./icons";
import { SettledToast } from "./SettleOrder";
import { fmtDate } from "./fmt";

/** Settled orders («ترحيل») live in a group of their own, away from the orders still being worked on (person 2026-12-23). */
export function SettledTabs({ settled, open, done }: { settled: boolean; open: number; done: number }) {
  return (
    <nav className="settled-tabs" aria-label="الطلبات الحالية والمرحّلة">
      <Link href="/admin" scroll={false} aria-current={settled ? undefined : "page"}>
        <IcOrders /> الطلبات الحالية <b>{open}</b>
      </Link>
      <Link href="/admin?status=delivered" scroll={false} aria-current={settled ? "page" : undefined}>
        <IcCheck /> تم ترحيلهم <b>{done}</b>
      </Link>
      <SettledToast />
    </nav>
  );
}

/** The same group at the end of the warehouse and delivery company pages. */
export function SettledGroup({ orders }: { orders: Order[] }) {
  return (
    <>
      <SettledToast />
      {orders.length > 0 && (
        <>
          <h2 className="section-title">تم ترحيلهم ({orders.length})</h2>
          <ul className="prep-list">
            {orders.slice(0, 50).map((o) => (
              <li key={o.id} className="prep-card is-ready">
                <div className="prep-top">
                  <strong className="o-ref">{o.ref}</strong>
                  <span className="badge badge-delivered">{STATUS_LABEL.delivered}</span>
                </div>
                <p className="prep-item" dir="auto">
                  <b>{o.customerName}</b> · {o.area}
                </p>
                <p className="a-hint">
                  {o.quantity} × {o.productName} · {fmtDate(o.statusUpdatedAt)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
