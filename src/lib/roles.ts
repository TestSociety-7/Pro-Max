// Account roles and permissions. Safe to import from client components (no secrets here).
// The server decides everything; the client only uses this to hide buttons.

export const ROLES = ["developer", "owner", "employee", "driver"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  developer: "مطوّر (صلاحيات كاملة)",
  owner: "مالك",
  employee: "موظف",
  driver: "سائق توصيل",
};

export const ROLE_SHORT: Record<Role, string> = {
  developer: "مطوّر",
  owner: "مالك",
  employee: "موظف",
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
export type EmployeePerm = (typeof EMPLOYEE_PERMS)[number]["key"];

/** Things only the owner and the developer can do. */
export type ManagerPerm =
  | "orders.status" // confirm, change status
  | "orders.assign" // assign / reassign drivers
  | "customers.manage"
  | "products.manage" // products, inventory, offers
  | "staff.manage" // employees and drivers (developer: every account)
  | "reports.view"
  | "audit.view"
  | "settings.manage";

/** Developer only. */
export type DeveloperPerm = "orders.create" | "orders.editAll" | "orders.delete" | "accounts.all";

export type Perm = EmployeePerm | ManagerPerm | DeveloperPerm;

const MANAGER: Perm[] = [
  ...EMPLOYEE_PERMS.map((p) => p.key),
  "orders.status",
  "orders.assign",
  "customers.manage",
  "products.manage",
  "staff.manage",
  "reports.view",
  "audit.view",
  "settings.manage",
];
const DEVELOPER: Perm[] = [...MANAGER, "orders.create", "orders.editAll", "orders.delete", "accounts.all"];

export function isEmployeePerm(v: unknown): v is EmployeePerm {
  return typeof v === "string" && EMPLOYEE_PERMS.some((p) => p.key === v);
}

/** Every permission an account has, from its role (and, for employees, the switches the owner turned on). */
export function permsFor(role: Role, employeePerms: string[] = []): Perm[] {
  if (role === "developer") return DEVELOPER;
  if (role === "owner") return MANAGER;
  if (role === "employee") return employeePerms.filter(isEmployeePerm);
  return []; // drivers only see their own deliveries
}

/** Where each account lands after signing in. */
export function homeFor(role: Role): string {
  return role === "driver" ? "/admin/driver" : "/admin";
}

/** Which roles an account may create or change. */
export function manageableRoles(role: Role): Role[] {
  if (role === "developer") return ["developer", "owner", "employee", "driver"];
  if (role === "owner") return ["employee", "driver"];
  return [];
}
