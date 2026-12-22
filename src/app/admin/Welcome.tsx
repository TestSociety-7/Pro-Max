"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem", hour: "numeric", hour12: false }));
  if (h >= 5 && h < 12) return "صباح الخير";
  if (h >= 12 && h < 18) return "مساء الخير";
  return "مساء النور";
}

const SEEN = "pm_admin_hello";

/** Welcome after signing in: 3D logo, greeting and today's summary.
 *  With a name (employee) it greets by name, also each time the panel is opened again while still signed in. */
export function Welcome({ storeName, newCount, todayCount, name, signedIn = true }: { storeName: string; newCount: number; todayCount: number; name?: string; signedIn?: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"in" | "out" | "gone">("gone");
  const [hello, setHello] = useState("أهلاً بك");

  useEffect(() => {
    setHello(greeting());
    if (name) {
      let seen = false;
      try {
        seen = sessionStorage.getItem(SEEN) === "1";
        sessionStorage.setItem(SEEN, "1");
      } catch {}
      if (!signedIn && seen) return;
    }
    setPhase("in");
    if (window.location.search.includes("welcome=1")) router.replace("/admin", { scroll: false }); // drop ?welcome=1 so a reload doesn't replay it
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setPhase("out"), reduce ? 1200 : 2600);
    const t2 = setTimeout(() => setPhase("gone"), reduce ? 1300 : 3300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // once per opening: dropping ?welcome=1 must not restart or cut the greeting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "gone") return null;
  // on <body>: inside the animated page wrapper it would be centred on the whole list, off the screen
  return createPortal(
    <div className={`welcome welcome-${phase}`} role="status" onClick={() => setPhase("out")}>
      <div className="welcome-cube" aria-hidden>
        <span className="wf wf-1">P</span>
        <span className="wf wf-2">MAX</span>
        <span className="wf wf-3">7×1</span>
        <span className="wf wf-4">P</span>
      </div>
      <p className="welcome-hi">{hello} 👋</p>
      <h2 className="welcome-title">
        {name ? (
          <>
            أهلاً <bdi>{name}</bdi>
          </>
        ) : (
          <>
            أهلاً بك في لوحة تحكم <span dir="ltr">{storeName}</span>
          </>
        )}
      </h2>
      <p className="welcome-sub">
        {newCount > 0 ? `لديك ${newCount} ${newCount === 1 ? "طلب جديد" : "طلبات جديدة"} بانتظار التأكيد` : "لا توجد طلبات جديدة بانتظارك"}
        {todayCount > 0 ? ` · ${todayCount} اليوم` : ""}
      </p>
      <span className="welcome-bar" aria-hidden />
    </div>,
    document.body,
  );
}
