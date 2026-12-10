import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Figure } from "../components/ArticleLayout";

const FS = 42000, N = 420000, WIN = 8400;
const count = (overlap: number) => { const step = Math.max(1, Math.round(WIN * (1 - overlap))); return Math.floor((N - WIN) / step) + 1; };

export default function WindowingDemo() {
  const [ov, setOv] = useState(0.5);
  const step = Math.round(WIN * (1 - ov));
  const shown = 1.0;                                        // seconds drawn
  const wins = useMemo(() => { const out: number[] = []; for (let s = 0; s + WIN <= shown * FS; s += step) out.push(s); return out; }, [step]);
  const lanes = 4, W = 1000, H = 190, laneH = 28, top = 56;
  const wave = useMemo(() => Array.from({ length: 400 }, (_, i) => { const t = i / 400; return 22 + 9 * Math.sin(t * 90) * (0.6 + 0.4 * Math.sin(t * 13)) + 4 * Math.sin(t * 310); }), []);
  return (
    <Figure title="Cutting a recording into windows" caption={<>The first second of a 10-second recording. Each bar is one 0.2-second window (8,400 samples). Raising the overlap makes windows start closer together, so one recording yields many more of them, each sharing samples with its neighbours. The waveform is an illustration.</>}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${wins.length} windows in the first second at ${Math.round(ov * 100)} percent overlap`}>
        <polyline points={wave.map((y, i) => `${(i / 399) * W},${y}`).join(" ")} fill="none" stroke="#6BF0A8" strokeWidth="1.4" opacity=".8" />
        {wins.map((s, i) => (
          <motion.rect key={`${step}-${s}`} x={(s / (shown * FS)) * W} y={top + (i % lanes) * laneH} width={(WIN / (shown * FS)) * W} height={laneH - 5} rx="3"
            fill={["#6BF0A8", "#5CC8FF", "#FFB547", "#C792FF"][i % 4]} fillOpacity=".28" stroke={["#6BF0A8", "#5CC8FF", "#FFB547", "#C792FF"][i % 4]}
            initial={{ opacity: 0, scaleX: 0.6 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: i * 0.015 }} style={{ transformOrigin: `${(s / (shown * FS)) * W}px 0px`, transformBox: "fill-box" }} />
        ))}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => <text key={t} x={(t / shown) * W} y={H - 4} textAnchor={t === 1 ? "end" : t === 0 ? "start" : "middle"} fontSize="12" fill="#5B7573">{t.toFixed(1)} s</text>)}
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-3 font-display text-sm text-dim">
        <label className="flex items-center gap-3">Overlap <input type="range" min={0} max={0.9} step={0.1} value={ov} onChange={(e) => setOv(+e.target.value)} className="w-44" aria-label="Window overlap" /><b className="w-10 text-ink">{Math.round(ov * 100)}%</b></label>
        <span>Windows per 10 s recording: <b className="text-lg text-phosphor">{count(ov)}</b></span>
        <span>Whole dataset (128 recordings): <b className="text-ink">{(count(ov) * 128).toLocaleString()}</b></span>
        {Math.abs(ov - 0.5) < 0.01 && <span className="text-amber">This project's choice: 99 per recording, 12,672 in total.</span>}
      </div>
    </Figure>
  );
}
