import { ordersVisibleSince, seesSales } from "@/lib/roles";
import { requirePerm } from "@/lib/auth";
import { listCustomers } from "@/lib/ops";
import { formatMoney } from "@/lib/content";
import { whatsappDigits } from "@/lib/validation";
import { CustomersBoard, type CustomerRow } from "../../CustomersBoard";
import { dayKey, fmtDay } from "../../fmt";

/** Every customer, and one WhatsApp message for the ones the manager picks (person 2026-12-22). */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requirePerm("customers.manage");
  const sales = seesSales(me.role); // money totals: developer only (person 2026-12-09)
  const since = ordersVisibleSince(me.role);
  const q = ((await searchParams).q ?? "").slice(0, 60);
  const rows: CustomerRow[] = (await listCustomers()).map((c) => {
    const wa = whatsappDigits(c.phone);
    return {
      key: c.key,
      name: c.name,
      phone: c.phone,
      wa: /^\d{10,15}$/.test(wa) ? wa : "",
      area: c.area,
      orders: c.orders,
      open: c.openOrders,
      last: dayKey(c.lastAt) === dayKey(new Date()) ? "اليوم" : fmtDay(c.lastAt),
      messaged: c.messagedAt ? fmtDay(c.messagedAt) : "",
      collected: sales ? formatMoney(c.deliveredCents, c.currency) : "",
      // the orders page hides previous days from everyone but the developer
      ordersLink: !since || c.lastAt >= since,
    };
  });

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">من طلبات المتجر</p>
          <h1>الزبائن</h1>
        </div>
      </div>
      <CustomersBoard customers={rows} initialQuery={q} />
    </>
  );
}
