import Link from "next/link";
import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { logout } from "../../actions";
import { IcBell, IcBox, IcChart, IcGift, IcGear, IcGlobe, IcKey, IcLogout, IcShield, IcStore, IcUsers } from "../../icons";

export default async function MorePage() {
  const me = await requireStaff();
  if (me.role === "employee") redirect("/admin"); // employees see only the orders
  const items = [
    can(me, "products.manage") && { href: "/admin/products", label: "المنتجات", Icon: IcBox },
    can(me, "products.manage") && { href: "/admin/offers", label: "العروض", Icon: IcGift },
    can(me, "products.manage") && { href: "/admin/translations", label: "الترجمة", Icon: IcGlobe },
    can(me, "customers.manage") && { href: "/admin/customers", label: "الزبائن", Icon: IcUsers },
    me.role === "developer" && { href: "/admin/accounts", label: "الحسابات", Icon: IcKey },
    me.role === "developer" && { href: "/admin/reports", label: "التقارير", Icon: IcChart }, // developer only (person 2026-12-09)
    me.role === "developer" && { href: "/admin/notify", label: "إرسال إشعار", Icon: IcBell }, // developer only (person 2026-12-11)
    can(me, "audit.view") && { href: "/admin/audit", label: "سجل التدقيق", Icon: IcShield },
    can(me, "settings.manage") && { href: "/admin/settings", label: "الإعدادات", Icon: IcGear },
  ].filter(Boolean) as { href: string; label: string; Icon: () => React.JSX.Element }[];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{ROLE_LABEL[me.role]}</p>
          <h1><bdi>{me.name}</bdi></h1>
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
        <form action={logout} className="more-tile-form" data-logged>
          <button type="submit" className="more-tile">
            <IcLogout />
            <span>تسجيل الخروج</span>
          </button>
        </form>
      </div>
    </>
  );
}
