import Link from "next/link";
import { can, requireStaff } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { logout } from "../../actions";
import { IcBox, IcChart, IcGift, IcGear, IcKey, IcLogout, IcShield, IcStore, IcTruck, IcUsers } from "../../icons";

export default async function MorePage() {
  const me = await requireStaff();
  const items = [
    can(me, "products.manage") && { href: "/admin/products", label: "المنتجات", Icon: IcBox },
    can(me, "products.manage") && { href: "/admin/offers", label: "العروض", Icon: IcGift },
    can(me, "orders.prepare") && { href: "/admin/warehouse", label: "المخزن والتجهيز", Icon: IcBox },
    me.role === "developer" && { href: "/admin/delivery", label: "التوصيل (كل الشركات)", Icon: IcTruck },
    can(me, "customers.manage") && { href: "/admin/customers", label: "الزبائن", Icon: IcUsers },
    can(me, "staff.manage") && { href: "/admin/accounts", label: "الحسابات", Icon: IcKey },
    can(me, "reports.view") && { href: "/admin/reports", label: "التقارير", Icon: IcChart },
    can(me, "audit.view") && { href: "/admin/audit", label: "سجل التدقيق", Icon: IcShield },
    can(me, "settings.manage") && { href: "/admin/settings", label: "الإعدادات", Icon: IcGear },
  ].filter(Boolean) as { href: string; label: string; Icon: () => React.JSX.Element }[];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{ROLE_LABEL[me.role]}</p>
          <h1 dir="auto">{me.name}</h1>
        </div>
      </div>
      <div className="more-grid">
        {items.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className="more-tile">
            <Icon />
            <span>{label}</span>
          </Link>
        ))}
        <a href="/" target="_blank" rel="noopener" className="more-tile">
          <IcStore />
          <span>عرض المتجر</span>
        </a>
        <form action={logout} className="more-tile-form">
          <button type="submit" className="more-tile">
            <IcLogout />
            <span>تسجيل الخروج</span>
          </button>
        </form>
      </div>
    </>
  );
}
