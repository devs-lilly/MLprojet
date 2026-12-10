import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { color } from "../lib/classes";
import { mulberry32, shuffle } from "../lib/rng";
import { Figure } from "../components/ArticleLayout";
import { Skeleton } from "../components/Notice";

type Rows = { rows: { code: string; name: string; recordings: number; windows_per_recording: number }[] };
const BUDGETS = ["1", "2", "3", "5", "8", "all"];

export default function MaskingGrid() {
  const { data } = useQuery({ queryKey: ["recordings"], queryFn: () => api<Rows>("/api/results/recordings"), staleTime: 3e5 });
  const [bi, setBi] = useState(2);
  const [seed, setSeed] = useState(0);
  const b = BUDGETS[bi];
  const picked = useMemo(() => (data?.rows ?? []).map((r, ci) => {
    const idx = shuffle(Array.from({ length: r.recordings }, (_, i) => i), mulberry32(seed * 101 + ci));
    return new Set(b === "all" ? idx : idx.slice(0, Math.min(+b, r.recordings)));
  }), [data, b, seed]);
  const total = (data?.rows ?? []).reduce((n, r) => n + r.recordings, 0);
  const lab = picked.reduce((n, s) => n + s.size, 0);
  return (
    <Figure title="Hiding labels, one recording at a time" caption="Each dot is one training recording (99 windows). Filled dots keep their label; hollow dots become unlabeled. Every condition always keeps at least one labeled recording. Move the slider, then reshuffle to see that which recordings stay labeled is a matter of luck.">
      {!data ? <Skeleton h={260} /> : (
        <>
          <div className="space-y-2">
            {data.rows.map((r, ci) => (
              <div key={r.code} className="flex items-center gap-3">
                <span className="w-40 shrink-0 truncate font-display text-xs text-dim">{r.name.replace(/_/g, " ")}</span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: r.recordings }, (_, i) => (
                    <span key={i} className="h-4 w-4 rounded-full border-2 transition-all duration-300" style={{ borderColor: color(r.code), background: picked[ci]?.has(i) ? color(r.code) : "transparent", boxShadow: picked[ci]?.has(i) ? `0 0 8px ${color(r.code)}88` : "none" }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 font-display text-sm text-dim">
            <label className="flex items-center gap-3">Labeled per condition
              <input type="range" min={0} max={BUDGETS.length - 1} step={1} value={bi} onChange={(e) => setBi(+e.target.value)} className="w-40" aria-label="Labeled recordings per condition" /><b className="w-8 text-ink">{b}</b></label>
            <button onClick={() => setSeed((s) => s + 1)} className="rounded-md border border-line px-3 py-1.5 hover:border-phosphor hover:text-phosphor">Reshuffle</button>
            <span><b className="text-lg text-phosphor">{lab}</b> of {total} recordings labeled · <b className="text-ink">{((lab / total) * 100).toFixed(1)}%</b> of windows</span>
          </div>
        </>
      )}
    </Figure>
  );
}
