import Link from "next/link";
import { can, requirePerm } from "@/lib/auth";
import { listStaff } from "@/lib/ops";
import { IcPlus } from "../icons";
import { countWhatsappNotOpened, getCustomProducts, getProduct, getRack, getSettings, listOrders, orderStats } from "@/lib/db";
import { findDuplicateGroups } from "@/lib/duplicates";
import { ORDER_STATUSES, STATUS_LABEL, formatMoney, isStatus, isValidCurrency, orderWhatsappText } from "@/lib/content";
import { CountUp, Tilt } from "../LiveTools";
import { IcSearch } from "../icons";
import { SwipeOrders } from "../SwipeOrders";
import { LiveVisitors } from "../LiveVisitors";
import { LiveSearch } from "../LiveSearch";
import { Welcome } from "../Welcome";
import { dayKey, fmtDate } from "../fmt";
import { orderPics, type OrderPic } from "@/lib/stock";
import { ordersSince } from "@/lib/ops";
import { CountMoney, SalesChart, type SalesDay } from "../SalesChart";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    welcome?: string;
    n?: string;
    wa?: string;
  }>;
}) {
  const me = await requirePerm("orders.view");
  const manager = can(me, "reports.view");
  const sp = await searchParams;
  const status = isStatus(sp.status) ? sp.status : "all";
  // searching is its own permission for employees
  const q = can(me, "orders.search") ? (sp.q ?? "").slice(0, 80) : "";
  const waMissing = sp.wa === "0";
  const PAGE = 200;
  const shown = Math.max(PAGE, Math.floor(Number(sp.n) || PAGE));

  let data;
  try {
    const [stats, orders, product, settings, rack, extras, waMissingCount, staff] = await Promise.all([
      orderStats(new Date(Date.now() - 2 * 86400000).toISOString()),
      listOrders({ status, q, limit: shown + 1, waMissing }),
      getProduct(),
      getSettings(),
      getRack(),
      getCustomProducts().catch(() => []),
      countWhatsappNotOpened().catch(() => 0),
      manager ? listStaff().catch(() => []) : Promise.resolve([]),
    ]);
    // sales for the chart: the last 60 days (30 shown + 30 to compare with)
    const sales = manager ? await ordersSince(new Date(Date.now() - 61 * 86400000).toISOString()).catch(() => []) : [];
    const dupExtra = manager
      ? await findDuplicateGroups()
          .then((g) => g.reduce((n, x) => n + x.extra.length, 0))
          .catch(() => 0)
      : 0;
    data = { stats, orders, product, settings, dupExtra, rack, extras, waMissingCount, staff, sales };
  } catch (err) {
    console.error("admin orders", err);
    return (
      <div className="soft-card">
        <h1>تعذّر تحميل الطلبات</h1>
        <p>أعد تحميل الصفحة بعد قليل.</p>
      </div>
    );
  }
  const { stats, product, settings, dupExtra, rack, extras, waMissingCount, staff, sales } = data;
  const salesDays: SalesDay[] = [];
  for (let i = 59; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    salesDays.push({ key: dayKey(d), label: d.toLocaleDateString("ar-u-nu-latn", { day: "numeric", month: "numeric", timeZone: "Asia/Jerusalem" }), cents: 0, n: 0 });
  }
  const dayIndex = new Map(salesDays.map((d, i) => [d.key, i]));
  for (const o of sales) {
    if (o.status === "cancelled") continue;
    const i = dayIndex.get(dayKey(o.createdAt));
    if (i === undefined) continue;
    salesDays[i].cents += o.totalCents;
    salesDays[i].n++;
  }
  const driverName = new Map(staff.map((u) => [u.id, u.name]));
  const hasMore = data.orders.length > shown;
  const orders = hasMore ? data.orders.slice(0, shown) : data.orders;
  const pics = await orderPics(orders).catch(() => new Map<number, OrderPic[]>());
  const counts = stats.counts;
  const totalCount = stats.total;
  const today = dayKey(new Date());
  const todayCount = stats.recentCreated.filter((d) => dayKey(d) === today).length;
  const openCount = totalCount - (counts.delivered ?? 0) - (counts.cancelled ?? 0);
  const toCollect = Object.entries(stats.cents)
    .filter(([s]) => s !== "delivered" && s !== "cancelled")
    .reduce((sum, [, c]) => sum + c, 0);
  const delivered = stats.cents.delivered ?? 0;
  const cur = settings.currencyCode;
  const money = (c: number) => (isValidCurrency(cur) ? formatMoney(c, cur) : String(c / 100));
  const orderingClosed = !(product.price > 0 && isValidCurrency(cur));

  const tab = (s: string) => {
    const params = new URLSearchParams();
    if (s !== "all") params.set("status", s);
    if (q) params.set("q", q);
    if (waMissing) params.set("wa", "0");
    const qs = params.toString();
    return `/admin${qs ? `?${qs}` : ""}`;
  };
  const more = () => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    if (waMissing) params.set("wa", "0");
    params.set("n", String(shown + PAGE));
    return `/admin?${params.toString()}`;
  };

  return (
    <>
      {sp.welcome === "1" && (
        <Welcome storeName={settings.storeName} newCount={counts.new ?? 0} todayCount={todayCount} />
      )}
      <div className="page-head">
        <div>
          <p className="eyebrow">نظرة عامة</p>
          <h1>الطلبات</h1>
        </div>
        {manager && <LiveVisitors />}
        {can(me, "orders.create") && (
          <Link href="/admin/orders/new" className="a-btn a-btn-primary">
            <IcPlus /> طلب جديد
          </Link>
        )}
      </div>

      {manager && orderingClosed && (
        <Link href="/admin/product" className="nudge">
          <span className="nudge-dot" aria-hidden />
          أضف سعر المنتج لفتح الطلبات في المتجر
          <span className="nudge-go" aria-hidden>
            ←
          </span>
        </Link>
      )}

      {dupExtra > 0 && (
        <Link href="/admin/orders/duplicates" className="nudge">
          <span className="nudge-dot" aria-hidden />
          يوجد {dupExtra} طلب مكرر، اضغط لمراجعتها{can(me, "orders.delete") ? " وحذف الزائد" : ""}
          <span className="nudge-go" aria-hidden>
            ←
          </span>
        </Link>
      )}

      {manager && (
      <section className="stats" aria-label="ملخص">
        <Tilt className="stat stat-hot">
          <span className="stat-label">طلبات جديدة</span>
          <span className="stat-value">
            <CountUp value={counts.new ?? 0} />
          </span>
          <span className="stat-foot">بانتظار التأكيد</span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">طلبات اليوم</span>
          <span className="stat-value">
            <CountUp value={todayCount} />
          </span>
          <span className="stat-foot">من أصل {totalCount} طلب</span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">للتحصيل عند التسليم</span>
          <span className="stat-value stat-money">{isValidCurrency(cur) ? <CountMoney cents={toCollect} currency={cur} /> : money(toCollect)}</span>
          <span className="stat-foot">{openCount} طلب مفتوح</span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">تم تحصيله</span>
          <span className="stat-value stat-money">{isValidCurrency(cur) ? <CountMoney cents={delivered} currency={cur} /> : money(delivered)}</span>
          <span className="stat-foot">{counts.delivered ?? 0} طلب تم توصيله</span>
        </Tilt>
      </section>
      )}

      {manager && isValidCurrency(cur) && <SalesChart days={salesDays} currency={cur} />}

      <div className="toolbar">
        <nav className="chips" aria-label="تصفية حسب الحالة">
          {(waMissingCount > 0 || waMissing) && (
            <Link
              href={(() => {
                const params = new URLSearchParams();
                if (status !== "all") params.set("status", status);
                if (q) params.set("q", q);
                if (!waMissing) params.set("wa", "0");
                const qs = params.toString();
                return `/admin${qs ? `?${qs}` : ""}`;
              })()}
              className="wa-filter"
              aria-pressed={waMissing}
            >
              لم يفتح واتساب <span>{waMissingCount}</span>
              {waMissing && <b aria-hidden> ✕</b>}
            </Link>
          )}
          <Link href={tab("all")} aria-current={status === "all" ? "page" : undefined}>
            الكل <span>{totalCount - (counts.cancelled ?? 0)}</span>
          </Link>
          {ORDER_STATUSES.map((s) => (
            <Link key={s} href={tab(s)} aria-current={status === s ? "page" : undefined} className={`chip-${s}`}>
              {STATUS_LABEL[s]} <span>{counts[s] ?? 0}</span>
            </Link>
          ))}
        </nav>
        {can(me, "orders.search") && (
        <form className="search" role="search" action="/admin">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          {waMissing && <input type="hidden" name="wa" value="0" />}
          <label htmlFor="q" className="sr-only">
            ابحث في الطلبات
          </label>
          <IcSearch />
          <LiveSearch initial={q} placeholder="ابحث بالاسم أو الهاتف أو رقم الطلب" />
        </form>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          {totalCount === 0 ? (
            <>
              <h2>لا توجد طلبات بعد</h2>
              <p>ستظهر هنا طلبات الدفع عند الاستلام فور وصولها، مع إشعار على هاتفك.</p>
            </>
          ) : (
            <>
              <h2>لا توجد نتائج</h2>
              <p>
                جرّب حالة أخرى أو <Link href="/admin">امسح البحث</Link>.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          <SwipeOrders
            canCopy={can(me, "orders.copy")}
            canCall={can(me, "customers.call")}
            rows={orders.map((o) => ({
              id: o.id,
              ref: o.ref,
              name: o.customerName,
              meta: fmtDate(o.createdAt),
              area: o.area,
              item: `${o.quantity} × ${o.color}`,
              total: formatMoney(o.totalCents, o.currency),
              status: o.status,
              statusLabel: STATUS_LABEL[o.status],
              phone: o.phone,
              waText: orderWhatsappText(o, rack, extras),
              waStatus: o.waStatus,
              driver: manager && o.driverId ? driverName.get(o.driverId) ?? "سائق محذوف" : "",
              pics: pics.get(o.id),
            }))}
          />
          {hasMore && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                margin: "18px 0",
              }}
            >
              <Link href={more()} className="a-btn" scroll={false}>
                عرض المزيد من الطلبات
              </Link>
            </div>
          )}
        </>
      )}
    </>
  );
}
