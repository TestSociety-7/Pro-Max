"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { WaMark } from "@/lib/content";
import { IcCheck, IcOrders, IcX } from "./icons";
import { markWaReceived } from "./staff-actions";

export const WA_MARK_EVENT = "pm:wa-mark";
export type WaMarkNotice = { id: number; name: string; prev: WaMark; next: WaMark; ok: boolean };

type Team = "all" | "yes" | "no";
const TEAMS = [
  { key: "all", label: "الكل", Icon: IcOrders },
  { key: "yes", label: "وصلت", Icon: IcCheck },
  { key: "no", label: "ما وصلت", Icon: IcX },
] as const;

/** «تراجع» / error message after a tap on «وصلت» or «ما وصلت» (orders list and order page). */
export function WaNotice() {
  const [, startTransition] = useTransition();
  const [notice, setNotice] = useState<WaMarkNotice | null>(null);

  useEffect(() => {
    const on = (e: Event) => setNotice((e as CustomEvent<WaMarkNotice>).detail);
    window.addEventListener(WA_MARK_EVENT, on);
    return () => window.removeEventListener(WA_MARK_EVENT, on);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const undo = (n: WaMarkNotice) => {
    setNotice(null);
    startTransition(async () => {
      const r = await markWaReceived(n.id, n.prev).catch(() => ({ ok: false }));
      if (!r.ok) setNotice({ ...n, ok: false });
    });
  };

  if (!notice) return null;
  // on <body>: the page wrapper is animated, which would pin a fixed message to the page end instead of the screen
  return createPortal(
    <div key={`${notice.id}-${notice.next}-${notice.ok}`} role="status" className={`ob-toast ${notice.ok ? "ok" : "err"} wat-toast`}>
      {notice.ok ? <IcCheck /> : <IcX />}
      <span className="wat-toast-text">
        {!notice.ok ? (
          "لم يُحفظ الاختيار. تحقق من الإنترنت واضغط مرة أخرى."
        ) : (
          <>
            <bdi>{notice.name}</bdi>: {notice.next === "yes" ? "وصلت" : notice.next === "no" ? "ما وصلت" : "بدون تحديد"}
          </>
        )}
      </span>
      {notice.ok && (
        <button type="button" onClick={() => undo(notice)}>
          تراجع
        </button>
      )}
    </div>,
    document.body,
  );
}

/** Splits the orders into «وصلت» and «ما وصلت» (was the WhatsApp message received?), with an undo after each tap. */
export function WaTeams({ team, counts, hrefs }: { team?: "yes" | "no"; counts: Record<Team, number>; hrefs: Record<Team, string> }) {
  const router = useRouter();
  const [active, setActive] = useOptimistic<Team>(team ?? "all");
  const [, startTransition] = useTransition();
  const left = counts.all - counts.yes - counts.no;
  return (
    <section className="wat" aria-label="رسائل واتساب">
      <nav className="wat-seg" data-active={active} aria-label="فرز حسب وصول رسالة واتساب">
        <span className="wat-thumb" aria-hidden />
        {TEAMS.map(({ key, label, Icon }) => (
          <Link
            key={key}
            href={hrefs[key]}
            scroll={false}
            className={`wat-tab ${key}`}
            aria-current={active === key ? "page" : undefined}
            onNavigate={(e) => {
              e.preventDefault();
              startTransition(() => {
                setActive(key);
                router.push(hrefs[key], { scroll: false });
              });
            }}
          >
            <b>{counts[key]}</b>
            <span>
              <Icon /> {label}
            </span>
          </Link>
        ))}
      </nav>
      {counts.all > 0 && (
        <div className="wat-progress">
          <span className="wat-bar" aria-hidden>
            <i className="yes" style={{ flexGrow: counts.yes }} />
            <i className="no" style={{ flexGrow: counts.no }} />
            <i style={{ flexGrow: left }} />
          </span>
          <small>{left > 0 ? `بدون تحديد: ${left}` : "تم تحديد كل الطلبات"}</small>
        </div>
      )}
      <WaNotice />
    </section>
  );
}
