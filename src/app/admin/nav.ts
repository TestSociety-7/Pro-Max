import type { Staff } from "@/lib/auth";
import type { NavKey } from "./NavLinks";

/** Sections each account sees: the full side menu, and the phone tab bar. */
export function navFor(s: Staff): { side: NavKey[]; tabs: NavKey[] } {
  if (s.role === "driver") return { side: ["driver"], tabs: ["driver"] };
  if (s.role === "supplier") return { side: ["warehouse"], tabs: ["warehouse"] };
  if (s.role === "delivery") return { side: ["delivery"], tabs: ["delivery"] };
  const has = (p: Parameters<typeof s.perms.includes>[0]) => s.perms.includes(p);
  if (s.role === "employee") {
    const k: NavKey[] = has("orders.view") ? ["orders"] : [];
    return { side: k, tabs: k };
  }
  const side: NavKey[] =
    s.role === "developer"
      ? ["orders", "customers", "product", "offers", "accounts", "reports", "notify", "settings"]
      : ["today", "orders", "customers", "product", "offers", "settings"]; // accounts + reports: developer only (2026-12-09)
  // person 2026-12-07: «المخزن» and «التوصيل» are not in the main panel's menu (the supplier and
  // delivery-company accounts still open their own pages)
  if (s.role === "developer") return { side, tabs: ["orders", "product", "offers", "notify", "more"] }; // person 2026-12-18: «إرسال إشعار» instead of «التقارير» (still in «المزيد»)
  // person 2026-12-09: «التقارير» is developer only
  // person 2026-12-22: «الزبائن» in front of the manager; «اليوم» first, and «الإعدادات» moved into «المزيد» to fit
  return { side, tabs: ["today", "orders", "customers", "product", "offers", "more"] };
}
