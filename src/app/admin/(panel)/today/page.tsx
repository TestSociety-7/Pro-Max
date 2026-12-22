import Link from "next/link";
import { redirect } from "next/navigation";
import { greetName, requirePerm } from "@/lib/auth";
import { bundleLive, liveDiscount, liveOffers, offerEndMs } from "@/lib/content";
import { getBundle, getCustomProducts, getDiscounts, getOffers, getProduct, getRack, orderStats } from "@/lib/db";
import { findDuplicateGroups } from "@/lib/duplicates";
import { callQueue } from "@/lib/queue";
import { ordersVisibleSince } from "@/lib/roles";
import { stockOverview } from "@/lib/stock";
import { dayKey, leftText } from "../../fmt";
import { IcBox, IcClock, IcCopy, IcGift, IcPhone, IcPlus, IcStore } from "../../icons";
import { LiveVisitors } from "../../LiveVisitors";
import { CountUp, Tilt } from "../../LiveTools";
import { Welcome } from "../../Welcome";

export const metadata = { title: "اليوم" };

const DAY = 86_400_000;
const LOW = 5;
const orders = (n: number) => (n === 1 ? "طلب واحد" : n === 2 ? "طلبان" : `${n} ${n <= 10 ? "طلبات" : "طلباً"}`);

/** «اليوم» (person 2026-12-22): what needs the owner now, each with one tap to it. No money totals here. */
export default async function TodayPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await requirePerm("orders.view");
  if (me.role !== "owner" && me.role !== "developer") redirect("/admin");
  const now = Date.now();
  const [sp, stats, queue, salad, rack, extras, offers, bundle, sales, stock, dup] = await Promise.all([
    searchParams,
    orderStats(new Date(now - 2 * DAY).toISOString(), ordersVisibleSince(me.role)),
    callQueue(me, now),
    getProduct(),
    getRack(),
    getCustomProducts(),
    getOffers(),
    getBundle(),
    getDiscounts(),
    stockOverview([]).catch(() => []),
    findDuplicateGroups()
      .then((g) => g.reduce((n, x) => n + x.extra.length, 0))
      .catch(() => 0),
  ]);
  const today = stats.recentCreated.filter((d) => dayKey(d) === dayKey(new Date())).length;
  const fresh = stats.counts.new ?? 0;
  const products = [{ key: "salad", ...salad }, { key: "rack", ...rack }, ...extras.map((x) => ({ ...x, key: x.id }))].filter((p) => p.enabled);
  const out = products.filter((p) => p.availability === "sold_out");
  const low = stock.filter((s) => s.qty <= LOW && !out.some((p) => s.key === p.key || s.key === `x:${p.key}` || s.key.startsWith(`${p.key}:`)));
  // offers and discounts that end within two days
  const ending = [
    ...liveOffers(offers, now).map((o) => ({ name: o.title, end: offerEndMs(o) })),
    ...(bundleLive(bundle, now) ? [{ name: bundle.title, end: offerEndMs(bundle) }] : []),
    ...products.flatMap((p) => {
      const d = liveDiscount(sales[p.key], p.price, now);
      return d ? [{ name: `تخفيض ${p.name}`, end: d.endsAt }] : [];
    }),
  ]
    .filter((x) => x.end - now < 2 * DAY)
    .sort((a, b) => a.end - b.end);

  const todo = [
    fresh > 0 && {
      href: "/admin/next",
      Icon: IcPhone,
      hot: true,
      title: `${orders(fresh)} بانتظار التأكيد`,
      line: queue.waiting.length ? `${queue.due.length} للاتصال الآن، و${queue.waiting.length} لوقت لاحق` : "اتصل بالزبائن وأكّد طلباً بعد طلب",
      go: "ابدأ",
    },
    dup > 0 && { href: "/admin/orders/duplicates", Icon: IcCopy, title: `${orders(dup)} مكرر`, line: "راجعها قبل التجهيز", go: "راجع" },
    out.length > 0 && { href: "/admin/products", Icon: IcBox, title: out.length === 1 ? "منتج نفدت كميته" : `${out.length} منتجات نفدت كميتها`, line: out.map((p) => p.name).join("، "), go: "افتح" },
    low.length > 0 && { href: "/admin/products", Icon: IcBox, title: "كمية قليلة في المخزن", line: low.map((s) => `${s.label}: ${s.qty}`).join("، "), go: "افتح" },
    ...ending.map((x) => ({ href: "/admin/offers", Icon: IcClock, title: x.name, line: `ينتهي بعد ${leftText(x.end - now)}`, go: "تمديد" })),
  ].filter((x) => !!x) as { href: string; Icon: () => React.JSX.Element; hot?: boolean; title: string; line: string; go: string }[];

  return (
    <>
      <Welcome name={greetName(me)} signedIn={sp.welcome === "1"} summary={fresh ? `${orders(fresh)} بانتظار التأكيد` : "لا توجد طلبات بانتظارك"} />
      <div className="page-head">
        <div>
          <p className="eyebrow">
            أهلاً <bdi>{greetName(me)}</bdi>
          </p>
          <h1>اليوم</h1>
        </div>
        <LiveVisitors />
      </div>

      <section className="stats td-stats" aria-label="أرقام اليوم">
        <Tilt className="stat stat-hot">
          <span className="stat-label">طلبات اليوم</span>
          <span className="stat-value">
            <CountUp value={today} />
          </span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">بانتظار التأكيد</span>
          <span className="stat-value">
            <CountUp value={fresh} />
          </span>
        </Tilt>
        <Tilt className="stat">
          <span className="stat-label">في الطريق</span>
          <span className="stat-value">
            <CountUp value={stats.counts.shipped ?? 0} />
          </span>
        </Tilt>
      </section>

      <section aria-labelledby="td-todo">
        <h2 id="td-todo" className="td-h">
          يحتاجك الآن
        </h2>
        {todo.length ? (
          <ul className="td-list">
            {todo.map(({ href, Icon, hot, title, line, go }) => (
              <li key={title + line}>
                <Link href={href} className={hot ? "is-hot" : ""}>
                  <span className="td-ic">
                    <Icon />
                  </span>
                  <span className="td-t">
                    <b>{title}</b>
                    <small>{line}</small>
                  </span>
                  <span className="td-go">{go}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="td-clear">كل شيء مرتّب، لا شيء بانتظارك الآن.</p>
        )}
      </section>

      <section aria-labelledby="td-quick">
        <h2 id="td-quick" className="td-h">
          اختصارات
        </h2>
        <div className="more-grid">
          <Link href="/admin/offers" className="more-tile">
            <IcGift />
            <span>عروض وتخفيضات</span>
          </Link>
          <Link href="/admin/product/new" className="more-tile">
            <IcPlus />
            <span>إضافة منتج</span>
          </Link>
          <a href="/" target="_blank" rel="noopener" className="more-tile">
            <IcStore />
            <span>عرض المتجر</span>
          </a>
        </div>
      </section>
    </>
  );
}
