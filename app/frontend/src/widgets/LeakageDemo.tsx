import { useMemo, useState } from "react";
import { Figure } from "../components/ArticleLayout";
import { mulberry32 } from "../lib/rng";

const REC = 4, WINS = 28;

export default function LeakageDemo() {
  const [mode, setMode] = useState<"window" | "recording">("window");
  const [seed, setSeed] = useState(3);
  const grid = useMemo(() => {
    const r = mulberry32(seed);
    if (mode === "window") return Array.from({ length: REC }, () => Array.from({ length: WINS }, () => r() < 0.3));
    const test = Math.floor(r() * REC);
    return Array.from({ length: REC }, (_, i) => Array.from({ length: WINS }, () => i === test));
  }, [mode, seed]);
  const crossings = grid.reduce((n, row) => n + row.slice(1).filter((t, i) => t !== row[i]).length, 0);
  return (
    <Figure title="Why we split by recording, not by window" caption="Four recordings, 28 consecutive windows each. Neighbouring windows share half their samples, so they are near-duplicates. Cyan = training, amber = test. Marked joins are pairs of near-duplicate windows that end up on opposite sides of the split.">
      <div className="space-y-2" role="img" aria-label={`${crossings} near-duplicate window pairs cross the train-test split`}>
        {grid.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-24 shrink-0 font-display text-xs text-faint">Recording {i + 1}</span>
            <div className="flex flex-1">
              {row.map((t, j) => {
                const cross = j > 0 && row[j - 1] !== t;
                return <span key={j} className="relative h-7 flex-1 border-y border-glass" style={{ background: t ? "#FFB547" : "#5CC8FF", opacity: t ? 0.95 : 0.55, borderLeft: cross ? "2px solid #FF6B6B" : "1px solid #071012" }} />;
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 font-display text-sm text-dim">
        <span className="flex rounded-md border border-line p-0.5">
          {(["window", "recording"] as const).map((m) => <button key={m} onClick={() => setMode(m)} className={`rounded px-3 py-1.5 transition ${mode === m ? "bg-phosphor/15 text-phosphor" : "hover:text-ink"}`}>Split by {m}</button>)}
        </span>
        <button onClick={() => setSeed((s) => s + 1)} className="rounded-md border border-line px-3 py-1.5 hover:border-phosphor hover:text-phosphor">Reshuffle</button>
        <span>Near-duplicate pairs across the split: <b className={`text-lg ${crossings ? "text-fault" : "text-phosphor"}`}>{crossings}</b></span>
      </div>
      <p className="mt-3 max-w-xl font-display text-sm text-dim">{mode === "window" ? "A model tested on a window whose twin it trained on is partly being asked to remember, not to generalize. Scores from this split would look better than the model really is." : "Test windows come from a recording the model has never seen at all, which is the situation in real use."}</p>
    </Figure>
  );
}
