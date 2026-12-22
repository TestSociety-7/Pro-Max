import { redirect } from "next/navigation";
import { getMainRole, requireStaff } from "@/lib/auth";
import { driverStats, listStaff } from "@/lib/ops";
import { EMPLOYEE_PERMS, ROLE_LABEL, ROLE_SHORT, manageableRoles } from "@/lib/roles";
import { AdminForm, Field } from "../../AdminForm";
import { AccountFields } from "../../AccountFields";
import { ConfirmDelete } from "../../ConfirmDelete";
import { createAccount, removeAccount, setMainAccountRole, updateAccount } from "../../staff-actions";
import { IcPlus } from "../../icons";
import { fmtDate } from "../../fmt";

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const me = await requireStaff();
  // only the developer creates and controls accounts (the person, 2026-12-09)
  if (me.role !== "developer") redirect("/admin");
  const roles = manageableRoles(me.role);
  const [all, dstats, mainRole] = await Promise.all([listStaff(), driverStats().catch(() => []), getMainRole()]);
  const list = all.filter((u) => roles.includes(u.role) && (me.role !== "delivery" || u.parentId === me.id));
  const companies = all.filter((u) => u.role === "delivery").map((u) => ({ id: u.id, name: u.name }));
  const companyName = new Map(all.map((u) => [u.id, u.name]));
  const created = Number((await searchParams).created) || 0;
  const order = ["developer", "owner", "employee", "supplier", "delivery", "driver"];
  list.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || a.id - b.id);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">الفريق</p>
          <h1>الحسابات</h1>
        </div>
      </div>
      <p className="lead">
        {me.role === "developer"
          ? "أنشئ حساباً بالاسم وكلمة المرور والدور. الدخول بكلمة المرور فقط، لذلك لكل حساب كلمة مرور مختلفة."
          : "إنشاء الحسابات من المطوّر فقط. يمكنك هنا تعديل الحسابات أو إيقافها."}
      </p>

      {created > 0 && (
        <p className="a-msg a-msg-ok" role="status" style={{ marginBottom: 14 }}>
          تم إنشاء الحساب. أرسل له كلمة المرور ورابط لوحة التحكم.
        </p>
      )}

      {me.role === "developer" && (
        <details className="card add-fold">
          <summary>
            <span className="td-ic">
              <IcPlus />
            </span>
            <span className="td-t">
              <b>حساب جديد</b>
              <small>اسم وكلمة مرور ودور</small>
            </span>
          </summary>
          <AdminForm action={createAccount} submitLabel="إنشاء الحساب">
            <AccountFields roles={roles} idPrefix="new-" companies={companies} />
          </AdminForm>
        </details>
      )}

      <ul className="account-list">
        {me.role === "developer" && (
          <li className="account-card">
            <div className="account-head">
              <span className="acc-avatar" aria-hidden>
                P
              </span>
              <span>
                <strong>الحساب الرئيسي</strong>
                <small dir="ltr">admin</small>
              </span>
              <span className={`role-chip role-${mainRole}`}>{ROLE_SHORT[mainRole]}</span>
            </div>
            <p className="a-hint">{mainRole === "developer" ? "صلاحيات كاملة." : `دوره الآن: ${ROLE_LABEL[mainRole]}.`}</p>
            <details>
              <summary className="a-hint" style={{ cursor: "pointer" }}>تغيير الدور</summary>
              <AdminForm action={setMainAccountRole} submitLabel="حفظ الدور">
                <Field name="role" htmlId="main-role" label="الدور">
                  <select id="main-role" name="role" defaultValue={mainRole}>
                    {(["developer", "owner", "employee", "supplier"] as const).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                </Field>
                <p className="a-hint">لجعله غير مطوّر يجب أن يكون هناك حساب مطوّر آخر نشط (مثل Dev).</p>
              </AdminForm>
            </details>
          </li>
        )}
        {list.map((u) => {
          const ds = dstats.find((d) => d.driverId === u.id);
          return (
            <li key={u.id} className={`account-card${u.active ? "" : " is-off"}`}>
              <details open={u.id === created}>
                <summary className="account-head">
                  <span className="acc-avatar" aria-hidden>
                    {u.name.trim().charAt(0) || "؟"}
                  </span>
                  <span>
                    <strong dir="auto">{u.name}</strong>
                    <small dir="ltr">{u.username}</small>
                  </span>
                  <span className={`role-chip role-${u.role}`}>
                    {ROLE_SHORT[u.role]}
                    {u.active ? "" : " · موقوف"}
                  </span>
                </summary>
                <p className="a-hint">
                  أُنشئ {fmtDate(u.createdAt)}
                  {u.role === "employee" && ` · الصلاحيات: ${u.perms.map((p) => EMPLOYEE_PERMS.find((x) => x.key === p)?.label).filter(Boolean).join("، ") || "لا شيء"}`}
                  {u.role === "driver" && u.parentId > 0 && me.role !== "delivery" && ` · ${companyName.get(u.parentId) ?? ""}`}
                  {u.role === "driver" && ds && ` · مفتوحة ${ds.open} · تم توصيلها ${ds.delivered} · فشلت ${ds.failed}`}
                </p>
                <AdminForm action={updateAccount} submitLabel="حفظ التغييرات">
                  <input type="hidden" name="id" value={u.id} />
                  <AccountFields roles={roles} idPrefix={`u${u.id}-`} companies={companies} initial={{ name: u.name, username: u.username, role: u.role, perms: u.perms, active: u.active, parentId: u.parentId }} />
                </AdminForm>
                {u.id !== me.id && (
                  <form action={removeAccount} className="dev-delete">
                    <input type="hidden" name="id" value={u.id} />
                    <ConfirmDelete label="حذف الحساب" />
                  </form>
                )}
              </details>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="muted">لا توجد حسابات بعد.</p>}
    </>
  );
}
