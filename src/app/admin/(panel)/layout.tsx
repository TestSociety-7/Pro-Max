import { requireStaff } from "@/lib/auth";
import { ROLE_SHORT } from "@/lib/roles";
import { navFor } from "../nav";
import { getSettings } from "@/lib/db";
import { logout } from "../actions";
import { LiveTools } from "../LiveTools";
import { NavLinks } from "../NavLinks";
import { IcLogout } from "../icons";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const nav = navFor(me);
  const liveMode = me.role === "driver" || me.role === "supplier" || me.role === "delivery" ? "driver" : me.perms.includes("orders.view") ? "orders" : "none";
  let storeName = "Pro Max";
  try {
    storeName = (await getSettings()).storeName || storeName;
  } catch {
    /* the page below shows a friendly message */
  }
  return (
    <div className="panel">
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
        <form action={logout} className="side-out">
          <button type="submit" className="nav-link">
            <IcLogout />
            <span>تسجيل الخروج</span>
          </button>
        </form>
      </aside>

      <div className="panel-body">
        <header className="panel-top">
          <div className="top-brand">
            <span className="brand-cube" aria-hidden>
              P
            </span>
            <strong dir="auto">{storeName}</strong>
          </div>
          <LiveTools mode={liveMode} />
          <form action={logout} className="top-out">
            <button type="submit" className="icon-btn" aria-label="تسجيل الخروج">
              <IcLogout />
            </button>
          </form>
        </header>
        <main className="panel-main">{children}</main>
      </div>

      <nav className="tabbar" aria-label="التنقل">
        <NavLinks items={nav.tabs} compact />
      </nav>
    </div>
  );
}
