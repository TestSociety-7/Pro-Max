"use client";

import Link from "next/link";
import { IcPhone, IcTruck } from "./icons";
import { ContactLink, SendDetails } from "./ContactLink";
import { CopyOrder } from "./CopyOrder";
import { OrderThumb } from "./OrderThumb";
import type { OrderPic } from "@/lib/stock";
import type { OrderStatus, WaMark } from "@/lib/content";
import { SettleOrder } from "./SettleOrder";
import { WaMarkBar } from "./WaMarkBar";

export type OrderRow = {
  id: number;
  ref: string;
  name: string;
  meta: string;
  area: string;
  item: string;
  /** × how many */
  qty?: string;
  total: string;
  status: OrderStatus;
  statusLabel: string;
  phone: string;
  /** the exact WhatsApp order message, for the copy button */
  waText: string;
  waStatus: "opened" | "not_opened" | "unknown";
  /** the admin's «وصلت» / «ما وصلت» mark */
  waReceived?: WaMark;
  /** assigned driver's name ("" = none or hidden) */
  driver?: string;
  /** the driver has not accepted it yet, so it can't be settled */
  notMine?: boolean;
  /** product photo(s) for the card */
  pics?: OrderPic[];
};

/** Order cards (read-only list; orders can't be deleted from the admin). */
export function SwipeOrders({ rows, canCopy = true, canCall = true, canMark = false, canSettle = false, canSend = false, showPhone = false, team, hrefBase = "/admin/orders" }: { rows: OrderRow[]; canCopy?: boolean; canCall?: boolean; canMark?: boolean; /** «ترحيل» under each order */ canSettle?: boolean; /** «إرسال التفاصيل للزبون» under each order */ canSend?: boolean; /** the customer's number written on the card (employee account) */ showPhone?: boolean; team?: "yes" | "no"; hrefBase?: string }) {
  return (
    <ul className="order-list">
      {rows.map((o) => (
        <li key={o.id} className="swipe-row">
            <Link href={`${hrefBase}/${o.id}`} className="order-row" draggable={false}>
              {o.pics && <OrderThumb pics={o.pics} />}
              <span className="o-txt">
                <span className="o-name" dir="auto">
                  {o.name}
                </span>
                <span className="o-item" dir="auto">
                  <span>{o.item}</span> {o.qty && <b>{o.qty}</b>}
                </span>
                <span className="o-meta">
                  <span className="o-when">{o.meta}</span>
                  {o.area && (
                    <>
                      {" · "}
                      <bdi>{o.area}</bdi>
                    </>
                  )}
                </span>
              </span>
              <span className="o-side">
                <span className="o-total">{o.total}</span>
                <span className={`badge badge-${o.status}`}>{o.statusLabel}</span>
              </span>
              <span className="o-foot">
                <bdi className="o-ref">{o.ref}</bdi>
                {showPhone && (
                  <bdi dir="ltr" className="o-phone">
                    {o.phone}
                  </bdi>
                )}
                {o.waStatus === "not_opened" && <span className="wa-flag">لم يفتح واتساب</span>}
                {o.driver && (
                  <span className="driver-flag">
                    <IcTruck /> <bdi>{o.driver}</bdi>
                  </span>
                )}
              </span>
            </Link>
          {(canSend || canCall || canCopy) && (
            <div className="o-actions">
              {canSend && <SendDetails order={o} className="oa-send" />}
              {canCall && (
                <ContactLink orderId={o.id} href={`tel:${o.phone}`} className="oa-icon oa-call" label={`اتصل بـ ${o.name}`}>
                  <IcPhone /> <span>اتصال</span>
                </ContactLink>
              )}
              {canCopy && <CopyOrder text={o.waText} compact />}
            </div>
          )}
          {canMark && <WaMarkBar id={o.id} name={o.name} mark={o.waReceived ?? ""} team={team} />}
          {canSettle && !o.notMine && <SettleOrder id={o.id} name={o.name} status={o.status} />}
        </li>
      ))}
    </ul>
  );
}
