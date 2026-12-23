"use client";
// «المدينة / البلدة» in the order form: after the first letters it offers the towns that match,
// and the one picked also sets the delivery area. Any other town can still be typed.

import { useEffect, useRef, useState } from "react";
import { plain } from "@/lib/plain";
import type { Town } from "@/lib/towns";
import { t, useLang } from "./lang";

/** The list is loaded once, when the customer reaches the field. */
let towns: Town[] | null = null;
const load = () => (towns ? Promise.resolve(towns) : import("@/lib/towns").then((m) => (towns = m.TOWNS)));

const NAME = { ar: 0, he: 1, en: 2 } as const;
const bare = (s: string) => plain(s).replace(/^(ال|אל |א |al |ad |ar |as |ash )/, "");

function find(all: Town[], typed: string): Town[] {
  const q = bare(typed);
  if (q.length < 2) return [];
  const rank = (x: Town) => Math.min(...x.names.map((n) => (bare(n).startsWith(q) ? 0 : ` ${plain(n)}`.includes(` ${q}`) ? 1 : 2)));
  return all
    .map((x) => ({ x, r: rank(x) }))
    .filter((m) => m.r < 2)
    .sort((a, b) => a.r - b.r)
    .slice(0, 5)
    .map((m) => m.x);
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onInput" | "value"> & {
  /** the areas as the shop calls them, shown beside each town */
  zones: { key: string; label: string }[];
  onZone: (key: string) => void;
};

export function TownField({ zones, onZone, onBlur, ...input }: Props) {
  const name = NAME[useLang()];
  const [found, setFound] = useState<Town[]>([]);
  const [at, setAt] = useState(-1);
  const ref = useRef<HTMLInputElement>(null);
  // on a phone the field goes up as the list opens, so the keyboard does not cover the towns
  const listed = found.length > 0;
  useEffect(() => {
    if (listed && matchMedia("(pointer: coarse)").matches) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [listed]);
  const close = () => {
    setFound([]);
    setAt(-1);
  };
  const pick = (x: Town) => {
    const el = ref.current!;
    el.value = x.names[name];
    close();
    if (zones.some((z) => z.key === x.zone)) onZone(x.zone);
    // the form checks itself on input, as if it had been typed
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.form?.querySelector<HTMLInputElement>('[name="address"]')?.focus();
  };
  const typed = async () => {
    const all = await load();
    const el = ref.current;
    if (!el) return;
    // a full name that is already right needs no list, but still sets the area
    const same = all.filter((x) => x.names.some((n) => plain(n) === plain(el.value)));
    if (same.length === 1 && zones.some((z) => z.key === same[0].zone)) onZone(same[0].zone);
    // filled in by the browser, not typed: nothing to choose from
    if (document.activeElement !== el) return;
    const list = find(all, el.value);
    setFound(list.length === 1 && same.length === 1 ? [] : list);
    setAt(-1);
  };
  return (
    <div className="town">
      <input
        {...input}
        ref={ref}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls="town-list"
        aria-activedescendant={at >= 0 ? `town-${at}` : undefined}
        onFocus={() => void load()}
        onChange={() => void typed()}
        onBlur={(e) => {
          close();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (!found.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((i) => (i + (e.key === "ArrowDown" ? 1 : found.length) + (i < 0 && e.key === "ArrowUp" ? 1 : 0)) % found.length);
          } else if (e.key === "Enter" && at >= 0) {
            e.preventDefault();
            pick(found[at]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            close();
          }
        }}
      />
      <ul id="town-list" role="listbox" aria-label={t("المدينة / البلدة")} hidden={!listed}>
        {found.map((x, i) => (
          // pressed, not clicked: the field must not lose the cursor first
          <li key={x.names[0]} id={`town-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(x)}>
            <b>{x.names[name]}</b>
            <small>{zones.find((z) => z.key === x.zone)?.label}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
