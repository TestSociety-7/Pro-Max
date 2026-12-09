import { ordersVisibleSince } from "@/lib/roles";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getOrder } from "@/lib/db";
import { DRIVER_STATUSES, STATUS_FLOW, STATUS_LABEL, flowStep, formatMoney } from "@/lib/content";
import { listOrderEvents } from "@/lib/ops";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "../../../AdminForm";
import { driverAccept, driverNote, driverUpdate } from "../../../staff-actions";
import { ContactLink } from "../../../ContactLink";
import { IcArrow, IcPhone } from "../../../icons";
import { fmtDate } from "../../../fmt";

export default async function DriverOrder({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  if (me.role !== "driver") redirect("/admin");
  const n = Number((await params).id);
  if (!Number.isInteger(n) || n < 1) notFound();
  const o = await getOrder(n);
  // never show an order that is not assigned to this driver
  if (!o || o.driverId !== me.id) notFound();
  const events = (await listOrderEvents(o.id).catch(() => [])).filter((e) => e.kind === "status" || e.kind === "accept" || e.kind === "assign");
  const closed = o.status === "delivered" || o.status === "cancelled";
  const visibleSince = ordersVisibleSince(me.role);
  if (closed && visibleSince && o.createdAt < visibleSince) redirect("/admin/driver"); // finished + older than 24h
  const step = flowStep(o.status);
  const side = o.status === "delayed" || o.status === "failed";

  return (
    <>
      <Link href="/admin/driver" className="back">
        <IcArrow /> توصيلاتي
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">طلب {o.ref}</p>
          <h1 dir="auto">{o.customerName}</h1>
        </div>
        <span className={`badge badge-lg badge-${o.status}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      {o.status !== "cancelled" && (
        <ol className="timeline" aria-label="مراحل الطلب">
          {STATUS_FLOW.map((s, i) => (
            <li key={s} className={i <= step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
              <span className="tl-dot" aria-hidden />
              {side && i === step ? STATUS_LABEL[o.status] : STATUS_LABEL[s]}
            </li>
          ))}
        </ol>
      )}

      {!o.driverAcceptedAt && !closed && (
        <section className="card accept-card">
          <h2>طلب توصيل جديد لك</h2>
          <p className="muted">اقبل التوصيل لتبدأ بتحديث حالته.</p>
          <AdminForm action={driverAccept} submitLabel="قبول التوصيل">
            <input type="hidden" name="id" value={o.id} />
          </AdminForm>
        </section>
      )}

      <div className="quick-actions">
        <ContactLink orderId={o.id} how="call" href={`tel:${o.phone}`} className="a-btn a-btn-primary">
          <IcPhone /> اتصال بالزبون
        </ContactLink>
      </div>

      <div className="detail-grid">
        <section className="card">
          <h2>الزبون والعنوان</h2>
          <dl className="dl">
            <dt>الاسم</dt>
            <dd dir="auto">{o.customerName}</dd>
            <dt>الهاتف</dt>
            <dd dir="ltr" className="ltr-cell">
              <a href={`tel:${o.phone}`}>{o.phone}</a>
            </dd>
            <dt>المدينة / المنطقة</dt>
            <dd dir="auto">{o.area || "—"}</dd>
            <dt>العنوان</dt>
            <dd dir="auto">{o.address}</dd>
            <dt>ملاحظة الزبون</dt>
            <dd dir="auto">{o.note || "—"}</dd>
          </dl>
        </section>

        <section className="card">
          <h2>الطلب</h2>
          <dl className="dl">
            <dt>التاريخ</dt>
            <dd>{fmtDate(o.createdAt, true)}</dd>
            <dt>المنتج</dt>
            <dd dir="auto">{o.productName}</dd>
            <dt>اللون</dt>
            <dd dir="auto">{o.color}</dd>
            <dt>الكمية</dt>
            <dd>{o.quantity}</dd>
            <dt>الدفع</dt>
            <dd>نقداً عند الاستلام</dd>
          </dl>
          <div className="total-line">
            <span>المبلغ المطلوب تحصيله</span>
            <strong>{formatMoney(o.totalCents, o.currency)}</strong>
          </div>
        </section>

        {o.driverAcceptedAt && !closed && (
          <section className="card">
            <h2>تحديث حالة التوصيل</h2>
            <AdminForm action={driverUpdate} submitLabel="حفظ وإشعار الزبون">
              <input type="hidden" name="id" value={o.id} />
              <Field name="status" label="الحالة">
                <select {...f("status")} defaultValue={DRIVER_STATUSES.includes(o.status) ? o.status : "preparing"}>
                  {DRIVER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field name="failReason" label="سبب فشل التوصيل" hint="مطلوب عند اختيار «فشل التوصيل».">
                <input {...f("failReason")} dir="auto" maxLength={400} placeholder="مثال: الزبون لا يرد على الهاتف" />
              </Field>
              <Field name="delayNote" label="ملاحظة التأخير للزبون (اختياري)" hint="تظهر للزبون عند اختيار «متأخر».">
                <input {...f("delayNote")} dir="auto" maxLength={300} placeholder="مثال: سنصل خلال ساعتين" />
              </Field>
            </AdminForm>
          </section>
        )}

        <section className="card">
          <h2>ملاحظات التوصيل</h2>
          <AdminForm action={driverNote} submitLabel="حفظ الملاحظة">
            <input type="hidden" name="id" value={o.id} />
            <Field name="deliveryNote" label="ملاحظة" hint="يراها المالك وفريق العمل، ولا يراها الزبون.">
              <textarea {...f("deliveryNote")} rows={3} maxLength={1000} dir="auto" defaultValue={o.deliveryNote} />
            </Field>
          </AdminForm>
        </section>

        {events.length > 0 && (
          <section className="card">
            <h2>السجل</h2>
            <ol className="history">
              {events.map((e) => (
                <li key={e.id}>
                  <span className="h-dot" aria-hidden />
                  <div>
                    <strong>{e.kind === "status" ? STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] ?? e.status : e.kind === "accept" ? "قبول التوصيل" : "إسناد"}</strong>
                    <small>
                      {fmtDate(e.at, true)}
                      {e.actorName ? ` · ${e.actorName}` : ""}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
