import { useEffect, useRef } from "react";
import { useReducedMotion, useSize } from "../lib/hooks";

export type Trace = { label: string; unit?: string; data: number[]; color: string };

type Props = {
  traces: Trace[];
  durationMs: number;          // time span of the full data, for the time ruler
  zoom?: [number, number];     // visible fraction of the record, default [0, 1]
  sweepMs?: number;            // 0 = draw instantly, else animate the beam across
  sweepKey?: string | number;  // change to re-trigger the sweep
  height?: number;
  laneLabels?: boolean;
  className?: string;
  ariaLabel?: string;
};

/** Multi-lane oscilloscope. Each trace gets its own lane, auto-scaled to its own peak. */
export default function Scope({ traces, durationMs, zoom = [0, 1], sweepMs = 0, sweepKey, height = 320, laneLabels = true, className, ariaLabel }: Props) {
  const [wrap, { w }] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const raf = useRef(0);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || w < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = height * dpr;
    const ctx = cv.getContext("2d")!;
    ctx.scale(dpr, dpr);

    const padL = laneLabels ? 82 : 12, padR = 14, padT = 8, padB = 26;
    const plotW = w - padL - padR, plotH = height - padT - padB;
    const lanes = Math.max(1, traces.length), laneH = plotH / lanes;
    const [z0, z1] = zoom;

    const prepared = traces.map((t) => {
      const n = t.data.length;
      const a = Math.max(0, Math.floor(z0 * n)), b = Math.min(n, Math.ceil(z1 * n));
      const seg = t.data.slice(a, Math.max(a + 2, b));
      let mean = 0; for (const v of seg) mean += v; mean /= seg.length;
      let peak = 1e-9; for (const v of seg) peak = Math.max(peak, Math.abs(v - mean));
      return { t, seg, mean, peak };
    });

    function drawFrame(progress: number) {
      ctx.clearRect(0, 0, w, height);
      // graticule: 10 time divisions, 4 divisions per lane
      ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        const x = padL + (plotW * i) / 10;
        ctx.strokeStyle = i % 5 === 0 ? "rgba(107,240,168,.22)" : "rgba(107,240,168,.10)";
        ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
      }
      for (let l = 0; l < lanes; l++) {
        const top = padT + l * laneH;
        for (let j = 0; j <= 4; j++) {
          const y = top + (laneH * j) / 4;
          ctx.strokeStyle = j === 2 ? "rgba(107,240,168,.22)" : "rgba(107,240,168,.08)";
          ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
        }
        if (laneLabels) {
          ctx.fillStyle = prepared[l].t.color; ctx.font = "600 12px 'Bricolage Grotesque Variable', sans-serif"; ctx.textAlign = "left";
          ctx.fillText(prepared[l].t.label, 8, top + laneH / 2 - 2);
          ctx.fillStyle = "#5B7573"; ctx.font = "11px 'Bricolage Grotesque Variable', sans-serif";
          ctx.fillText(`±${prepared[l].peak.toPrecision(2)} ${(prepared[l].t.unit ?? "").replace("^2", "\u00B2")}`, 8, top + laneH / 2 + 12);
        }
      }
      // time ruler along the bottom edge
      ctx.fillStyle = "#5B7573"; ctx.font = "11px 'Bricolage Grotesque Variable', sans-serif"; ctx.textAlign = "center";
      for (let i = 0; i <= 10; i += 2) {
        const ms = durationMs * (z0 + (z1 - z0) * (i / 10));
        ctx.fillText(`${ms.toFixed(ms < 10 ? 1 : 0)} ms`, padL + (plotW * i) / 10, height - 8);
      }
      // traces
      prepared.forEach(({ t, seg, mean, peak }, l) => {
        const mid = padT + l * laneH + laneH / 2, amp = laneH * 0.42;
        const lastX = Math.max(2, Math.floor(plotW * progress));
        ctx.save();
        ctx.beginPath(); ctx.rect(padL, padT + l * laneH, lastX, laneH); ctx.clip();
        ctx.lineJoin = "round"; ctx.lineWidth = 1.4; ctx.strokeStyle = t.color;
        ctx.shadowColor = t.color; ctx.shadowBlur = 9;
        ctx.beginPath();
        const n = seg.length, step = Math.max(1, Math.floor(n / (plotW * 2)));
        for (let i = 0; i < n; i += step) {
          let v = seg[i];
          if (step > 1) { // keep peaks when decimating
            let lo = v, hi = v;
            for (let k = 1; k < step && i + k < n; k++) { lo = Math.min(lo, seg[i + k]); hi = Math.max(hi, seg[i + k]); }
            v = Math.abs(hi - mean) > Math.abs(lo - mean) ? hi : lo;
          }
          const x = padL + (i / (n - 1)) * plotW, y = mid - ((v - mean) / peak) * amp;
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
        if (progress < 1) { // beam head
          const x = padL + lastX, i = Math.min(n - 1, Math.floor((lastX / plotW) * (n - 1)));
          const y = mid - ((seg[i] - mean) / peak) * amp;
          ctx.fillStyle = "#fff"; ctx.shadowColor = t.color; ctx.shadowBlur = 16;
          ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
      });
    }

    cancelAnimationFrame(raf.current);
    if (!sweepMs || reduced) { drawFrame(1); return; }
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / sweepMs));
      drawFrame(1 - Math.pow(1 - p, 2));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [traces, w, height, zoom[0], zoom[1], sweepMs, sweepKey, reduced, durationMs, laneLabels]);

  return (
    <div ref={wrap} className={className} style={{ height }}>
      <canvas ref={canvas} style={{ width: "100%", height }} role="img"
        aria-label={ariaLabel ?? `Oscilloscope view of ${traces.map((t) => t.label).join(", ")}`} />
    </div>
  );
}
