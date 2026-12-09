import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePerm, can } from "@/lib/auth";
import { getSettings, orderStats } from "@/lib/db";
import { cashByDriver, deliveredSince, driverStats, listStaff, ordersSince } from "@/lib/ops";
import { shopDayStart, shopWeekStart } from "@/lib/shoptime";
import { ORDER_STATUSES, STATUS_LABEL, formatMoney } from "@/lib/content";
import { dayKey } from "../../fmt";
import { CountUp, Tilt } from "../../LiveTools";
import { IcShield } from "../../icons";
import { seesSales } from "@/lib/roles";

export default async function ReportsPage() {
  const me = await requirePerm("reports.view");
  if (me.role !== "developer") redirect("/admin"); // «التقارير» is developer only (person 2026-12-09)
  const sales = seesSales(me.role); // money totals: developer only
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const dayStart = shopDayStart(0);
  const weekStart = shopWeekStart();
  const [stats, recent, settings, dstats, staff, dDay, dWeek, cashDay, cashWeek] = await Promise.all([
    orderStats(new Date(Date.now() - 2 * 86400000).toISOString()),
    ordersSince(since < weekStart ? since : weekStart),
    getSettings(),
    driverStats().catch(() => []),
    listStaff().catch(() => []),
    deliveredSince(dayStart),
    deliveredSince(weekStart),
    cashByDriver(dayStart),
    cashByDriver(weekStart),
  ]);
  const period = (start: string) => {
    const list = recent.filter((o) => o.createdAt >= start && o.status !== "cancelled");
    const products = new Map<string, number>();
    for (const o of list) products.set(o.productName, (products.get(o.productName) ?? 0) + 1);
    return { count: list.length, cents: list.reduce((n, o) => n + o.totalCents, 0), products: [...products.entries()].sort((a, b) => b[1] - a[1]) };
  };
  const today = period(dayStart);
  const week = period(weekStart);
  const cashDrivers = [...new Set([...cashDay, ...cashWeek].map((c) => c.driverId))];
  const cur = settings.currencyCode;
  const money = (c: number) => formatMoney(c, cur);
  // last 14 days, shop time
  const days: { key: string; label: string; n: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    days.push({ key: dayKey(d), label: d.toLocaleDateString("ar-u-nu-latn", { day: "numeric", month: "numeric", timeZone: "Asia/Jerusalem" }), n: 0 });
  }
  for (const o of recent) {
    const k = dayKey(o.createdAt);
    const d = days.find((x) => x.key === k);
    if (d) d.n++;
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  const byProduct = new Map<string, { n: number; cents: number }>();
  for (const o of recent) {
    if (o.status === "cancelled") continue;
    const p = byProduct.get(o.productName) ?? { n: 0, cents: 0 };
    p.n++;
    p.cents += o.totalCents;
    byProduct.set(o.productName, p);
  }
  const name = new Map(staff.map((u) => [u.id, u.name]));
  const delivered30 = recent.filter((o) => o.status === "delivered");

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">آخر 30 يوماً</p>
          <h1>التقارير</h1>
        </div>
        {can(me, "audit.view") && (
          <Link href="/admin/audit" className="a-btn">
            <IcShield /> سجل التدقيق
          </Link>
        )}
      </div>

      <div className="detail-grid sales-grid">
        {[
          { title: "مبيعات اليوم", p: today, d: dDay },
          { title: "مبيعات هذا الأسبوع", p: week, d: dWeek },
        ].map(({ title, p, d }) => (
          <section key={title} className="card sales-card">
            <h2>{title}</h2>
            <div className="sales-big">
              <span>
                <b>
                  <CountUp value={p.count} />
                </b>
                طلب جديد
              </span>
              {sales && (
              <span>
                <b>{money(p.cents)}</b>
                قيمة الطلبات
              </span>
              )}
              {sales ? (
              <span>
                <b>{money(d.cents)}</b>
                تم تحصيله ({d.orders})
              </span>
              ) : (
              <span>
                <b>
                  <CountUp value={d.orders} />
                </b>
                تم توصيله
              </span>
              )}
            </div>
            {p.products.length > 0 && (
              <dl className="dl">
                {p.products.map(([name, n]) => (
                  <div key={name} style={{ display: "contents" }}>
                    <dt dir="auto">{name}</dt>
                    <dd>{n}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>

      <section className="stats" aria-label="ملخص">
        <Tilt className="stat stat-hot">
          <span className="stat-label">طلبات آخر 30 يوماً</span>
          <span className="stat-value">
            <CountUp value={recent.length} />
          </span>
          <span className="stat-foot">من أصل {stats.total} طلب</span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">تم توصيلها (30 يوماً)</span>
          <span className="stat-value">
            <CountUp value={delivered30.length} />
          </span>
          {sales && <span className="stat-foot">{money(delivered30.reduce((n, o) => n + o.totalCents, 0))}</span>}
        </Tilt>
        {sales && (
        <Tilt className="stat">
          <span className="stat-label">كل ما تم تحصيله</span>
          <span className="stat-value stat-money">{money(stats.cents.delivered ?? 0)}</span>
          <span className="stat-foot">{stats.counts.delivered ?? 0} طلب</span>
        </Tilt>
        )}
        <Tilt className="stat">
          <span className="stat-label">فشل / ملغي</span>
          <span className="stat-value">
            <CountUp value={(stats.counts.failed ?? 0) + (stats.counts.cancelled ?? 0)} />
          </span>
          <span className="stat-foot">
            {stats.counts.failed ?? 0} فشل · {stats.counts.cancelled ?? 0} ملغي
          </span>
        </Tilt>
      </section>

      <div className="detail-grid">
        <section className="card">
          <h2>الطلبات يومياً (14 يوماً)</h2>
          <div className="bars" role="img" aria-label="عدد الطلبات في كل يوم">
            {days.map((d) => (
              <div key={d.key} className="bar" title={`${d.label}: ${d.n}`}>
                <span className="bar-n">{d.n || ""}</span>
                <span className="bar-fill" style={{ height: `${(d.n / max) * 100}%` }} />
                <span className="bar-l">{d.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>حسب الحالة (كل الطلبات)</h2>
          <dl className="dl">
            {ORDER_STATUSES.map((s) => (
              <div key={s} style={{ display: "contents" }}>
                <dt>
                  <span className={`badge badge-${s}`}>{STATUS_LABEL[s]}</span>
                </dt>
                <dd>
                  {stats.counts[s] ?? 0}
                  {sales && <> · {money(stats.cents[s] ?? 0)}</>}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card">
          <h2>حسب المنتج (30 يوماً)</h2>
          {byProduct.size === 0 ? (
            <p className="muted">لا توجد طلبات.</p>
          ) : (
            <dl className="dl">
              {[...byProduct.entries()]
                .sort((a, b) => b[1].n - a[1].n)
                .map(([p, v]) => (
                  <div key={p} style={{ display: "contents" }}>
                    <dt dir="auto">{p}</dt>
                    <dd>
                      {v.n}
                      {sales && <> · {money(v.cents)}</>}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
        </section>

        {sales && (
        <section className="card">
          <h2>تحصيل السائقين</h2>
          {cashDrivers.length === 0 ? (
            <p className="muted">لا يوجد تحصيل هذا الأسبوع بعد.</p>
          ) : (
            <dl className="dl">
              {cashDrivers.map((id) => {
                const d = cashDay.find((c) => c.driverId === id);
                const w = cashWeek.find((c) => c.driverId === id);
                return (
                  <div key={id} style={{ display: "contents" }}>
                    <dt dir="auto">{name.get(id) ?? "سائق محذوف"}</dt>
                    <dd>
                      {sales
                        ? `اليوم ${money(d?.cents ?? 0)} (${d?.orders ?? 0}) · الأسبوع ${money(w?.cents ?? 0)} (${w?.orders ?? 0})`
                        : `اليوم ${d?.orders ?? 0} طلب · الأسبوع ${w?.orders ?? 0} طلب`}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>
        )}

        <section className="card">
          <h2>السائقون</h2>
          {dstats.length === 0 ? (
            <p className="muted">لم يُسند أي طلب لسائق بعد.</p>
          ) : (
            <dl className="dl">
              {dstats.map((d) => (
                <div key={d.driverId} style={{ display: "contents" }}>
                  <dt dir="auto">{name.get(d.driverId) ?? "سائق محذوف"}</dt>
                  <dd>
                    مفتوحة {d.open} · تم {d.delivered} · فشل {d.failed}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </>
  );
}
