"use client";

import Link from "next/link";
import { IcPhone } from "./icons";
import { CopyOrder } from "./CopyOrder";

export type OrderRow = {
  id: number;
  ref: string;
  name: string;
  meta: string;
  area: string;
  item: string;
  total: string;
  status: string;
  statusLabel: string;
  phone: string;
  /** the exact WhatsApp order message, for the copy button */
  waText: string;
  waStatus: "opened" | "not_opened" | "unknown";
};

/** Order cards (read-only list; orders can't be deleted from the admin). */
export function SwipeOrders({ rows }: { rows: OrderRow[] }) {
  return (
    <ul className="order-list">
      {rows.map((o, i) => (
        <li key={o.id} className="swipe-row" style={{ ["--i" as string]: Math.min(i, 12) }}>
          <div className="swipe-card">
            <Link href={`/admin/orders/${o.id}`} className="order-row" draggable={false}>
              <span className="o-main">
                <span className="o-name" dir="auto">
                  {o.name}
                </span>
                <span className="o-meta">
                  <span className="o-ref">{o.ref}</span> · {o.meta}
                  {o.area ? (
                    <>
                      {" "}
                      · <span dir="auto">{o.area}</span>
                    </>
                  ) : null}
                </span>
                {o.waStatus === "not_opened" && <span className="wa-flag">لم يفتح واتساب</span>}
              </span>
              <span className="o-item" dir="auto">
                {o.item}
              </span>
              <span className="o-total">{o.total}</span>
              <span className={`badge badge-${o.status}`}>{o.statusLabel}</span>
            </Link>
            <CopyOrder text={o.waText} compact />
            <a href={`tel:${o.phone}`} className="o-call" aria-label={`اتصل بـ ${o.name}`}>
              <IcPhone />
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}
