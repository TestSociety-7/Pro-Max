"use client";
/* eslint-disable @next/next/no-img-element */
// How buying works, shown as the order's own trip (person 2026-12-22): order, a notification at
// every step, fast delivery to the door, cash on arrival. The notifications use the real texts.
import { t } from "./lang";
import { useEffect, useState } from "react";
import { askNotify } from "./CustomerApp";
import { NOTIFY_CHANGED } from "./customer";
import { BellIcon, CartLine, CashIcon, VanIcon } from "./icons";

const STOPS = [
  { icon: <CartLine />, title: "اطلب بدقيقة", text: "الاسم، الهاتف والعنوان. بدون حساب وبدون بطاقة." },
  { icon: <BellIcon />, title: "إشعار بكل خطوة", text: "يوصلك إشعار لما نأكد طلبك، ولما يطلع للتوصيل، ولما يوصل." },
  { icon: <VanIcon />, title: "توصيل سريع لباب البيت", text: "الداخل والضفة، والسعر شامل التوصيل." },
  { icon: <CashIcon />, title: "ادفع عند الاستلام", text: "تستلم طلبك بيدك، وبعدها تدفع نقداً." },
];
const ALERTS = [
  { title: "طلبك مؤكَّد", text: "تم قبول طلبك وسنجهّزه الآن.", at: "10:12" },
  { title: "طلبك في الطريق", text: "المندوب بالطريق إليك.", at: "13:40" },
  { title: "تم توصيل طلبك", text: "شكراً لك! نتمنى أن يعجبك.", at: "16:05" },
];

export function ServiceJourney() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn("Notification" in window && Notification.permission === "granted");
    read();
    window.addEventListener(NOTIFY_CHANGED, read);
    return () => window.removeEventListener(NOTIFY_CHANGED, read);
  }, []);
  return (
    <section className="jr" aria-labelledby="jr-title" data-reveal>
      <h2 id="jr-title">{t("من طلبك لباب بيتك")}</h2>
      <div className="jr-grid">
        <ol className="jr-road">
          {STOPS.map((s, i) => (
            <li key={s.title} style={{ "--i": i } as React.CSSProperties}>
              <span className="jr-ic" aria-hidden>
                {s.icon}
              </span>
              <div>
                <b>{t(s.title)}</b>
                <p>{t(s.text)}</p>
              </div>
            </li>
          ))}
          <span className="jr-van" aria-hidden>
            <VanIcon />
          </span>
        </ol>
        <div className="jr-phone">
          <ul aria-label={t("مثال على إشعارات الطلب")}>
            {ALERTS.map((a, i) => (
              <li key={a.title} style={{ "--i": i } as React.CSSProperties}>
                <img src="/icon-192.png" alt="" width={36} height={36} loading="lazy" />
                <span>
                  <b>{t(a.title)}</b>
                  <small>{t(a.text)}</small>
                </span>
                <time dir="ltr">{a.at}</time>
              </li>
            ))}
          </ul>
          {on ? (
            <p className="jr-on" role="status">
              {t("الإشعارات مفعّلة على هذا الهاتف ✓")}
            </p>
          ) : (
            <button type="button" className="btn btn-primary btn-block" onClick={askNotify}>
              {t("فعّل الإشعارات")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
