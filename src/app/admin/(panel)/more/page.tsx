import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { logout } from "../../actions";
import { IcBell, IcBox, IcChart, IcGear, IcGift, IcGlobe, IcKey, IcLogout, IcPlus, IcShield, IcSpark, IcStore, IcUsers } from "../../icons";
import { RowGroup } from "../../Rows";

const only = <T,>(list: (T | false)[]) => list.filter((x) => x !== false) as T[];

export default async function MorePage() {
  const me = await requireStaff();
  if (me.role === "employee") redirect("/admin"); // employees see only the orders
  const products = can(me, "products.manage");
  const dev = me.role === "developer"; // accounts, reports and notifications: developer only (person 2026-12-09, 2026-12-11)
  return (
    <div className="more">
      <header className="me-card">
        <span className="acc-avatar" aria-hidden>
          {me.name.trim().charAt(0) || "P"}
        </span>
        <div>
          <h1>
            <bdi>{me.name}</bdi>
          </h1>
          <p>{ROLE_LABEL[me.role]}</p>
        </div>
      </header>

      <RowGroup
        title="المتجر"
        rows={only([
          products && { href: "/admin/products", Icon: IcBox, title: "المنتجات", line: "الأسعار والصور والكميات" },
          products && { href: "/admin/product/new", Icon: IcPlus, title: "إضافة منتج", line: "صورة واسم وسعر" },
          products && { href: "/admin/offers", Icon: IcGift, title: "العروض", line: "تخفيض سريع وعروض بوقت محدد" },
          can(me, "customers.manage") && { href: "/admin/customers", Icon: IcUsers, title: "الزبائن", line: "أرقامهم ورسالة واتساب لهم" },
          products && { href: "/admin/translations", Icon: IcGlobe, title: "الترجمة", line: "أسماء المنتجات بالعبراني والإنجليزي" },
          dev && { href: "/admin/season", Icon: IcSpark, title: "وضع الأعياد", line: "زينة الكريسماس ورأس السنة في المتجر" },
        ])}
      />
      <RowGroup
        title="الفريق والمتابعة"
        rows={only([
          dev && { href: "/admin/accounts", Icon: IcKey, title: "الحسابات", line: "من يدخل اللوحة وصلاحياته" },
          dev && { href: "/admin/reports", Icon: IcChart, title: "التقارير", line: "المبيعات والتحصيل والمقارنة" },
          dev && { href: "/admin/notify", Icon: IcBell, title: "إرسال إشعار", line: "رسالة لهواتف الزبائن أو داخل الموقع" },
          can(me, "audit.view") && { href: "/admin/audit", Icon: IcShield, title: "سجل التدقيق", line: "من فعل ماذا ومتى" },
        ])}
      />
      <RowGroup
        title="عام"
        rows={only([
          can(me, "settings.manage") && { href: "/admin/settings", Icon: IcGear, title: "الإعدادات", line: "اسم المتجر والتوصيل والتواصل" },
          { href: "/", Icon: IcStore, title: "عرض المتجر", line: "كما يراه الزبون", external: true },
        ])}
      >
        <form action={logout} data-logged>
          <button type="submit" className="row row-out">
            <span className="td-ic">
              <IcLogout />
            </span>
            <span className="td-t">
              <b>تسجيل الخروج</b>
            </span>
          </button>
        </form>
      </RowGroup>
    </div>
  );
}
