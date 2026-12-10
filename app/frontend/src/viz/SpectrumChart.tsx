import { useMemo, useState } from "react";
import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import type { Spectrum } from "../lib/api";
import { SENSOR_COLOR } from "../lib/classes";
import { useSize } from "../lib/hooks";

type Props = { data: Spectrum; kind: "fft" | "welch"; fmax: number; log?: boolean; height?: number; colors?: string[] };

export default function SpectrumChart({ data, kind, fmax, log = false, height = 320, colors = SENSOR_COLOR }: Props) {
  const [wrap, { w }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(w, 300), m = { l: 52, r: 16, t: 12, b: 38 };
  const series = useMemo(() => data.channels.map((c) => ({ name: c.name, f: c[kind].f, db: c[kind].db })), [data, kind]);
  const vis = useMemo(() => series.map((s) => { const idx = s.f.map((f, i) => (f <= fmax && f >= (log ? 20 : 0) ? i : -1)).filter((i) => i >= 0); return { ...s, f: idx.map((i) => s.f[i]), db: idx.map((i) => s.db[i]) }; }), [series, fmax, log]);
  const all = vis.flatMap((s) => s.db);
  const hi = Math.max(...all), lo = Math.max(Math.min(...all), hi - 90);
  const x = useMemo(() => (log ? scaleLog().domain([20, fmax]) : scaleLinear().domain([0, fmax])).range([m.l, W - m.r]), [log, fmax, W]);
  const y = scaleLinear().domain([lo, hi + 3]).range([height - m.b, m.t]);
  const ln = line<[number, number]>().x((d) => x(d[0])).y((d) => y(Math.max(d[1], lo)));
  const xt = log ? [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter((t) => t <= fmax) : x.ticks(fmax <= 1000 ? 10 : 8);
  const yt = y.ticks(5);
  const fmt = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${f}`);
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(((e.clientX - r.left) / r.width) * W);
  };
  const hf = hover !== null ? Math.min(fmax, Math.max(log ? 20 : 0, x.invert(hover))) : null;
  const nearest = (s: (typeof vis)[number]) => { let b = 0, d = Infinity; s.f.forEach((f, i) => { const dd = Math.abs(f - (hf ?? 0)); if (dd < d) { d = dd; b = i; } }); return b; };

  return (
    <div ref={wrap} className="relative" style={{ height }}>
      <svg width={W} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`${kind === "fft" ? "FFT magnitude" : "Welch power spectral density"} of each sensor, up to ${fmax} hertz`}>
        {yt.map((t) => (<g key={t}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#16292B" /><text x={m.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5B7573">{t}</text></g>))}
        {xt.map((t) => (<g key={t}><line x1={x(t)} x2={x(t)} y1={m.t} y2={height - m.b} stroke="#16292B" /><text x={x(t)} y={height - m.b + 17} textAnchor="middle" fontSize="11" fill="#5B7573">{fmt(t)}</text></g>))}
        <text x={(W + m.l) / 2} y={height - 4} textAnchor="middle" fontSize="12" fill="#5B7573">frequency (Hz)</text>
        <text transform={`translate(12 ${height / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fill="#5B7573">{kind === "fft" ? "magnitude (dB)" : "power density (dB)"}</text>
        {vis.map((s, i) => (
          <path key={s.name} d={ln(s.f.map((f, k) => [f, s.db[k]] as [number, number])) ?? ""} fill="none" stroke={colors[i]} strokeWidth="1.5" opacity=".92" style={{ filter: `drop-shadow(0 0 3px ${colors[i]}66)` }} />
        ))}
        {hf !== null && <line x1={x(hf)} x2={x(hf)} y1={m.t} y2={height - m.b} stroke="#FFB547" strokeOpacity=".6" strokeDasharray="3 4" />}
      </svg>
      <div className="pointer-events-none absolute right-3 top-2 flex flex-wrap justify-end gap-x-4 gap-y-1 rounded bg-glass/80 px-2 py-1 text-xs">
        {vis.map((s, i) => {
          const k = hf !== null ? nearest(s) : -1;
          return <span key={s.name} className="flex items-center gap-1.5 text-dim"><i className="h-2 w-2 rounded-full" style={{ background: colors[i] }} />{s.name.replace("Accelerometer ", "Accel ")}{k >= 0 && <b className="font-medium text-ink">{s.db[k].toFixed(0)} dB</b>}</span>;
        })}
        {hf !== null && <span className="text-amber">{hf.toFixed(0)} Hz</span>}
      </div>
    </div>
  );
}
