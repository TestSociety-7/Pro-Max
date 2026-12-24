import Link from "next/link";
import { getMainRole, requirePerm } from "@/lib/auth";
import { STATUS_LABEL, isStatus } from "@/lib/content";
import { listAudit, listStaff, type AuditEntry } from "@/lib/ops";
import { ROLE_SHORT, isRole } from "@/lib/roles";
import { IcArrow, IcSearch } from "../../icons";
import { fmtDate } from "../../fmt";

const ACTION_LABEL: Record<string, string> = {
  login: "تسجيل دخول",
  "login.failed": "محاولة دخول خاطئة",
  logout: "تسجيل خروج",
  "sessions.revokeAll": "خروج من كل الأجهزة",
  "order.status": "تغيير حالة طلب",
  "order.waReceived": "رسالة واتساب",
  "order.assign": "إسناد التوصيل",
  "order.edit": "تعديل معلومات الزبون",
  "order.editItems": "تعديل تفاصيل الطلب",
  "order.create": "إنشاء طلب",
  "order.delete": "حذف طلب نهائياً",
  "order.deleteDuplicates": "حذف طلبات مكررة",
  "driver.accept": "قبول توصيل",
  "order.ready": "جاهز من المخزن",
  "stock.set": "تحديث المخزون",
  "driver.note": "ملاحظة السائق",
  "customer.remind": "تذكير للزبون",
  "customer.message": "رسالة للزبون",
  "customer.call": "اتصال بالزبون",
  "customer.whatsapp": "فتح واتساب الزبون",
  "customers.whatsapp": "رسالة واتساب للزبائن",
  "account.create": "إنشاء حساب",
  "account.update": "تعديل حساب",
  "account.delete": "حذف حساب",
  "product.save": "حفظ منتج",
  "translation.save": "حفظ ترجمة",
  "product.add": "إضافة منتج",
  "product.delete": "حذف منتج",
  "offers.save": "حفظ العروض",
  "discount.start": "بدأ تخفيضاً",
  "discount.stop": "أوقف تخفيضاً",
  "order.call": "نتيجة الاتصال",
  "order.note": "ملاحظة داخلية",
  "season.save": "وضع الأعياد",
  "holiday.save": "عروض الأعياد",
  "settings.save": "حفظ الإعدادات",
  "order.settleAll": "ترحيل كل الطلبات",
  "order.shipAll": "تحويل كل الطلبات إلى في الطريق",
  "order.deleteAll": "حذف كل الطلبات",
  "order.deleteOld": "حذف الطلبات القديمة",
  "customers.broadcast": "إرسال إشعار للزبائن",
  "site.message": "رسالة داخل الموقع",
  "site.message.extend": "تمديد رسالة الموقع",
  "site.message.stop": "إيقاف رسالة الموقع",
  "notify.history.delete": "حذف من سجل الإشعارات",
  "ui.open": "فتح",
  "ui.press": "ضغط",
  "ui.change": "اختار",
  "ui.search": "بحث عن",
};

const PAGES: [RegExp, string][] = [
  [/^\/admin$/, "صفحة الطلبات"],
  [/^\/admin\/today$/, "اليوم"],
  [/^\/admin\/next$/, "دورك الآن"],
  [/^\/admin\/orders\/new$/, "طلب جديد"],
  [/^\/admin\/orders\/duplicates$/, "الطلبات المكررة"],
  [/^\/admin\/(orders|driver)\/\d+$/, "طلب محذوف"],
  [/^\/admin\/customers/, "الزبائن"],
  [/^\/admin\/products$/, "المنتجات"],
  [/^\/admin\/product\/new$/, "إضافة منتج"],
  [/^\/admin\/translations$/, "الترجمة"],
  [/^\/admin\/product/, "تعديل منتج"],
  [/^\/admin\/offers/, "العروض"],
  [/^\/admin\/accounts/, "الحسابات"],
  [/^\/admin\/reports/, "التقارير"],
  [/^\/admin\/audit/, "سجل التدقيق"],
  [/^\/admin\/notify/, "إرسال إشعار"],
  [/^\/admin\/season/, "وضع الأعياد"],
  [/^\/admin\/settings/, "الإعدادات"],
  [/^\/admin\/more/, "المزيد"],
  [/^\/admin\/warehouse/, "المخزن"],
  [/^\/admin\/delivery/, "شركة التوصيل"],
  [/^\/admin\/driver/, "توصيلاتي"],
];
const pageName = (p: string) => PAGES.find(([re]) => re.test(p))?.[1] ?? p;

/** status codes inside a detail («new → confirmed») in words */
const arabic = (t: string) => t.replace(/\b(new|confirmed|preparing|shipped|delayed|delivered|failed|cancelled)\b(?= →|$)|(?<=→ )\b(new|confirmed|preparing|shipped|delayed|delivered|failed|cancelled)\b/g, (m) => (isStatus(m) ? STATUS_LABEL[m] : m));

