"use client";

import { useId, useMemo, useRef, useState } from "react";

const INK = "#3d40a8";
const RED = "#e1251b";
const GRID = "#e6e8f0";
const MUTED = "#6b6e85";

export function compactINR(paise: number): string {
  const r = paise / 100;
  const abs = Math.abs(r);
  if (abs >= 1_00_00_000) return `₹${(r / 1_00_00_000).toFixed(abs >= 10_00_00_000 ? 0 : 1)}Cr`;
  if (abs >= 1_00_000) return `₹${(r / 1_00_000).toFixed(abs >= 10_00_000 ? 0 : 1)}L`;
  if (abs >= 1_000) return `₹${(r / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}K`;
  return `₹${Math.round(r)}`;
}

const fullINR = (paise: number) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function niceMax(v: number, steps = 4): number {
  if (v <= 0) return steps;
  const raw = v / steps;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10;
  return nice * mag * steps;
}

type Point = { date: string; label: string; ratio: number | null; cumCollections: number; cumIncome: number };

/** Single-series line: cumulative payout-to-collection ratio. */
export function RatioLineChart({ points }: { points: Point[] }) {
  const W = 640;
  const H = 220;
  const pad = { l: 44, r: 56, t: 14, b: 28 };
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const gid = useId().replace(/:/g, "");
  const vals = points.map((p) => p.ratio ?? 0);
  const yMax = niceMax(Math.max(10, ...vals) * 1.1);
  const x = (i: number) => pad.l + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / yMax) * (H - pad.t - pad.b);
  const defined = points.map((p, i) => ({ p, i })).filter((d) => d.p.ratio !== null);
  const path = defined.map((d, k) => `${k === 0 ? "M" : "L"}${x(d.i).toFixed(1)},${y(d.p.ratio!).toFixed(1)}`).join(" ");
  const area = defined.length ? `${path} L${x(defined[defined.length - 1].i)},${y(0)} L${x(defined[0].i)},${y(0)} Z` : "";
  const last = defined[defined.length - 1];
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <div>
      <div className="relative">
        <svg
          ref={ref}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none select-none"
          role="img"
          aria-label="Payout to collection ratio, last 30 days"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={INK} stopOpacity="0.12" />
              <stop offset="1" stopColor={INK} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tv) => (
            <g key={tv}>
              <line x1={pad.l} x2={W - pad.r} y1={y(tv)} y2={y(tv)} stroke={GRID} strokeWidth="1" />
              <text x={pad.l - 8} y={y(tv) + 4} textAnchor="end" fontSize="11" fill={MUTED}>
                {Math.round(tv)}%
              </text>
            </g>
          ))}
          {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((i) =>
            points[i] ? (
              <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="11" fill={MUTED}>
                {points[i].label}
              </text>
            ) : null,
          )}
          {area ? <path d={area} fill={`url(#g${gid})`} /> : null}
          {path ? <path d={path} fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {last ? (
            <>
              <circle cx={x(last.i)} cy={y(last.p.ratio!)} r="5.5" fill="#fff" />
              <circle cx={x(last.i)} cy={y(last.p.ratio!)} r="4" fill={INK} />
              <text x={x(last.i) + 9} y={y(last.p.ratio!) + 4} fontSize="12" fontWeight="600" fill="#22246b">
                {last.p.ratio!.toFixed(1)}%
              </text>
            </>
          ) : null}
          {hp && hp.ratio !== null ? (
            <>
              <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={H - pad.b} stroke="#22246b" strokeOpacity="0.35" strokeWidth="1" />
              <circle cx={x(hover!)} cy={y(hp.ratio)} r="5.5" fill="#fff" />
              <circle cx={x(hover!)} cy={y(hp.ratio)} r="4" fill={INK} />
            </>
          ) : null}
        </svg>
        {hp ? (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-[170px] rounded-xl border border-line bg-white px-3 py-2 text-[13px] shadow-lg"
            style={{ left: `${Math.min(70, Math.max(2, (x(hover!) / W) * 100 - 10))}%` }}
          >
            <div className="text-[15px] font-bold text-ink">{hp.ratio === null ? "No collections yet" : `${hp.ratio.toFixed(1)}%`}</div>
            <div className="text-muted">{hp.label}</div>
            <div className="mt-1 flex justify-between gap-3"><span className="text-muted">Collected to date</span><span className="font-semibold">{fullINR(hp.cumCollections)}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted">Income to date</span><span className="font-semibold">{fullINR(hp.cumIncome)}</span></div>
          </div>
        ) : null}
      </div>
      <button type="button" className="mt-1 text-[13px] font-semibold text-muted underline" onClick={() => setTable((v) => !v)}>
        {table ? "Hide table" : "Show as table"}
      </button>
      {table ? (
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-muted"><th className="py-1">Date</th><th className="py-1 text-right">Collected to date</th><th className="py-1 text-right">Income to date</th><th className="py-1 text-right">Ratio</th></tr></thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date} className="border-t border-line/60">
                  <td className="py-1">{p.label}</td>
                  <td className="py-1 text-right tabular-nums">{fullINR(p.cumCollections)}</td>
                  <td className="py-1 text-right tabular-nums">{fullINR(p.cumIncome)}</td>
                  <td className="py-1 text-right tabular-nums">{p.ratio === null ? "—" : `${p.ratio.toFixed(1)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

type Day = { date: string; label: string; collections: number; income: number };

/** Two series on one rupee axis: money collected vs income credited, per day. */
export function DailyBarsChart({ days }: { days: Day[] }) {
  const W = 640;
  const H = 220;
  const pad = { l: 48, r: 8, t: 10, b: 28 };
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const yMax = useMemo(() => niceMax(Math.max(1, ...days.flatMap((d) => [d.collections, d.income]))), [days]);
  const slot = (W - pad.l - pad.r) / Math.max(1, days.length);
  const barW = Math.min(12, Math.max(3, (slot - 6) / 2));
  const y = (v: number) => pad.t + (1 - v / yMax) * (H - pad.t - pad.b);
  const base = y(0);
  const col = (cx: number, v: number, color: string, key: string) => {
    if (v <= 0) return null;
    const top = y(v);
    const h = base - top;
    const r = Math.min(4, h, barW / 2);
    const x0 = cx;
    const x1 = cx + barW;
    const d = `M${x0},${base} L${x0},${top + r} Q${x0},${top} ${x0 + r},${top} L${x1 - r},${top} Q${x1},${top} ${x1},${top + r} L${x1},${base} Z`;
    return <path key={key} d={d} fill={color} />;
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const hd = hover !== null ? days[hover] : null;
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-[13px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: INK }} /> Money collected</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: RED }} /> Income credited</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label="Money collected and income credited per day" onPointerLeave={() => setHover(null)}>
          {ticks.map((tv) => (
            <g key={tv}>
              <line x1={pad.l} x2={W - pad.r} y1={y(tv)} y2={y(tv)} stroke={GRID} strokeWidth="1" />
              <text x={pad.l - 8} y={y(tv) + 4} textAnchor="end" fontSize="11" fill={MUTED}>{compactINR(tv)}</text>
            </g>
          ))}
          {days.map((d, i) => {
            const cx = pad.l + i * slot + (slot - (barW * 2 + 2)) / 2;
            return (
              <g key={d.date} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${d.label}: collected ${fullINR(d.collections)}, income ${fullINR(d.income)}`}>
                <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill={hover === i ? "#22246b" : "transparent"} fillOpacity={hover === i ? 0.05 : 0} />
                {col(cx, d.collections, INK, "c")}
                {col(cx + barW + 2, d.income, RED, "i")}
              </g>
            );
          })}
          {[0, Math.floor((days.length - 1) / 2), days.length - 1].map((i) =>
            days[i] ? (
              <text key={i} x={pad.l + i * slot + slot / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={MUTED}>{days[i].label}</text>
            ) : null,
          )}
        </svg>
        {hd ? (
          <div className="pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-xl border border-line bg-white px-3 py-2 text-[13px] shadow-lg" style={{ left: `${Math.min(68, Math.max(2, ((hover! + 0.5) / days.length) * 100 - 10))}%` }}>
            <div className="text-muted">{hd.label}</div>
            <div className="mt-1 flex items-center justify-between gap-3"><span className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: INK }} />Collected</span><span className="font-bold text-ink">{fullINR(hd.collections)}</span></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: RED }} />Income</span><span className="font-bold text-ink">{fullINR(hd.income)}</span></div>
          </div>
        ) : null}
      </div>
      <button type="button" className="mt-1 text-[13px] font-semibold text-muted underline" onClick={() => setTable((v) => !v)}>
        {table ? "Hide table" : "Show as table"}
      </button>
      {table ? (
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-muted"><th className="py-1">Date</th><th className="py-1 text-right">Collected</th><th className="py-1 text-right">Income</th></tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date} className="border-t border-line/60"><td className="py-1">{d.label}</td><td className="py-1 text-right tabular-nums">{fullINR(d.collections)}</td><td className="py-1 text-right tabular-nums">{fullINR(d.income)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
