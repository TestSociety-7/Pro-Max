import { dayKey, keepFromIso } from "@/app/admin/fmt";
// Account roles and permissions. Safe to import from client components (no secrets here).
// The server decides everything; the client only uses this to hide buttons.

const ROLES = ["developer", "owner", "employee", "supplier", "delivery", "driver"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  developer: "مطوّر (صلاحيات كاملة)",
  owner: "مالك (البيع والتسويق)",
  employee: "موظف",
  supplier: "المورّد / المخزن (تجهيز الطلبات)",
  delivery: "شركة التوصيل (تدير سائقيها)",
  driver: "سائق توصيل",
};

export const ROLE_SHORT: Record<Role, string> = {
  developer: "مطوّر",
  owner: "مالك",
  employee: "موظف",
  supplier: "مورّد",
  delivery: "شركة توصيل",
  driver: "سائق",
};

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

/** Permissions the owner can give an employee (one switch each). */
export const EMPLOYEE_PERMS = [
  { key: "orders.view", label: "عرض الطلبات" },
  { key: "orders.search", label: "البحث في الطلبات" },
  { key: "orders.copy", label: "نسخ تفاصيل الطلب" },
  { key: "orders.edit", label: "تعديل معلومات الزبون والملاحظات" },
  { key: "customers.call", label: "الاتصال بالزبائن" },
  { key: "customers.whatsapp", label: "فتح واتساب عند الحاجة" },
  { key: "customers.remind", label: "إرسال تذكير للزبون" },
  { key: "customers.contact", label: "مراسلة الزبون بخصوص المنتجات" },
] as const;
/** Switched on for a new employee (person 2026-12-22: orders with search, call and WhatsApp). */
export const EMPLOYEE_DEFAULT_PERMS = ["orders.view", "orders.search", "customers.call", "customers.whatsapp"] as const;
export type EmployeePerm = (typeof EMPLOYEE_PERMS)[number]["key"];

/** Things only the owner and the developer can do. */
type ManagerPerm =
  | "orders.status" // confirm, change status
  | "orders.assign" // assign / reassign drivers
  | "customers.manage"
  | "products.manage" // products, inventory, offers
  | "staff.manage" // employees and drivers (developer: every account)
  | "reports.view"
  | "audit.view"
  | "settings.manage";

/** Developer only. */
/** The supplier (warehouse) and the delivery company. */
type PartnerPerm = "orders.prepare" | "delivery.manage" | "stock.manage";

type DeveloperPerm = "orders.create" | "orders.editAll" | "orders.delete" | "accounts.all";

export type Perm = EmployeePerm | ManagerPerm | PartnerPerm | DeveloperPerm;

const MANAGER: Perm[] = [
  ...EMPLOYEE_PERMS.map((p) => p.key),
  "orders.status",
  "orders.assign",
  "customers.manage",
  "products.manage",
  "staff.manage",
  "reports.view",
  "settings.manage",
  "orders.prepare",
  "stock.manage",
];
// the developer (main password) can do and see everything, incl. every delivery company's page
// «سجل التدقيق» is developer only (person 2026-12-17)
const DEVELOPER: Perm[] = [...MANAGER, "audit.view", "delivery.manage", "orders.create", "orders.editAll", "orders.delete", "accounts.all"];

export function isEmployeePerm(v: unknown): v is EmployeePerm {
  return typeof v === "string" && EMPLOYEE_PERMS.some((p) => p.key === v);
}

/** Every permission an account has, from its role (and, for employees, the switches the owner turned on). */
export function permsFor(role: Role, employeePerms: string[] = []): Perm[] {
  if (role === "developer") return DEVELOPER;
  if (role === "owner") return MANAGER;
  if (role === "employee") return employeePerms.filter(isEmployeePerm);
  if (role === "supplier") return ["orders.prepare", "stock.manage"];
  if (role === "delivery") return ["delivery.manage", "customers.call"];
  return []; // drivers only see their own deliveries
}

/** Where each account lands after signing in. */
export function homeFor(role: Role): string {
  if (role === "driver") return "/admin/driver";
  if (role === "supplier") return "/admin/warehouse";
  if (role === "delivery") return "/admin/delivery";
  if (role === "owner") return "/admin/today";
  return "/admin";
}

/** Which roles an account may create or change. */
export function manageableRoles(role: Role): Role[] {
  if (role === "developer") return ["developer", "owner", "employee", "supplier", "delivery", "driver"];
  if (role === "owner") return ["employee", "supplier", "delivery", "driver"];
  if (role === "delivery") return ["driver"]; // its own drivers only
  return [];
}

/** Sales and cash totals (e.g. «تم تحصيله» sums) are shown to the developer only (person 2026-12-09).
 *  Each order's own price stays visible to whoever can open the order. */
export function seesSales(role: Role): boolean {
  return role === "developer";
}

const FIRST_DAY = Date.parse("2026-12-22"); // the first two days started here

/** The panel starts afresh every two days at 00:00 Israel time, for every account except the
 *  developer: 22 and 23 December together, then 24 and 25, and so on (person 2026-12-22). Orders
 *  are NOT deleted. Returns the ISO time orders must be created after, or null when the account sees everything. */
export function ordersVisibleSince(role: Role, now = new Date()): string | null {
  if (role === "developer") return null;
  const secondDay = Math.round((Date.parse(dayKey(now)) - FIRST_DAY) / 86400_000) % 2 !== 0;
  return keepFromIso(secondDay ? 2 : 1, now);
}