/** One line of the log in words: what was done, on what, and the details under it. */
function describe(e: AuditEntry): { title: string; target: string; detail: string } {
  if (!e.action.startsWith("ui.")) return { title: ACTION_LABEL[e.action] ?? e.action, target: e.target.startsWith("/admin") ? pageName(e.target) : e.target, detail: arabic(e.detail) };
  const onOrder = !e.target.startsWith("/");
  const where = onOrder ? e.target : pageName(e.target);
  if (e.action === "ui.open") return { title: onOrder ? "فتح الطلب" : "فتح", target: where, detail: e.detail };
  return { title: `${ACTION_LABEL[e.action] ?? e.action} «${onOrder ? e.detail.split(" · ")[0] : e.detail}»`, target: where, detail: onOrder ? e.detail.split(" · ").slice(1).join(" · ") : "" };
}

const PAGE = 300;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; who?: string; kind?: string; n?: string }> }) {
  const me = await requirePerm("audit.view");
  const dev = me.role === "developer"; // «التقارير» is developer only
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const kind = sp.kind === "do" || sp.kind === "ui" ? sp.kind : undefined;
  const [staff, mainRole] = await Promise.all([listStaff().catch(() => []), getMainRole()]);
  const who = sp.who !== undefined && /^\d{1,9}$/.test(sp.who) ? Number(sp.who) : undefined;
  const shown = Math.min(Math.max(PAGE, Math.floor(Number(sp.n) || PAGE)), 5000);
  const actions = q ? Object.keys(ACTION_LABEL).filter((k) => ACTION_LABEL[k].includes(q)) : [];
  const rows = await listAudit({ q, who, kind, actions, limit: shown + 1 });
  const list = rows.slice(0, shown);

  const href = (next: { who?: number; kind?: string; n?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (next.who !== undefined) p.set("who", String(next.who));
    if (next.kind) p.set("kind", next.kind);
    if (next.n) p.set("n", String(next.n));
    const qs = p.toString();
    return `/admin/audit${qs ? `?${qs}` : ""}`;
  };
  const people = [...(mainRole === "developer" ? [] : [{ id: 0, name: "الحساب الرئيسي", role: "" }]), ...staff.filter((u) => u.role !== "developer").map((u) => ({ id: u.id, name: u.name, role: ROLE_SHORT[u.role] as string }))];

  return (
    <>
      <Link href={dev ? "/admin/reports" : "/admin/more"} className="back">
        <IcArrow /> {dev ? "التقارير" : "المزيد"}
      </Link>
      <div className="page-head">
        <div>
          <p className="eyebrow">من فعل ماذا ومتى</p>
          <h1>سجل التدقيق</h1>
        </div>
      </div>
      <nav className="chips audit-who" aria-label="الحساب">
        <Link href={href({ kind })} aria-current={who === undefined ? "page" : undefined}>
          كل الحسابات
        </Link>
        {people.map((p) => (
          <Link key={p.id} href={href({ who: p.id, kind })} aria-current={who === p.id ? "page" : undefined}>
            <bdi>{p.name}</bdi>
            {p.role && <span>{p.role}</span>}
          </Link>
        ))}
      </nav>
      <div className="toolbar">
        <nav className="audit-kind" aria-label="النوع">
          <Link href={href({ who })} aria-current={!kind ? "page" : undefined}>
            كل شيء
          </Link>
          <Link href={href({ who, kind: "do" })} aria-current={kind === "do" ? "page" : undefined}>
            الأفعال
          </Link>
          <Link href={href({ who, kind: "ui" })} aria-current={kind === "ui" ? "page" : undefined}>
            الفتح والكبسات
          </Link>
        </nav>
        <form className="search" role="search" action="/admin/audit">
          {who !== undefined && <input type="hidden" name="who" value={who} />}
          {kind && <input type="hidden" name="kind" value={kind} />}
          <label htmlFor="aq" className="sr-only">
            ابحث في السجل
          </label>
          <IcSearch />
          <input id="aq" name="q" defaultValue={q} placeholder="ابحث برقم الطلب أو الاسم أو الإجراء" dir="auto" />
        </form>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <h2>لا توجد سجلات</h2>
        </div>
      ) : (
        <ol className="history audit">
          {list.map((e) => {
            const d = describe(e);
            return (
              <li key={e.id} className={e.action.includes("delete") || e.action === "login.failed" ? "h-danger" : e.action.startsWith("ui.") ? "h-ui" : ""}>
                <span className="h-dot" aria-hidden />
                <div>
                  <strong>
                    {d.title}
                    {d.target ? (
                      <span className="h-target">
                        {" "}
                        · <bdi>{d.target}</bdi>
                      </span>
                    ) : null}
                  </strong>
                  <small>
                    {fmtDate(e.at, true)} · <bdi>{e.actorName || "—"}</bdi>
                    {isRole(e.actorRole) ? ` (${ROLE_SHORT[e.actorRole]})` : ""}
                  </small>
                  {d.detail && (
                    <p dir="auto" className="h-detail">
                      {d.detail.length > 300 ? d.detail.slice(0, 300) + "…" : d.detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {rows.length > shown && shown < 5000 && (
        <div style={{ display: "flex", justifyContent: "center", margin: "18px 0" }}>
          <Link href={href({ who, kind, n: shown + PAGE })} className="a-btn" scroll={false}>
            عرض الأقدم
          </Link>
        </div>
      )}
    </>
  );
}
