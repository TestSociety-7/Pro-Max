"use client";

import Link from "next/link";
import { IcPhone, IcWhatsApp } from "./icons";
import { ContactLink } from "./ContactLink";
import { whatsappDigits } from "@/lib/validation";
import { CopyOrder } from "./CopyOrder";

import { OrderThumb } from "./OrderThumb";
import type { OrderPic } from "@/lib/stock";
import type { WaMark } from "@/lib/content";
import { WaMarkBar } from "./WaMarkBar";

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
  /** the admin's «وصلت» / «ما وصلت» mark */
  waReceived?: WaMark;
  /** assigned driver's name ("" = none or hidden) */
  driver?: string;
  /** product photo(s) for the card */
  pics?: OrderPic[];
};

/** Order cards (read-only list; orders can't be deleted from the admin). */
export function SwipeOrders({ rows, canCopy = true, canCall = true, canMark = false, contact, team, hrefBase = "/admin/orders" }: { rows: OrderRow[]; canCopy?: boolean; canCall?: boolean; canMark?: boolean; /** big call / WhatsApp buttons under each order (employee account) */ contact?: { call: boolean; whatsapp: boolean }; team?: "yes" | "no"; hrefBase?: string }) {
  return (
    <ul className="order-list">
      {rows.map((o, i) => (
        <li key={o.id} className={`swipe-row${canMark ? " has-wam" : ""}${contact ? " has-contact" : ""}`} style={{ ["--i" as string]: Math.min(i, 12) }}>
          <div className="swipe-card">
            <Link href={`${hrefBase}/${o.id}`} className="order-row" draggable={false}>
              <span className={`o-main${o.pics ? " has-pic" : ""}`}>
                {o.pics && <OrderThumb pics={o.pics} />}
                <span className="o-txt">
                <span className="o-name" dir="auto">
                  {o.name}
                </span>
                <span className="o-meta">
                  <bdi className="o-ref">{o.ref}</bdi><span className="o-dot"> · </span><span className="o-when">{o.meta}</span>
                  {o.area ? (
                    <>
                      {" "}
                      · <span dir="auto">{o.area}</span>
                    </>
                  ) : null}
                </span>
                {o.waStatus === "not_opened" && <span className="wa-flag">لم يفتح واتساب</span>}
                {o.driver && <span className="driver-flag">🚚 {o.driver}</span>}
                </span>
              </span>
              <span className="o-item" dir="auto">
                {o.item}
              </span>
              <span className="o-total">{o.total}</span>
              <span className={`badge badge-${o.status}`}>{o.statusLabel}</span>
            </Link>
            {canCopy && <CopyOrder text={o.waText} compact />}
            {canCall && !contact && (
              <a href={`tel:${o.phone}`} className="o-call" aria-label={`اتصل بـ ${o.name}`}>
                <IcPhone />
              </a>
            )}
          </div>
          {contact && (contact.call || contact.whatsapp) && (
            <div className="o-contact">
              {contact.call && (
                <ContactLink orderId={o.id} how="call" href={`tel:${o.phone}`} className="oc-btn oc-call">
                  <IcPhone /> <span className="sr-only">اتصال بـ {o.name}</span>
                  <bdi dir="ltr">{o.phone}</bdi>
                </ContactLink>
              )}
              {contact.whatsapp && (
                <ContactLink orderId={o.id} how="whatsapp" href={`https://wa.me/${whatsappDigits(o.phone)}`} external className="oc-btn oc-wa">
                  <IcWhatsApp /> واتساب
                </ContactLink>
              )}
            </div>
          )}
          {canMark && <WaMarkBar id={o.id} name={o.name} mark={o.waReceived ?? ""} team={team} />}
        </li>
      ))}
    </ul>
  );
}
