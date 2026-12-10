import { useState } from "react";
import { scaleBand, scaleLinear } from "d3-scale";
import type { GainRow } from "../lib/api";
import { MODEL_COLOR } from "../lib/classes";
import { useSize } from "../lib/hooks";

/** Grouped bars: change in F1 versus the supervised baseline, per label budget. Above zero = unlabeled data helped. */
export default function GainBars({ rows, budgets, height = 340 }: { rows: GainRow[]; budgets: string[]; height?: number }) {
  const [wrap, { w }] = useSize<HTMLDivElement>();
  const [tip, setTip] = useState<GainRow | null>(null);
  const W = Math.max(w, 300), m = { l: 52, r: 12, t: 12, b: 36 };
  const methods = [...new Set(rows.map((r) => r.method))];
  const x0 = scaleBand<string>().domain(budgets).range([m.l, W - m.r]).paddingInner(0.22);
  const x1 = scaleBand<string>().domain(methods).range([0, x0.bandwidth()]).padding(0.12);
  const lim = Math.max(0.1, ...rows.map((r) => Math.abs(r.mean) + r.std)) * 1.05;
  const y = scaleLinear().domain([-lim, lim]).range([height - m.b, m.t]);
  const ticks = y.ticks(6);
  return (
    <div ref={wrap} className="relative" style={{ height }}>
      <svg width={W} height={height} role="img" aria-label="Change in F1 versus the supervised baseline for each semi-supervised method and label budget">
        {ticks.map((t) => (<g key={t}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#5B7573" : "#16292B"} /><text x={m.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5B7573">{t > 0 ? "+" : ""}{t.toFixed(2)}</text></g>))}
        {budgets.map((b) => <text key={b} x={x0(b)! + x0.bandwidth() / 2} y={height - 14} textAnchor="middle" fontSize="12" fill="#8FA7A3">{b}</text>)}
        <text x={(W + m.l) / 2} y={height - 1} textAnchor="middle" fontSize="11" fill="#5B7573">labeled recordings per class</text>
        {rows.map((r) => {
          const bx = x0(r.groups_per_class), mx = x1(r.method);
          if (bx === undefined || mx === undefined) return null;
          const x = bx + mx, top = Math.min(y(r.mean), y(0)), h = Math.abs(y(r.mean) - y(0)), cx = x + x1.bandwidth() / 2;
          return (
            <g key={`${r.method}-${r.groups_per_class}`} onPointerEnter={() => setTip(r)} onPointerLeave={() => setTip(null)}>
              <rect x={x} y={top} width={x1.bandwidth()} height={Math.max(h, 1)} fill={MODEL_COLOR[r.method]} opacity={tip && tip !== r ? 0.45 : 0.95} rx="1.5" />
              <line x1={cx} x2={cx} y1={y(r.mean - r.std)} y2={y(r.mean + r.std)} stroke="#E4F0EC" strokeOpacity=".55" />
            </g>
          );
        })}
      </svg>
      {tip && <div className="pointer-events-none absolute right-3 top-2 rounded-md border border-line bg-glass/95 px-3 py-2 text-xs shadow-xl"><p className="font-medium text-ink">{tip.method} vs {tip.vs}</p><p className="text-dim">{tip.groups_per_class} per class: <b className="text-ink">{tip.mean > 0 ? "+" : ""}{tip.mean.toFixed(3)}</b> F1 <span className="text-faint">±{tip.std.toFixed(2)} (5 draws)</span></p></div>}
    </div>
  );
}
