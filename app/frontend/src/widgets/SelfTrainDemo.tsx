import { useMemo, useState } from "react";
import { Figure } from "../components/ArticleLayout";
import { gauss, mulberry32 } from "../lib/rng";

type Pt = { x: number; y: number; truth: 0 | 1; label: 0 | 1 | null; pseudo: boolean };
const COL = ["#5CC8FF", "#FFB547"];

function make(sep: number): Pt[] {
  const r = mulberry32(11), pts: Pt[] = [];
  for (let c = 0 as 0 | 1; c < 2; c++) for (let i = 0; i < 90; i++) pts.push({ x: (c ? sep : -sep) / 2 + gauss(r) * 0.8, y: gauss(r) * 0.8, truth: c, label: null, pseudo: false });
  [0, 1].forEach((c) => pts.filter((p) => p.truth === c).slice(0, 2).forEach((p) => (p.label = c as 0 | 1)));
  return pts;
}

function round(pts: Pt[], thr: number): Pt[] {
  const labeled = pts.filter((p) => p.label !== null);
  const next = pts.map((p) => ({ ...p }));
  next.forEach((p) => {
    if (p.label !== null) return;
    const nn = labeled.map((q) => ({ q, d: (q.x - p.x) ** 2 + (q.y - p.y) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 5);
    const ones = nn.filter((n) => n.q.label === 1).length, frac = Math.max(ones, nn.length - ones) / nn.length;
    if (frac >= thr) { p.label = ones * 2 > nn.length ? 1 : 0; p.pseudo = true; }
  });
  return next;
}

export default function SelfTrainDemo() {
  const [sep, setSep] = useState(3);
  const [thr, setThr] = useState(0.8);
  const [pts, setPts] = useState(() => make(3));
  const [steps, setSteps] = useState(0);
  const reset = (s = sep) => { setPts(make(s)); setSteps(0); };
  const pseudo = pts.filter((p) => p.pseudo), wrong = pseudo.filter((p) => p.label !== p.truth).length;
  const unl = pts.filter((p) => p.label === null).length;
  const X = (x: number) => 300 + x * 62, Y = (y: number) => 130 - y * 62;
  const step = () => { setPts((p) => round(p, thr)); setSteps((s) => s + 1); };
  const run = () => { let p = pts, s = steps; for (let i = 0; i < 12; i++) { const n = round(p, thr); s++; if (n.filter((q) => q.label !== null).length === p.filter((q) => q.label !== null).length) { p = n; break; } p = n; } setPts(p); setSteps(s); };
  const acc = useMemo(() => (pseudo.length ? 1 - wrong / pseudo.length : null), [pseudo.length, wrong]);
  return (
    <Figure title="Self-training on a toy problem" caption="Two classes, four labeled points (ringed), 176 unlabeled points. Each round, an unlabeled point is pseudo-labeled if its five nearest labeled neighbours agree strongly enough. Pull the classes together and watch early mistakes become 'labels' that later rounds trust.">
      <svg viewBox="0 0 600 260" className="w-full rounded graticule-fine" role="img" aria-label={`${pseudo.length} pseudo-labeled points, ${wrong} wrong`}>
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={p.label !== null && !p.pseudo ? 7 : 4.5} fill={p.label === null ? "#2a3f41" : COL[p.label]} fillOpacity={p.pseudo ? 0.85 : 1}
              stroke={p.pseudo && p.label !== p.truth ? "#FF6B6B" : p.label !== null && !p.pseudo ? "#fff" : "none"} strokeWidth={p.pseudo ? 2 : 1.5} />
          </g>
        ))}
      </svg>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 font-display text-sm text-dim">
        <button onClick={step} className="rounded-md bg-phosphor px-4 py-1.5 font-medium text-glass hover:brightness-110">Step</button>
        <button onClick={run} className="rounded-md border border-line px-3 py-1.5 hover:border-phosphor hover:text-phosphor">Run to the end</button>
        <button onClick={() => reset()} className="rounded-md border border-line px-3 py-1.5 hover:text-ink">Reset</button>
        <label className="flex items-center gap-2">Class separation <input type="range" min={1.2} max={4} step={0.2} value={sep} onChange={(e) => { setSep(+e.target.value); reset(+e.target.value); }} className="w-28" /></label>
        <label className="flex items-center gap-2">Confidence needed <input type="range" min={0.6} max={1} step={0.1} value={thr} onChange={(e) => setThr(+e.target.value)} className="w-24" /><b className="text-ink">{Math.round(thr * 100)}%</b></label>
      </div>
      <p className="mt-3 font-display text-sm text-dim" aria-live="polite">Round {steps}: <b className="text-ink">{pseudo.length}</b> points pseudo-labeled, <b className={wrong ? "text-fault" : "text-phosphor"}>{wrong}</b> of them wrong{acc !== null && <> ({(acc * 100).toFixed(0)}% correct)</>}; {unl} still unlabeled.</p>
    </Figure>
  );
}
