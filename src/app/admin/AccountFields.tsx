"use client";

import { useState } from "react";
import { EMPLOYEE_DEFAULT_PERMS, EMPLOYEE_PERMS, ROLE_LABEL, type Role } from "@/lib/roles";
import { Field } from "./AdminForm";
import { f } from "./fieldProps";

/** Name, username, password, role (+ the employee's permission switches). */
export function AccountFields({
  roles,
  initial,
  idPrefix = "",
  companies = [],
}: {
  roles: Role[];
  initial?: { name: string; username: string; role: Role; perms: string[]; active: boolean; parentId?: number };
  idPrefix?: string;
  /** delivery company accounts a driver can belong to (empty for a delivery company itself) */
  companies?: { id: number; name: string }[];
}) {
  const [role, setRole] = useState<Role>(initial?.role ?? (roles.includes("employee") ? "employee" : roles[0]));
  const id = (k: string) => ({ ...f(k), id: `${idPrefix}${k}` });
  return (
    <>
      <div className="grid-2">
        <Field name="name" htmlId={`${idPrefix}name`} label="الاسم">
          <input {...id("name")} defaultValue={initial?.name} dir="auto" maxLength={60} autoComplete="off" />
        </Field>
        {initial && (
        <Field name="username" htmlId={`${idPrefix}username`} label="اسم المستخدم" hint="أحرف إنجليزية صغيرة وأرقام. يظهر داخل اللوحة فقط، والدخول بكلمة المرور.">
          <input {...id("username")} defaultValue={initial?.username} dir="ltr" maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
        </Field>
        )}
        <Field name="password" htmlId={`${idPrefix}password`} label={initial ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور"} hint={initial ? "اتركها فارغة لإبقاء كلمة المرور الحالية." : "8 أحرف على الأقل، ومختلفة عن كلمات مرور الحسابات الأخرى."}>
          <input {...id("password")} type="password" dir="ltr" autoComplete="new-password" maxLength={200} />
        </Field>
        <Field name="role" htmlId={`${idPrefix}role`} label="الدور">
          <select {...id("role")} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {initial && role === "employee" && (
        <fieldset className="perm-grid">
          <legend>صلاحيات الموظف</legend>
          {EMPLOYEE_PERMS.map((p) => (
            <label key={p.key} className="switch">
              <input type="checkbox" name="perms" value={p.key} defaultChecked={initial ? initial.perms.includes(p.key) : (EMPLOYEE_DEFAULT_PERMS as readonly string[]).includes(p.key)} />
              <span aria-hidden />
              {p.label}
            </label>
          ))}
        </fieldset>
      )}
      {initial && role === "driver" && companies.length > 0 && (
        <Field name="parentId" htmlId={`${idPrefix}parentId`} label="شركة التوصيل">
          <select {...id("parentId")} defaultValue={String(initial?.parentId ?? 0)}>
            <option value="0">يعمل مباشرة مع المتجر</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {initial && role === "driver" && <p className="a-hint">السائق يرى فقط الطلبات المُسندة إليه، ولا يصل لأي إدارة.</p>}
      {initial && role === "supplier" && <p className="a-hint">المورّد يرى الطلبات المؤكدة للتجهيز والمخزون فقط، ويحدّث «قيد التجهيز» و«جاهز للاستلام».</p>}
      {initial && role === "delivery" && <p className="a-hint">شركة التوصيل ترى طلباتها فقط، وتوزّع الطلبات على سائقيها وترى تحصيلهم اليومي.</p>}
      {initial && role === "owner" && <p className="a-hint">المالك يدير كل شيء ما عدا الحذف النهائي للطلبات.</p>}
      {initial && (
        <label className="switch" style={{ marginTop: 8 }}>
          <input type="checkbox" name="active" defaultChecked={initial.active} />
          <span aria-hidden />
          الحساب فعّال (عند الإيقاف يُسجَّل خروجه فوراً)
        </label>
      )}
    </>
  );
}
