import { useEffect, useMemo, useState } from "react";
import { scalePoint, scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import type { SweepRow } from "../lib/api";
import { MODEL_COLOR, budgetLabel } from "../lib/classes";
import { useReducedMotion, useSize } from "../lib/hooks";

type Props = { rows: SweepRow[]; budgets: string[]; visible: Set<string>; height?: number; compact?: boolean };

/** F1-macro vs labeled recordings per class. Supervised = dashed, semi-supervised = solid, band = +/- 1 sd over seeds. */
export default function F1Chart({ rows, budgets, visible, height = 420, compact = false }: Props) {
  const [wrap, { w }] = useSize<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const [reveal, setReveal] = useState(reduced ? 1 : 0);   // 0..1, drives the left-to-right draw-in
  useEffect(() => {
    if (reduced) { setReveal(1); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / 1100)); setReveal(1 - Math.pow(1 - p, 3)); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);
  const m = { l: compact ? 38 : 52, r: 18, t: 14, b: compact ? 34 : 46 };
  const W = Math.max(w, 280), H = height;
  const x = useMemo(() => scalePoint<string>().domain(budgets).range([m.l, W - m.r]).padding(0.25), [budgets, W, m.l, m.r]);
  const y = useMemo(() => scaleLinear().domain([0, 0.85]).range([H - m.b, m.t]), [H, m.b, m.t]);

  const methods = useMemo(() => {
    const out: Record<string, { family: string; pts: { b: string; mean: number; sd: number }[] }> = {};
    rows.forEach((r) => {
      (out[r.method] ??= { family: r.family, pts: [] }).pts.push({ b: r.groups_per_class, mean: r.f1_mean, sd: r.f1_std });
    });
    Object.values(out).forEach((o) => o.pts.sort((a, b) => budgets.indexOf(a.b) - budgets.indexOf(b.b)));
    return out;
  }, [rows, budgets]);

  const ln = line<{ b: string; mean: number }>().x((d) => x(d.b)!).y((d) => y(d.mean));
  const ar = area<{ b: string; mean: number; sd: number }>().x((d) => x(d.b)!).y0((d) => y(Math.max(0, d.mean - d.sd))).y1((d) => y(d.mean + d.sd));
  const ticks = [0, 0.2, 0.4, 0.6, 0.8];
  const hoverB = hover !== null ? budgets[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    budgets.forEach((b, i) => { const d = Math.abs(x(b)! - px); if (d < bd) { bd = d; best = i; } });
    setHover(best);
  };

  const tip = hoverB
    ? Object.entries(methods).filter(([k]) => visible.has(k)).map(([k, o]) => ({ k, p: o.pts.find((p) => p.b === hoverB) })).filter((t) => t.p).sort((a, b) => b.p!.mean - a.p!.mean)
    : [];

  return (
    <div ref={wrap} className="relative w-full" style={{ height }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img"
        aria-label="F1-macro by number of labeled recordings per class, for supervised and semi-supervised methods">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#16292B" />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5B7573">{t.toFixed(1)}</text>
          </g>
        ))}
        {budgets.map((b) => (
          <g key={b}>
            <line x1={x(b)} x2={x(b)} y1={H - m.b} y2={H - m.b + 5} stroke="#21393B" />
            <text x={x(b)} y={H - m.b + 19} textAnchor="middle" fontSize="12" fill={hoverB === b ? "#E4F0EC" : "#8FA7A3"}>{b === "all" ? "all" : b}</text>
          </g>
        ))}
        {!compact && <text x={(W + m.l) / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="#5B7573">labeled recordings per class</text>}
        {!compact && <text transform={`translate(13 ${H / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fill="#5B7573">F1-macro on held-out recordings</text>}
        {hoverB && <line x1={x(hoverB)} x2={x(hoverB)} y1={m.t} y2={H - m.b} stroke="#6BF0A8" strokeOpacity=".4" strokeDasharray="3 4" />}
        <clipPath id={`f1-reveal-${compact ? "c" : "f"}`}><rect x={0} y={0} height={H} width={W * reveal + (reveal >= 1 ? 40 : 0)} /></clipPath>
        <g clipPath={`url(#f1-reveal-${compact ? "c" : "f"})`}>
        {Object.entries(methods).map(([k, o]) => {
          if (!visible.has(k)) return null;
          const c = MODEL_COLOR[k] ?? "#fff", d = ln(o.pts)!;
          return (
            <g key={k}>
              {o.pts.length > 1 && <path d={ar(o.pts) ?? ""} fill={c} opacity=".09" />}
              <path d={d} fill="none" stroke={c} strokeWidth={o.family === "semi" ? 2.4 : 1.8} strokeDasharray={o.family === "semi" ? undefined : "6 5"} />
              {o.pts.map((p) => <circle key={p.b} cx={x(p.b)} cy={y(p.mean)} r={hoverB === p.b ? 5 : 3} fill={o.family === "semi" ? c : "#071012"} stroke={c} strokeWidth="1.6" />)}
            </g>
          );
        })}
        </g>
      </svg>
      {hoverB && tip.length > 0 && (
        <div className="pointer-events-none absolute top-2 rounded-md border border-line bg-glass/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: Math.min(Math.max(x(hoverB)! + 12, 8), W - 190) }}>
          <p className="mb-1 font-medium text-ink">{budgetLabel(hoverB)}</p>
          {tip.map(({ k, p }) => (
            <p key={k} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-dim"><i className="inline-block h-2 w-2 rounded-full" style={{ background: MODEL_COLOR[k] }} />{k}</span>
              <span className="tabular-nums text-ink">{p!.mean.toFixed(3)} <span className="text-faint">±{p!.sd.toFixed(2)}</span></span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
