import Link from "next/link";
import { seesSales } from "@/lib/roles";
import { requirePerm } from "@/lib/auth";
import { listCustomers } from "@/lib/ops";
import { formatMoney } from "@/lib/content";
import { IcPhone, IcSearch } from "../../icons";
import { fmtDate } from "../../fmt";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requirePerm("customers.manage");
  const sales = seesSales(me.role); // money totals: developer only (person 2026-12-09)
  const q = ((await searchParams).q ?? "").slice(0, 60);
  const list = await listCustomers(q);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">بدون حسابات</p>
          <h1>الزبائن</h1>
        </div>
      </div>
      <p className="lead">كل زبون حسب رقم هاتفه من طلباته. الزبائن لا يحتاجون حساباً ولا كلمة مرور.</p>
      <div className="toolbar">
        <form className="search" role="search" action="/admin/customers">
          <label htmlFor="cq" className="sr-only">
            ابحث في الزبائن
          </label>
          <IcSearch />
          <input id="cq" name="q" defaultValue={q} placeholder="ابحث بالاسم أو الهاتف أو المدينة" dir="auto" />
        </form>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <h2>{q ? "لا توجد نتائج" : "لا يوجد زبائن بعد"}</h2>
        </div>
      ) : (
        <ul className="order-list">
          {list.slice(0, 500).map((c, i) => (
            <li key={c.phone} className="swipe-row" style={{ ["--i" as string]: Math.min(i, 12) }}>
              <div className="swipe-card">
                <Link href={`/admin?q=${encodeURIComponent(c.phone)}`} className="order-row">
                  <span className="o-main">
                    <span className="o-name" dir="auto">
                      {c.name}
                    </span>
                    <span className="o-meta">
                      <span dir="ltr">{c.phone}</span>
                      {c.area ? (
                        <>
                          {" "}
                          · <span dir="auto">{c.area}</span>
                        </>
                      ) : null}{" "}
                      · آخر طلب {fmtDate(c.lastAt)}
                    </span>
                  </span>
                  <span className="o-item">
                    {c.orders} {c.orders === 1 ? "طلب" : "طلبات"}
                    {c.openOrders ? ` · ${c.openOrders} مفتوح` : ""}
                  </span>
                  {sales && (
                    <>
                      <span className="o-total">{formatMoney(c.deliveredCents, c.currency)}</span>
                      <span className="badge badge-delivered">تم تحصيله</span>
                    </>
                  )}
                </Link>
                <a href={`tel:${c.phone}`} className="o-call" aria-label={`اتصل بـ ${c.name}`}>
                  <IcPhone />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
