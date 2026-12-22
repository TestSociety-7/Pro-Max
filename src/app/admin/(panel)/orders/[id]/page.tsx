import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { can, requirePerm } from "@/lib/auth";
import { getCustomProducts, getOrder, getProduct, getRack, getSettings } from "@/lib/db";
import { cartTotals } from "@/lib/cart";
import { ensureShortLink, listStaff, listOrderEvents } from "@/lib/ops";
import { DELIVERY_ZONES, ORDER_STATUSES, STATUS_FLOW, STATUS_LABEL, flowStep, formatMoney, orderWhatsappText, toCents, zoneFee } from "@/lib/content";
import { ROLE_SHORT, isRole, ordersVisibleSince, seesSales } from "@/lib/roles";
import { CopyOrder } from "../../../CopyOrder";
import { f } from "@/app/admin/fieldProps";
import { AdminForm, Field } from "../../../AdminForm";
import { setOrderStatus } from "../../../actions";
import { assignOrder, deleteOrderForever, editCustomer, editOrderItems, sendCustomerMessage } from "../../../staff-actions";
import { ConfirmDelete } from "../../../ConfirmDelete";
import { ContactLink, SendDetails } from "../../../ContactLink";
import { WaMarkBar } from "../../../WaMarkBar";
import { WaNotice } from "../../../WaTeams";
import { IcArrow, IcPhone } from "../../../icons";
import { whatsappDigits } from "@/lib/validation";
import { fmtDate } from "../../../fmt";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("orders.view");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) notFound();
  const o = await getOrder(n);
  if (!o) notFound();
  // non-developer accounts only see today's orders, reset 00:00 Israel time (person 2026-12-09)
  const visibleSince = ordersVisibleSince(me.role);
  if (visibleSince && o.createdAt < visibleSince) redirect("/admin");
  const [rack, extras, events, staff, salad, settings] = await Promise.all([
    getRack(),
    getCustomProducts().catch(() => []),
    listOrderEvents(o.id).catch(() => []),
    listStaff().catch(() => []),
    getProduct().catch(() => null),
    getSettings().catch(() => null),
  ]);
  const items = cartBreakdown(o, rack, extras, salad, settings);
  const short = can(me, "orders.assign") || can(me, "customers.contact") ? await ensureShortLink(o).catch(() => "") : "";
  const drivers = staff.filter((u) => u.role === "driver");
  const companies = staff.filter((u) => u.role === "delivery");
  const driver = staff.find((u) => u.id === o.driverId);
  const company = staff.find((u) => u.id === o.companyId);
  const waText = orderWhatsappText(o, rack, extras);
  const m = (c: number) => formatMoney(c, o.currency);
  // bundles are saved as "product · offer title"
  const isOffer = o.productName.includes(" · ");
  const wa = whatsappDigits(o.phone);
  const step = flowStep(o.status);
  const side = o.status === "delayed" || o.status === "failed";
  const reminder = `تذكير: طلبك رقم ${o.ref} قيد المتابعة لدينا، وسنتواصل معك قريباً.`;

  return (
    <>
      <Link href="/admin" className="back">
        <IcArrow /> كل الطلبات
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">طلب {o.ref}</p>
          <h1 dir="auto">{o.customerName}</h1>
        </div>
        <span className={`badge badge-lg badge-${o.status}`}>{STATUS_LABEL[o.status] ?? o.status}</span>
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

      <div className="quick-actions">
        {can(me, "customers.call") && (
          <ContactLink orderId={o.id} href={`tel:${o.phone}`} className="a-btn a-btn-primary">
            <IcPhone /> اتصال
          </ContactLink>
        )}
        {can(me, "customers.whatsapp") && wa && (
          <ContactLink orderId={o.id} href={`https://wa.me/${wa}`} external className="a-btn a-btn-wa">
            واتساب
          </ContactLink>
        )}
        {can(me, "customers.whatsapp") && <SendDetails order={{ id: o.id, ref: o.ref, name: o.customerName, phone: o.phone, waText }} className="a-btn a-btn-send" />}
        {can(me, "orders.copy") && <CopyOrder text={waText} />}
        {short && <CopyOrder text={`/t/${short}`} absolute label="نسخ رابط التتبّع" />}
      </div>

      <div className="wam-page">
        <WaMarkBar id={o.id} name={o.customerName} mark={o.waReceived} />
        <WaNotice />
      </div>

      <div className="detail-grid">
        <section className="card">
          <h2>العميل</h2>
          <dl className="dl">
            <dt>الاسم</dt>
            <dd dir="auto">{o.customerName}</dd>
            <dt>الهاتف</dt>
            <dd dir="ltr" className="ltr-cell">
              {can(me, "customers.call") ? <a href={`tel:${o.phone}`}>{o.phone}</a> : o.phone}
            </dd>
            <dt>العنوان</dt>
            <dd dir="auto">{o.address}</dd>
            <dt>المدينة / المنطقة</dt>
            <dd dir="auto">{o.area || "—"}</dd>
            <dt>ملاحظة التوصيل</dt>
            <dd dir="auto">{o.note || "—"}</dd>
          </dl>
          {can(me, "orders.edit") && (
            <details className="fold">
              <summary>تعديل معلومات الزبون</summary>
              <AdminForm action={editCustomer} submitLabel="حفظ">
                <input type="hidden" name="id" value={o.id} />
                <Field name="customerName" label="الاسم">
                  <input {...f("customerName")} defaultValue={o.customerName} dir="auto" maxLength={80} />
                </Field>
                <Field name="phone" label="الهاتف">
                  <input {...f("phone")} defaultValue={o.phone} dir="ltr" type="tel" maxLength={30} />
                </Field>
                <Field name="area" label="المدينة / المنطقة">
                  <input {...f("area")} defaultValue={o.area} dir="auto" maxLength={120} />
                </Field>
                <Field name="address" label="العنوان">
                  <input {...f("address")} defaultValue={o.address} dir="auto" maxLength={300} />
                </Field>
                <Field name="note" label="ملاحظة التوصيل">
                  <textarea {...f("note")} defaultValue={o.note} dir="auto" rows={2} maxLength={500} />
                </Field>
              </AdminForm>
            </details>
          )}
        </section>

        <section className="card">
          <h2>تفاصيل الطلب</h2>
          <dl className="dl">
            <dt>التاريخ</dt>
            <dd>{fmtDate(o.createdAt, true)}</dd>
            {items ? (
              <>
                <dt className="dl-wide">المنتجات</dt>
                <dd className="dl-wide">
                  <ul className="order-items">
                    {items.lines.map((l) => (
                      <li key={l.key}>
                        <span dir="auto">
                          {l.name}
                          {l.color && !l.name.includes(l.color) ? ` · ${l.color}` : ""}
                        </span>
                        <span className="oi-qty">× {l.qty}</span>
                        {items.priced && <strong>{m(l.priceCents! * l.qty)}</strong>}
                      </li>
                    ))}
                  </ul>
                  {items.priced && <small className="oi-note">الأسعار كما ظهرت للزبون (شاملة التوصيل)</small>}
                </dd>
                <dt>عدد القطع</dt>
                <dd>{o.quantity}</dd>
                {items.priced ? (
                  <>
                    <dt>مجموع الأسعار</dt>
                    <dd>{m(items.fullCents)}</dd>
                    {items.diffCents < 0 ? (
                      <>
                        <dt>خصم</dt>
                        <dd>−{m(-items.diffCents)} · توصيل واحد لكل الطلب</dd>
                      </>
                    ) : (
                      <>
                        <dt>التوصيل</dt>
                        <dd>{items.diffCents ? `+${m(items.diffCents)}` : "مشمول في السعر"}</dd>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <dt>التوصيل</dt>
                    <dd>{o.deliveryFeeCents ? m(o.deliveryFeeCents) : "مجاني"}</dd>
                  </>
                )}
              </>
            ) : (
              <>
                <dt>المنتج</dt>
                <dd dir="auto">{o.productName}</dd>
                <dt>اللون</dt>
                <dd dir="auto">{o.color}</dd>
                <dt>الكمية</dt>
                <dd>{o.quantity}</dd>
                {isOffer ? (
                  <>
                    <dt>سعر العرض</dt>
                    <dd>{m(o.totalCents - o.deliveryFeeCents)}</dd>
                  </>
                ) : (
                  <>
                    <dt>سعر القطعة</dt>
                    <dd>{m(o.unitPriceCents)}</dd>
                  </>
                )}
                <dt>التوصيل</dt>
                <dd>{o.deliveryFeeCents ? m(o.deliveryFeeCents) : isOffer ? "مشمول في العرض" : "مجاني"}</dd>
              </>
            )}
            <dt>الدفع</dt>
            <dd>
              نقداً عند الاستلام
              {o.status === "delivered" && seesSales(me.role) ? " · تم التحصيل" : ""}
            </dd>
            <dt>المخزن</dt>
            <dd>{o.readyAt ? `جاهز للاستلام · ${fmtDate(o.readyAt)}` : o.status === "confirmed" || o.status === "preparing" ? "قيد التجهيز" : "—"}</dd>
            <dt>شركة التوصيل</dt>
            <dd>{o.companyId ? (company?.name ?? "شركة محذوفة") : "—"}</dd>
            <dt>السائق</dt>
            <dd>
              {o.driverId ? (driver?.name ?? "سائق محذوف") : "غير مُسند"}
              {o.driverId ? (o.driverAcceptedAt ? " · قَبِل التوصيل" : " · بانتظار القبول") : ""}
            </dd>
            {o.deliveryNote && (
              <>
                <dt>ملاحظة السائق</dt>
                <dd dir="auto">{o.deliveryNote}</dd>
              </>
            )}
            {o.status === "failed" && o.failReason && (
              <>
                <dt>سبب فشل التوصيل</dt>
                <dd dir="auto">{o.failReason}</dd>
              </>
            )}
            {o.waStatus !== "unknown" && (
              <>
                <dt>واتساب</dt>
                <dd>
                  {o.waStatus === "opened" ? (
                    <span className="wa-state yes">فُتح واتساب برسالة الطلب</span>
                  ) : (
                    <span className="wa-state no">لم يفتح واتساب</span>
                  )}
                </dd>
              </>
            )}
          </dl>
          <div className="total-line">
            <span>{seesSales(me.role) ? "المبلغ المطلوب تحصيله" : "الإجمالي"}</span>
            <strong>{m(o.totalCents)}</strong>
          </div>
        </section>

        {can(me, "orders.status") && (
          <section className="card">
            <h2>تحديث الحالة</h2>
            <AdminForm action={setOrderStatus} submitLabel="حفظ الحالة">
              <input type="hidden" name="id" value={o.id} />
              <Field name="status" label="الحالة">
                <select {...f("status")} defaultValue={o.status}>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field name="failReason" label="سبب فشل التوصيل" hint="مطلوب فقط عند اختيار «فشل التوصيل».">
                <input {...f("failReason")} defaultValue={o.failReason} dir="auto" maxLength={400} />
              </Field>
              <Field name="customerMessage" label="رسالة للزبون (اختياري)" hint="تظهر للزبون في صفحة تتبّع الطلب مع الإشعار.">
                <input {...f("customerMessage")} dir="auto" maxLength={400} placeholder="مثال: سيصلك الطلب غداً صباحاً" />
              </Field>
              <Field name="adminNote" label="ملاحظة داخلية" hint="تظهر للفريق فقط، ولا يراها العميل.">
                <textarea {...f("adminNote")} rows={3} defaultValue={o.adminNote} maxLength={1000} dir="auto" />
              </Field>
            </AdminForm>
            <p className="a-hint">آخر تحديث: {fmtDate(o.statusUpdatedAt, true)}</p>
          </section>
        )}

        {can(me, "orders.assign") && (
          <section className="card">
            <h2>التوصيل</h2>
            {drivers.length === 0 && companies.length === 0 ? (
              <p className="muted">
                لا توجد شركة توصيل أو سائقون بعد.{me.role === "developer" && <> <Link href="/admin/accounts">أنشئ الحسابات</Link>.</>}
              </p>
            ) : (
              <AdminForm action={assignOrder} submitLabel={o.driverId || o.companyId ? "حفظ التغيير" : "إسناد"}>
                <input type="hidden" name="id" value={o.id} />
                {companies.length > 0 && (
                  <Field name="companyId" label="شركة التوصيل" hint="الشركة ترى الطلب وتختار له أحد سائقيها.">
                    <select {...f("companyId")} defaultValue={String(o.companyId)}>
                      <option value="0">بدون شركة</option>
                      {companies
                        .filter((c) => c.active || c.id === o.companyId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
                <Field name="driverId" label="السائق (اختياري)" hint="يرى السائق هذا الطلب فقط بعد إسناده إليه، ويصله إشعار.">
                  <select {...f("driverId")} defaultValue={String(o.driverId)}>
                    <option value="0">بدون سائق</option>
                    {drivers
                      .filter((d) => d.active || d.id === o.driverId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.parentId ? ` · ${companies.find((c) => c.id === d.parentId)?.name ?? ""}` : ""}
                          {d.active ? "" : " (موقوف)"}
                        </option>
                      ))}
                  </select>
                </Field>
              </AdminForm>
            )}
          </section>
        )}

        {(can(me, "customers.remind") || can(me, "customers.contact")) && (
          <section className="card">
            <h2>مراسلة الزبون</h2>
            <p className="a-hint" style={{ marginTop: -6 }}>
              تظهر الرسالة في صفحة تتبّع الطلب لدى الزبون ويصله إشعار إن فعّله. لا تحتاج واتساب.
            </p>
            <AdminForm action={sendCustomerMessage} submitLabel="إرسال">
              <input type="hidden" name="id" value={o.id} />
              <Field name="kind" label="النوع">
                <select {...f("kind")} defaultValue={can(me, "customers.remind") ? "remind" : "message"}>
                  {can(me, "customers.remind") && <option value="remind">تذكير</option>}
                  {can(me, "customers.contact") && <option value="message">رسالة بخصوص المنتج</option>}
                </select>
              </Field>
              <Field name="text" label="النص">
                <textarea {...f("text")} rows={3} maxLength={500} dir="auto" defaultValue={can(me, "customers.remind") ? reminder : ""} />
              </Field>
            </AdminForm>
          </section>
        )}

        <section className="card">
          <h2>سجل الطلب</h2>
          {events.length === 0 ? (
            <p className="muted">لا يوجد سجل لهذا الطلب (طلب قديم).</p>
          ) : (
            <ol className="history">
              {events.map((e) => (
                <li key={e.id} className={`h-${e.kind}`}>
                  <span className="h-dot" aria-hidden />
                  <div>
                    <strong>
                      {e.kind === "created"
                        ? "إنشاء الطلب"
                        : e.kind === "status"
                          ? (STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] ?? e.status)
                          : e.kind === "assign"
                            ? "إسناد سائق"
                            : e.kind === "accept"
                              ? "قبول التوصيل"
                              : e.kind === "ready"
                                ? "المخزن"
                                : e.kind === "remind"
                                  ? "تذكير للزبون"
                                  : e.kind === "message"
                                    ? "رسالة للزبون"
                                    : e.kind === "edit"
                                      ? "تعديل"
                                      : "ملاحظة"}
                    </strong>
                    <small>
                      {fmtDate(e.at, true)}
                      {e.actorName ? ` · ${e.actorName}` : e.actorRole === "customer" ? " · الزبون" : ""}
                      {isRole(e.actorRole) ? ` (${ROLE_SHORT[e.actorRole]})` : ""}
                    </small>
                    {e.detail && <p dir="auto">{e.detail}</p>}
                    {e.publicText && (
                      <p dir="auto" className="h-public">
                        للزبون: {e.publicText}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {can(me, "orders.editAll") && (
          <section className="card dev-card">
            <h2>أدوات المطوّر</h2>
            <details className="fold">
              <summary>تعديل المنتج والكمية والأسعار</summary>
              <AdminForm action={editOrderItems} submitLabel="حفظ التفاصيل">
                <input type="hidden" name="id" value={o.id} />
                <Field name="productName" label="المنتج">
                  <input {...f("productName")} defaultValue={o.productName} dir="auto" maxLength={200} />
                </Field>
                <div className="grid-2">
                  <Field name="color" label="اللون">
                    <input {...f("color")} defaultValue={o.color} dir="auto" maxLength={40} />
                  </Field>
                  <Field name="quantity" label="الكمية">
                    <input {...f("quantity")} defaultValue={o.quantity} inputMode="numeric" />
                  </Field>
                  <Field name="unitPrice" label="سعر القطعة">
                    <input {...f("unitPrice")} defaultValue={o.unitPriceCents / 100} inputMode="decimal" />
                  </Field>
                  <Field name="deliveryFee" label="التوصيل">
                    <input {...f("deliveryFee")} defaultValue={o.deliveryFeeCents / 100} inputMode="decimal" />
                  </Field>
                </div>
                <Field name="total" label="الإجمالي المطلوب تحصيله">
                  <input {...f("total")} defaultValue={o.totalCents / 100} inputMode="decimal" />
                </Field>
              </AdminForm>
            </details>
            {can(me, "orders.delete") && (
              <form action={deleteOrderForever} className="dev-delete">
                <input type="hidden" name="id" value={o.id} />
                <p className="a-hint">الحذف نهائي ولا يمكن التراجع عنه. تبقى نسخة منه في سجل التدقيق.</p>
                <ConfirmDelete label="حذف الطلب نهائياً" />
              </form>
            )}
          </section>
        )}
      </div>
    </>
  );
}

type Breakdown = {
  lines: {
    key: string;
    name: string;
    color: string;
    qty: number;
    priceCents?: number;
  }[];
  /** every line has its price, so the prices + the difference add up to the total */
  priced: boolean;
  fullCents: number;
  /** total − sum of shown prices: negative = one delivery for the whole order, positive = delivery added */
  diffCents: number;
};

/** «سلتي» orders: one line per product. Orders before 2026-12-08 have no stored prices; today's prices are used only if they give exactly the saved total. */
function cartBreakdown(
  o: NonNullable<Awaited<ReturnType<typeof getOrder>>>,
  rack: Awaited<ReturnType<typeof getRack>>,
  extras: Awaited<ReturnType<typeof getCustomProducts>>,
  salad: Awaited<ReturnType<typeof getProduct>> | null,
  settings: Awaited<ReturnType<typeof getSettings>> | null,
): Breakdown | null {
  if (!o.cartItems.length) return null;
  const sum = (ls: { qty: number; priceCents?: number }[]) => ls.reduce((t, l) => t + (l.priceCents ?? 0) * l.qty, 0);
  let lines: Breakdown["lines"] = o.cartItems.map((l) => ({ ...l }));
  if (lines.every((l) => l.priceCents !== undefined)) {
    const full = sum(lines);
    return {
      lines,
      priced: true,
      fullCents: full,
      diffCents: o.totalCents - full,
    };
  }
  if (settings) {
    const now = o.cartItems.map((l) => {
      if (l.key === "rack")
        return {
          price: rack.price,
          incl: rack.includesDelivery,
          all: rack.includesDelivery,
        };
      if (l.key.startsWith("salad:") && salad)
        return {
          price: salad.price,
          incl: settings.priceIncludesDelivery,
          all: false,
        };
      const x = l.key.startsWith("x:") ? extras.find((p) => p.id === l.key.slice(2)) : undefined;
      return x ? { price: x.price, incl: x.includesDelivery, all: x.includesDelivery } : null;
    });
    if (now.every(Boolean)) {
      const priced = now.map((p, i) => ({
        qty: o.cartItems[i].qty,
        priceCents: toCents(p!.price),
        incl: p!.incl,
        inclAll: p!.all,
      }));
      const matches = DELIVERY_ZONES.some(
        (z) => cartTotals(priced, toCents(settings.deliveryFee), zoneFee(settings, z.key), toCents(settings.freeDeliveryFrom)).totalCents === o.totalCents,
      );
      if (matches) {
        lines = lines.map((l, i) => ({
          ...l,
          priceCents: priced[i].priceCents,
        }));
        const full = sum(lines);
        return {
          lines,
          priced: true,
          fullCents: full,
          diffCents: o.totalCents - full,
        };
      }
    }
  }
  return { lines, priced: false, fullCents: 0, diffCents: 0 };
}
