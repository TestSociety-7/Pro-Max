"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type SalesDay = { key: string; label: string; cents: number; n: number };

const RANGES = [7, 14, 30] as const;

function money(cents: number, cur: string) {
  try {
    return new Intl.NumberFormat("ar-u-nu-latn", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(cents / 100);
  } catch {
    return String(Math.round(cents / 100));
  }
}

/** Counts up to a money amount (cents) when it first shows or changes. */
export function CountMoney({ cents, currency }: { cents: number; currency: string }) {
  const [v, setV] = useState(cents);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !cents) return setV(cents);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 1100);
      setV(Math.round(cents * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setV(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cents]);
  return <>{money(v, currency)}</>;
}

/**
 * Sales over the last days (orders not cancelled), one measure at a time:
 * sales amount or number of orders, for 7 / 14 / 30 days. The line draws itself in;
 * touching or hovering the chart shows that day's numbers.
 */
export function SalesChart({ days, currency }: { days: SalesDay[]; currency: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(14);
  const [metric, setMetric] = useState<"cents" | "n">("cents");
  const [hover, setHover] = useState<number | null>(null);
  const [drawKey, setDrawKey] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);

  const list = days.slice(-range);
  const prev = days.slice(-range * 2, -range);
  const total = list.reduce((s, d) => s + d[metric], 0);
  const prevTotal = prev.reduce((s, d) => s + d[metric], 0);
  const change = prev.length === range && prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const fmt = (v: number) => (metric === "cents" ? money(v, currency) : `${v.toLocaleString("en")} طلب`);

  const W = 640;
  const H = 220;
  const P = { t: 18, r: 14, b: 28, l: 14 };
  const max = Math.max(1, ...list.map((d) => d[metric]));
  // a round top value for the scale
  const top = useMemo(() => {
    const mag = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / mag) * mag || 1;
  }, [max]);
  // RTL page: the newest day is on the left, like reading time from right to left
  const x = (i: number) => W - P.r - (i / Math.max(1, list.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / top) * (H - P.t - P.b);
  const pts = list.map((d, i) => [x(i), y(d[metric])] as const);
  // smooth line through the points (monotone-ish cubic)
  const line = pts
    .map(([px, py], i) => {
      if (!i) return `M${px},${py}`;
      const [qx, qy] = pts[i - 1];
      const cx = (qx + px) / 2;
      return `C${cx},${qy} ${cx},${py} ${px},${py}`;
    })
    .join(" ");
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]},${H - P.b} L${pts[0][0]},${H - P.b} Z` : "";
  const labelEvery = range === 7 ? 1 : range === 14 ? 2 : 5;

  useEffect(() => setDrawKey((k) => k + 1), [range, metric]);

  const onMove = (e: React.PointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !list.length) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((W - P.r - px) / (W - P.l - P.r)) * (list.length - 1));
    setHover(Math.max(0, Math.min(list.length - 1, i)));
  };

  const h = hover !== null ? list[hover] : null;
  const best = list.reduce((b, d, i) => (d[metric] > list[b][metric] ? i : b), 0);

  return (
    <section className="card sales-chart" aria-label="رسم المبيعات">
      <div className="sc-head">
        <div>
          <h2>المبيعات</h2>
          <p className="sc-total">
            <b key={`${range}-${metric}`}>{metric === "cents" ? <CountMoney cents={total} currency={currency} /> : fmt(total)}</b>
            {change !== null && (
              <span className={`sc-change ${change >= 0 ? "up" : "down"}`}>
                {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%
                <small> عن الفترة السابقة</small>
              </span>
            )}
          </p>
        </div>
        <div className="sc-controls">
          <div className="sc-seg" role="group" aria-label="القيمة">
            <button type="button" aria-pressed={metric === "cents"} onClick={() => setMetric("cents")}>
              المبلغ
            </button>
            <button type="button" aria-pressed={metric === "n"} onClick={() => setMetric("n")}>
              عدد الطلبات
            </button>
          </div>
          <div className="sc-seg" role="group" aria-label="المدة">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {r} يوم
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sc-plot" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`المبيعات آخر ${range} يوم: ${fmt(total)}`}>
          <defs>
            <linearGradient id="sc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.42" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line key={g} x1={P.l} x2={W - P.r} y1={y(top * g)} y2={y(top * g)} className="sc-grid" />
          ))}
          <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} className="sc-axis" />
          <g key={drawKey}>
            <path d={area} fill="url(#sc-fill)" className="sc-area" />
            <path d={line} className="sc-line" pathLength={1} />
          </g>
          {h && hover !== null && (
            <g>
              <line x1={pts[hover][0]} x2={pts[hover][0]} y1={P.t} y2={H - P.b} className="sc-cross" />
              <circle cx={pts[hover][0]} cy={pts[hover][1]} r={5.5} className="sc-dot" />
            </g>
          )}
          {hover === null && list[best]?.[metric] > 0 && <circle cx={pts[best][0]} cy={pts[best][1]} r={4.5} className="sc-dot sc-best" />}
        </svg>
        <div className="sc-x" aria-hidden>
          {list.map((d, i) =>
            (list.length - 1 - i) % labelEvery === 0 ? (
              <span key={d.key} style={{ insetInlineStart: `${((W - x(i)) / W) * 100}%` }}>
                {d.label}
              </span>
            ) : null,
          )}
        </div>
        {h && hover !== null && (
          <div className="sc-tip" style={{ insetInlineStart: `${Math.min(80, Math.max(20, ((W - pts[hover][0]) / W) * 100))}%` }}>
            <small>{h.label}</small>
            <b>{money(h.cents, currency)}</b>
            <span>{h.n} طلب</span>
          </div>
        )}
        <span className="sc-scale" aria-hidden>
          {fmt(top)}
        </span>
      </div>

      <table className="sr-only">
        <caption>المبيعات يومياً</caption>
        <thead>
          <tr>
            <th>اليوم</th>
            <th>المبلغ</th>
            <th>الطلبات</th>
          </tr>
        </thead>
        <tbody>
          {list.map((d) => (
            <tr key={d.key}>
              <td>{d.label}</td>
              <td>{money(d.cents, currency)}</td>
              <td>{d.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
