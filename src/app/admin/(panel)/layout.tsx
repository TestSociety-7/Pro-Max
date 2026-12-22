import { requireStaff } from "@/lib/auth";
import { ROLE_SHORT } from "@/lib/roles";
import { navFor } from "../nav";
import { getSettings } from "@/lib/db";
import { translate } from "@/lib/i18n/core";
import { logout } from "../actions";
import { LiveTools } from "../LiveTools";
import { ActivityLog } from "../ActivityLog";
import { AppShell } from "../AppShell";
import { NavLinks } from "../NavLinks";
import { IcLogout } from "../icons";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const nav = navFor(me);
  // person 2026-12-09: an employee sees only the orders, with no menu at all
  const solo = me.role === "employee";
  const liveMode = me.role === "driver" || me.role === "supplier" || me.role === "delivery" ? "driver" : me.perms.includes("orders.view") ? "orders" : "none";
  let storeName = "برو ماكس";
  try {
    storeName = translate(null, (await getSettings()).storeName || storeName);
  } catch {
    /* the page below shows a friendly message */
  }
  return (
    <div className={solo ? "panel panel-solo" : "panel"}>
      {!solo && (
      <aside className="side">
        <div className="side-brand">
          <span className="brand-cube" aria-hidden>
            P
          </span>
          <span>
            <strong dir="auto">{storeName}</strong>
            <small>
              {me.name} · {ROLE_SHORT[me.role]}
            </small>
          </span>
        </div>
        <NavLinks items={nav.side} />
        <form action={logout} className="side-out" data-logged>
          <button type="submit" className="nav-link">
            <IcLogout />
            <span>تسجيل الخروج</span>
          </button>
        </form>
      </aside>
      )}

      <div className="panel-body">
        <header className="panel-top">
          <div className="top-brand">
            <span className="brand-cube" aria-hidden>
              P
            </span>
            <strong dir="auto">{storeName}</strong>
          </div>
          <LiveTools mode={liveMode} />
          <form action={logout} className="top-out" data-logged>
            <button type="submit" className="icon-btn" aria-label="تسجيل الخروج">
              <IcLogout />
            </button>
          </form>
        </header>
        <main className="panel-main">{children}</main>
      </div>

      <ActivityLog />
      {!solo && <AppShell />}
      {!solo && (
      <nav className="tabbar" aria-label="التنقل">
        <NavLinks items={nav.tabs} compact />
      </nav>
      )}
    </div>
  );
}
