import Link from "next/link";
import { ordersVisibleSince, seesSales } from "@/lib/roles";
import { can, greetName, requirePerm } from "@/lib/auth";
import { listStaff } from "@/lib/ops";
import { canConfirm } from "@/lib/queue";
import { IcPhone, IcPlus, IcTrash } from "../icons";
import { countOrdersBefore, countWhatsappNotOpened, getCustomProducts, getProduct, getRack, getSettings, listOrders, orderStats, waMarkCounts } from "@/lib/db";
import { findDuplicateGroups } from "@/lib/duplicates";
import { BULK_SHIP_FROM, ORDER_STATUSES, STATUS_LABEL, formatMoney, isStatus, isValidCurrency, orderWhatsappText } from "@/lib/content";
import { CountUp, Tilt } from "../LiveTools";
import { IcSearch } from "../icons";
import { SwipeOrders } from "../SwipeOrders";
import { ConfirmDelete } from "../ConfirmDelete";
import { deleteAllOrdersForever, deleteOldOrdersForever, shipAllOrders } from "../staff-actions";
import { WaTeams } from "../WaTeams";
import { ConfirmShipAll } from "../ConfirmShipAll";
import { LiveVisitors } from "../LiveVisitors";
import { LiveSearch } from "../LiveSearch";
import { Welcome } from "../Welcome";
import { KEEP_DAYS, dayKey, fmtDate, keepFromIso } from "../fmt";
import { KeepDaysCleaner } from "../KeepDaysCleaner";
import { orderPics, type OrderPic } from "@/lib/stock";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    welcome?: string;
    n?: string;
    wa?: string;
    team?: string;
  }>;
}) {
  const me = await requirePerm("orders.view");
  const visibleSince = ordersVisibleSince(me.role); // non-developer: only today's orders (resets 00:00 Israel time)
  const manager = can(me, "reports.view");
  const sp = await searchParams;
  const status = isStatus(sp.status) ? sp.status : "all";
  // searching is its own permission for employees
  const q = can(me, "orders.search") ? (sp.q ?? "").slice(0, 80) : "";
  const waMissing = sp.wa === "0";
  // «وصلت» / «ما وصلت» teams: every account that opens this page (person 2026-12-22)
  const team = sp.team === "yes" || sp.team === "no" ? sp.team : undefined;
  const PAGE = 40; // more on «عرض المزيد»; 200 cards at once were too heavy for a phone
  const shown = Math.max(PAGE, Math.floor(Number(sp.n) || PAGE));

  let data;
  try {
    const [stats, orders, product, settings, rack, extras, waMissingCount, staff, marks] = await Promise.all([
      orderStats(new Date(Date.now() - 2 * 86400000).toISOString(), visibleSince),
      listOrders({ status, q, limit: shown + 1, waMissing, waReceived: team, createdSince: visibleSince }),
      getProduct(),
      getSettings(),
      getRack(),
      getCustomProducts().catch(() => []),
      countWhatsappNotOpened(visibleSince).catch(() => 0),
      manager ? listStaff().catch(() => []) : Promise.resolve([]),
      waMarkCounts({ q, waMissing, createdSince: visibleSince }),
    ]);
    const dupExtra = manager
      ? await findDuplicateGroups()
          .then((g) => g.reduce((n, x) => n + x.extra.length, 0))
          .catch(() => 0)
      : 0;
    data = { stats, orders, product, settings, dupExtra, rack, extras, waMissingCount, staff, marks };
  } catch (err) {
    console.error("admin orders", err);
    return (
      <div className="soft-card">
        <h1>تعذّر تحميل الطلبات</h1>
        <p>أعد تحميل الصفحة بعد قليل.</p>
      </div>
    );
  }
  const { stats, product, settings, dupExtra, rack, extras, waMissingCount, staff, marks } = data;
  const driverName = new Map(staff.map((u) => [u.id, u.name]));
  const hasMore = data.orders.length > shown;
  const orders = hasMore ? data.orders.slice(0, shown) : data.orders;
  const pics = await orderPics(orders).catch(() => new Map<number, OrderPic[]>());
  const counts = stats.counts;
  const totalCount = stats.total;
  const isDev = me.role === "developer" && can(me, "orders.delete");
  const keepCounts = isDev
    ? await Promise.all(KEEP_DAYS.map(async (days) => ({ days, count: await countOrdersBefore(keepFromIso(days)).catch(() => 0) })))
    : [];
  const today = dayKey(new Date());
  const todayCount = stats.recentCreated.filter((d) => dayKey(d) === today).length;
  const newCount = counts.new ?? 0;
  const hello =
    (newCount > 0 ? `لديك ${newCount} ${newCount === 1 ? "طلب جديد" : "طلبات جديدة"} بانتظار التأكيد` : "لا توجد طلبات جديدة بانتظارك") +
    (todayCount > 0 ? ` · ${todayCount} اليوم` : "");
  const shipAllCount = BULK_SHIP_FROM.reduce((n, s) => n + (counts[s] ?? 0), 0);
  const openCount = totalCount - (counts.delivered ?? 0) - (counts.cancelled ?? 0);
  const toCollect = Object.entries(stats.cents)
    .filter(([s]) => s !== "delivered" && s !== "cancelled")
    .reduce((sum, [, c]) => sum + c, 0);
  const delivered = stats.cents.delivered ?? 0;
  const cur = settings.currencyCode;
  const money = (c: number) => (isValidCurrency(cur) ? formatMoney(c, cur) : String(c / 100));
  const orderingClosed = !(product.price > 0 && isValidCurrency(cur));

  // numbers on the three team buttons follow the chosen status, like the list itself
  const inStatus = marks.filter((m) => (status === "all" ? m.status !== "cancelled" : m.status === status));
  const sumOf = (list: typeof marks) => list.reduce((n, m) => n + m.n, 0);
  const teamCounts = {
    all: sumOf(inStatus),
    yes: sumOf(inStatus.filter((m) => m.mark === "yes")),
    no: sumOf(inStatus.filter((m) => m.mark === "no")),
  };
  // inside a team the status chips count that team only
  const chipCount = (s: string) => (team ? sumOf(marks.filter((m) => m.mark === team && m.status === s)) : (counts[s] ?? 0));
  const chipAll = team ? sumOf(marks.filter((m) => m.mark === team && m.status !== "cancelled")) : totalCount - (counts.cancelled ?? 0);
  const teamHref = (t?: "yes" | "no") => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    if (waMissing) params.set("wa", "0");
    if (t) params.set("team", t);
    const qs = params.toString();
    return `/admin${qs ? `?${qs}` : ""}`;
  };

  const tab = (s: string) => {
    const params = new URLSearchParams();
    if (s !== "all") params.set("status", s);
    if (q) params.set("q", q);
    if (waMissing) params.set("wa", "0");
    if (team) params.set("team", team);
    const qs = params.toString();
    return `/admin${qs ? `?${qs}` : ""}`;
  };
  const more = () => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    if (waMissing) params.set("wa", "0");
    if (team) params.set("team", team);
    params.set("n", String(shown + PAGE));
    return `/admin?${params.toString()}`;
  };

  return (
    <>
      <Welcome name={greetName(me)} signedIn={sp.welcome === "1"} summary={hello} />
      <div className="page-head">
        <div>
          <p className="eyebrow">أهلاً <bdi>{greetName(me)}</bdi></p>
          <h1>الطلبات</h1>
        </div>
        <LiveVisitors />
        {can(me, "orders.create") && (
          <Link href="/admin/orders/new" className="a-btn a-btn-primary">
            <IcPlus /> طلب جديد
          </Link>
        )}
      </div>

      {canConfirm(me) && newCount > 0 && (
        <Link href="/admin/next" className="cq-door">
          <span className="td-ic">
            <IcPhone />
          </span>
          <span className="td-t">
            <b>دورك الآن</b>
            <small>أكّد الطلبات الجديدة واحداً بعد واحد</small>
          </span>
          <span className="td-go">ابدأ · {newCount}</span>
        </Link>
      )}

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

      {isDev && totalCount > 0 && (
        <details className="dev-tools">
          <summary>
            <span className="dev-tools-icon" aria-hidden>
              <IcTrash />
            </span>
            <span className="dev-tools-title">
              تنظيف الطلبات
              <small>للمطوّر فقط · الحذف نهائي</small>
            </span>
            <span className="dev-tools-chev" aria-hidden>
              ‹
            </span>
          </summary>
          <div className="dev-tools-body">
            <KeepDaysCleaner counts={keepCounts} action={deleteOldOrdersForever} />
            <div className="dev-tool">
              <div className="dev-tool-text">
                <strong>كل الطلبات</strong>
                <span>يحذف جميع الطلبات بدون استثناء.</span>
              </div>
              <span className="dev-tool-count">{totalCount}</span>
              <form action={deleteAllOrdersForever}>
                <ConfirmDelete label="حذف الكل" armedLabel="اضغط مرة أخرى للتأكيد" />
              </form>
            </div>
          </div>
        </details>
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
        {seesSales(me.role) && (
        <>
        <Tilt className="stat">
          <span className="stat-label">للتحصيل عند التسليم</span>
          <span className="stat-value stat-money">{money(toCollect)}</span>
          <span className="stat-foot">{openCount} طلب مفتوح</span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">تم تحصيله</span>
          <span className="stat-value stat-money">{money(delivered)}</span>
          <span className="stat-foot">{counts.delivered ?? 0} طلب تم توصيله</span>
        </Tilt>
        </>
        )}
      </section>
      )}

      {can(me, "orders.status") && shipAllCount > 0 && (
        <form action={shipAllOrders} className="ship-all-row">
          <ConfirmShipAll count={shipAllCount} />
        </form>
      )}

      {totalCount > 0 && (
        <WaTeams team={team} counts={teamCounts} hrefs={{ all: teamHref(), yes: teamHref("yes"), no: teamHref("no") }} />
      )}

      <div className="toolbar">
        <nav className="chips" aria-label="تصفية حسب الحالة">
          {(waMissingCount > 0 || waMissing) && (
            <Link
              href={(() => {
                const params = new URLSearchParams();
                if (status !== "all") params.set("status", status);
                if (q) params.set("q", q);
                if (!waMissing) params.set("wa", "0");
                if (team) params.set("team", team);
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
            الكل <span>{chipAll}</span>
          </Link>
          {ORDER_STATUSES.map((s) => (
            <Link key={s} href={tab(s)} aria-current={status === s ? "page" : undefined} className={`chip-${s}`}>
              {STATUS_LABEL[s]} <span>{chipCount(s)}</span>
            </Link>
          ))}
        </nav>
        {can(me, "orders.search") && (
        <form className="search" role="search" action="/admin">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          {waMissing && <input type="hidden" name="wa" value="0" />}
          {team && <input type="hidden" name="team" value={team} />}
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
          ) : team && teamCounts[team] === 0 && !q ? (
            <>
              <h2>{team === "yes" ? "لا توجد طلبات في «وصلت»" : "لا توجد طلبات في «ما وصلت»"}</h2>
              <p>
                اضغط «{team === "yes" ? "وصلت" : "ما وصلت"}» على أي طلب في <Link href={teamHref()}>الكل</Link> فينتقل إلى هنا.
              </p>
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
            canMark
            canSend={can(me, "customers.whatsapp")}
            showPhone={me.role === "employee"}
            team={team}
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
              waReceived: o.waReceived,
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
