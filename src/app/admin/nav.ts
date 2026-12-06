import type { Staff } from "@/lib/auth";
import type { NavKey } from "./NavLinks";

/** Sections each account sees: the full side menu, and the phone tab bar. */
export function navFor(s: Staff): { side: NavKey[]; tabs: NavKey[] } {
  if (s.role === "driver") return { side: ["driver"], tabs: ["driver"] };
  if (s.role === "supplier") return { side: ["warehouse"], tabs: ["warehouse"] };
  if (s.role === "delivery") return { side: ["delivery", "accounts"], tabs: ["delivery", "accounts"] };
  const has = (p: Parameters<typeof s.perms.includes>[0]) => s.perms.includes(p);
  if (s.role === "employee") {
    const k: NavKey[] = has("orders.view") ? ["orders"] : [];
    return { side: k, tabs: k };
  }
  const side: NavKey[] =
    s.role === "developer"
      ? ["orders", "warehouse", "delivery", "customers", "product", "offers", "accounts", "reports", "settings"]
      : ["orders", "warehouse", "customers", "product", "offers", "accounts", "reports", "settings"];
  // the phone tab bar shows the new system first; product/offers/settings are under «المزيد»
  if (s.role === "developer") return { side, tabs: ["orders", "warehouse", "delivery", "accounts", "more"] };
  if (s.role === "owner") return { side, tabs: ["orders", "warehouse", "accounts", "reports", "more"] };
  return { side, tabs: ["orders", "product", "offers", "settings", "more"] };
}
