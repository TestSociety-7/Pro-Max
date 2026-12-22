"use client";

import { Children, useEffect, useRef, useState } from "react";

/**
 * The settings one card at a time (person 2026-12-22). Every part stays in the form, only hidden,
 * so «حفظ» still saves all of them; a part with a mistake opens by itself.
 */
export function SettingsTabs({ names, children }: { names: { title: string; line: string }[]; children: React.ReactNode }) {
  const [on, setOn] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new MutationObserver(() => {
      const bad = [...el.children].findIndex((x) => x.querySelector(".has-err"));
      if (bad >= 0) setOn(bad);
    });
    watch.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <div className="set-tabs" role="tablist" aria-label="أقسام الإعدادات">
        {names.map((n, i) => (
          <button key={n.title} type="button" role="tab" id={`set-t${i}`} aria-controls={`set-p${i}`} aria-selected={on === i} onClick={() => setOn(i)}>
            <b>{n.title}</b>
          </button>
        ))}
      </div>
      <p className="set-line">{names[on].line}</p>
      <div ref={box}>
        {Children.toArray(children).map((c, i) => (
          <div key={i} role="tabpanel" id={`set-p${i}`} aria-labelledby={`set-t${i}`} hidden={on !== i}>
            {c}
          </div>
        ))}
      </div>
    </>
  );
}
