"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IcBell, IcBox, IcChart, IcGear, IcGift, IcGrid, IcOrders, IcStore, IcSun, IcTruck, IcUsers, IcKey } from "./icons";

export type NavKey = "today" | "orders" | "driver" | "warehouse" | "delivery" | "customers" | "product" | "offers" | "accounts" | "reports" | "notify" | "settings" | "more";

const ALL: Record<NavKey, { href: string; label: string; Icon: () => React.JSX.Element; match: (p: string) => boolean }> = {
  today: { href: "/admin/today", label: "اليوم", Icon: IcSun, match: (p) => p.startsWith("/admin/today") },
  orders: { href: "/admin", label: "الطلبات", Icon: IcOrders, match: (p) => p === "/admin" || p.startsWith("/admin/orders") || p.startsWith("/admin/next") },
  driver: { href: "/admin/driver", label: "توصيلاتي", Icon: IcTruck, match: (p) => p.startsWith("/admin/driver") },
  warehouse: { href: "/admin/warehouse", label: "المخزن", Icon: IcBox, match: (p) => p.startsWith("/admin/warehouse") },
  delivery: { href: "/admin/delivery", label: "التوصيل", Icon: IcTruck, match: (p) => p.startsWith("/admin/delivery") },
  customers: { href: "/admin/customers", label: "الزبائن", Icon: IcUsers, match: (p) => p.startsWith("/admin/customers") },
  product: { href: "/admin/products", label: "المنتجات", Icon: IcBox, match: (p) => p.startsWith("/admin/product") || p.startsWith("/admin/translations") },
  offers: { href: "/admin/offers", label: "العروض", Icon: IcGift, match: (p) => p.startsWith("/admin/offers") },
  accounts: { href: "/admin/accounts", label: "الحسابات", Icon: IcKey, match: (p) => p.startsWith("/admin/accounts") },
  reports: { href: "/admin/reports", label: "التقارير", Icon: IcChart, match: (p) => p.startsWith("/admin/reports") || p.startsWith("/admin/audit") },
  notify: { href: "/admin/notify", label: "إرسال إشعار", Icon: IcBell, match: (p) => p.startsWith("/admin/notify") },
  settings: { href: "/admin/settings", label: "الإعدادات", Icon: IcGear, match: (p) => p.startsWith("/admin/settings") },
  more: { href: "/admin/more", label: "المزيد", Icon: IcGrid, match: (p) => p.startsWith("/admin/more") },
};

/** Side menu (all sections the account may open) or the phone tab bar (the main ones + «المزيد»). */
export function NavLinks({ items, compact = false }: { items: NavKey[]; compact?: boolean }) {
  const path = usePathname() ?? "/admin";
  const list = items.map((k) => ({ key: k, ...ALL[k] }));
  const count = list.length + (compact && items.includes("more") ? 0 : 1);
  return (
    <div className={compact ? "tabbar-links" : "side-nav"} style={compact ? { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` } : undefined}>
      {list.map(({ key, href, label, Icon, match }) => (
        <Link key={key} href={href} className="nav-link" aria-current={match(path) ? "page" : undefined}>
          <Icon />
          <span>{label}</span>
        </Link>
      ))}
      {!(compact && items.includes("more")) && (
        <a href="/" target="_blank" rel="noopener" className="nav-link">
          <IcStore />
          <span>{compact ? "المتجر" : "عرض المتجر"}</span>
        </a>
      )}
    </div>
  );
}
