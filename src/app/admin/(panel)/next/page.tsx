import Link from "next/link";
import { redirect } from "next/navigation";
import { can, requirePerm } from "@/lib/auth";
import { formatMoney } from "@/lib/content";
import { getSettings } from "@/lib/db";
import { callQueue, canConfirm } from "@/lib/queue";
import { orderPics } from "@/lib/stock";
import { whatsappDigits } from "@/lib/validation";
import { CallAnswer, QueueNote } from "../../CallQueue";
import { ContactLink } from "../../ContactLink";
import { fmtWhen, leftText } from "../../fmt";
import { IcArrow, IcPhone, IcPin, IcWhatsApp } from "../../icons";
import { OrderNote } from "../../OrderNote";
import { OrderThumb } from "../../OrderThumb";

export const metadata = { title: "دورك الآن" };

/** «دورك الآن» (person 2026-12-22): one new order at a time: call or WhatsApp, then one answer. */
export default async function NextOrderPage() {
  const me = await requirePerm("orders.view");
  if (!canConfirm(me)) redirect("/admin");
  const [{ due, waiting }, settings] = await Promise.all([callQueue(me), getSettings()]);
  const o = due[0];
  const pics = o ? (await orderPics([o]).catch(() => null))?.get(o.id) : undefined;
  const wa = o && can(me, "customers.whatsapp") ? whatsappDigits(o.phone) : "";
  const total = o ? formatMoney(o.totalCents, o.currency) : "";
  const hello = o ? `مرحباً ${o.customerName}، معك ${settings.storeName.replace(/pro\s?max/gi, "برو ماكس")}. وصلنا طلبك: ${o.productName.split(" · ")[0]}، السعر ${total} والدفع عند الاستلام. هل نؤكّد الطلب؟` : "";

  return (
    <div className="cq">
      <Link href="/admin" className="back">
        <IcArrow /> كل الطلبات
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">تأكيد الطلبات</p>
          <h1>دورك الآن</h1>
        </div>
        <p className="cq-count">
          <b>{due.length}</b> للاتصال{waiting.length > 0 && <> · {waiting.length} لوقت لاحق</>}
        </p>
      </div>
      <QueueNote at={`${o?.id ?? 0}-${waiting.length}`} dueAt={waiting[0]?.callAgainAt ?? ""} />

      {o ? (
        <article className="card cq-card" key={o.id}>
          <header>
            <OrderThumb pics={pics} />
            <div>
              <h2 dir="auto">{o.customerName}</h2>
              <p>
                <bdi>{o.ref}</bdi> · {fmtWhen(o.createdAt)}
              </p>
              {o.callResult && (
                <p className="cq-again">
                  {o.callResult === "no_answer" ? "لم يرد" : "مؤجّل"} · اتصلنا {o.callCount === 1 ? "مرة" : o.callCount === 2 ? "مرتين" : `${o.callCount} مرات`}
                </p>
              )}
            </div>
          </header>
          <dl className="cq-facts">
            <div>
              <dt>الطلب</dt>
              <dd dir="auto">{o.cartItems.length ? o.cartItems.map((l) => `${l.name} × ${l.qty}`).join("، ") : `${o.productName}${o.color && o.color !== "—" ? ` · ${o.color}` : ""} × ${o.quantity}`}</dd>
            </div>
            <div>
              <dt>
                <IcPin /> العنوان
              </dt>
              <dd dir="auto">{[o.area, o.address].filter(Boolean).join("، ")}</dd>
            </div>
            {o.note && (
              <div>
                <dt>ملاحظة الزبون</dt>
                <dd dir="auto">{o.note}</dd>
              </div>
            )}
            <div>
              <dt>سعر الطلب</dt>
              <dd>{total}</dd>
            </div>
          </dl>
          <div className="cq-contact">
            <ContactLink orderId={o.id} href={`tel:${o.phone}`} className="a-btn a-btn-call">
              <IcPhone /> اتصل <bdi dir="ltr">{o.phone}</bdi>
            </ContactLink>
            {wa && (
              // api.whatsapp.com, not wa.me: wa.me breaks the icons in the text
              <ContactLink orderId={o.id} href={`https://api.whatsapp.com/send?phone=${wa}&text=${encodeURIComponent(hello)}`} external className="a-btn a-btn-send">
                <IcWhatsApp /> رسالة جاهزة
              </ContactLink>
            )}
          </div>
          <CallAnswer id={o.id} />
          <OrderNote id={o.id} note={o.adminNote} />
        </article>
      ) : (
        <div className="empty">
          <h2>{waiting.length ? "لا أحد للاتصال به الآن" : "أكّدت كل الطلبات"}</h2>
          <p>{waiting.length ? `أقرب اتصال بعد ${leftText(Date.parse(waiting[0].callAgainAt) - Date.now())}، ويظهر هنا وحده.` : "أي طلب جديد يظهر هنا فور وصوله."}</p>
        </div>
      )}

      {waiting.length > 0 && (
        <section className="cq-wait" aria-labelledby="cq-w">
          <h2 id="cq-w">لوقت لاحق</h2>
          <ul>
            {waiting.map((w) => (
              <li key={w.id}>
                <Link href={`/admin/orders/${w.id}`}>
                  <b dir="auto">{w.customerName}</b>
                  <span>
                    {w.callResult === "no_answer" ? "لم يرد" : "مؤجّل"} · بعد {leftText(Date.parse(w.callAgainAt) - Date.now())}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
