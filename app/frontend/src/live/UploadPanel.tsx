import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, type ClassInfo, type Meta } from "../lib/api";
import { color, pct, SENSOR_COLOR } from "../lib/classes";
import Scope from "../viz/Scope";
import ProbBars from "../viz/ProbBars";
import { HowTo, ModelPicker } from "./ui";

type Win = { i: number; t_start_s: number; t_end_s: number; status: string; prediction?: string; prediction_name?: string; confidence?: number; max_abs_z?: number; flat_channels?: string[] };
type UploadResult = {
  filename: string; duration_s: number; n_samples: number; hop_samples: number; model: string; budget: string; windows: Win[]; warnings: string[];
  episodes: { code: string; name: string; windows: number; t_start_s: number; t_end_s: number }[];
  summary: { verdict: string | null; verdict_name: string | null; confidence: number | null; agreement: number | null; share: Record<string, number>; window_counts: Record<string, number> };
  preview: { name: string; unit: string; data: number[] }[];
};

const EXAMPLES = [
  { label: "Healthy, then broken rotor bar", q: "H_H,B_R,H_H" },
  { label: "Healthy, then shaft wobble", q: "H_H,S_W" },
  { label: "Rotor unbalance only", q: "R_U" },
];
const nm = (s?: string | null) => (s ?? "").replace(/_/g, " ");

function Result({ r, classes }: { r: UploadResult; classes: ClassInfo[] }) {
  const s = r.summary, n = r.windows.length, dur = r.duration_s, hopS = r.hop_samples / 42000;
  const col = s.verdict ? (s.verdict === "H_H" ? "#6BF0A8" : "#FF6B6B") : "#FFB547";
  return (
    <div className="space-y-4" aria-live="polite">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="reticle overflow-hidden" aria-label="Recording and per-window predictions">
          <div className="border-b border-line/70 px-4 py-2.5 text-sm text-dim">{r.filename} · {dur.toFixed(1)} s · {n} windows</div>
          <div className="graticule-fine">
            <Scope traces={r.preview.map((c, i) => ({ label: c.name.replace("Accelerometer ", "Accel ").replace("Microphone", "Mic").replace("Temperature", "Temp"), unit: c.unit.replace("^2", "²").replace("Celsius", "°C"), data: c.data, color: SENSOR_COLOR[i] }))} durationMs={dur * 1000} height={300} ariaLabel="The uploaded recording, all five sensors" />
          </div>
          <div className="py-3" style={{ paddingLeft: 82, paddingRight: 14 }}>
            <div className="relative h-9" role="img" aria-label="Predicted condition over time">
              {r.windows.map((w, k) => {
                const widthS = k === n - 1 ? w.t_end_s - w.t_start_s : hopS;
                const ok = w.status === "ok";
                return <i key={w.i} title={`${w.t_start_s.toFixed(2)} s: ${ok ? `${nm(w.prediction_name)} (${pct(w.confidence ?? 0)})` : w.status.replace("_", " ")}`}
                  className={`absolute top-0 h-full ${ok ? "" : "border border-dashed border-amber/70"}`}
                  style={{ left: `${(w.t_start_s / dur) * 100}%`, width: `${(widthS / dur) * 100}%`, background: ok ? color(w.prediction!) : "transparent", opacity: ok ? 0.35 + 0.65 * (w.confidence ?? 0) : 1 }} />;
              })}
            </div>
            <div className="mt-1 flex justify-between text-xs text-faint"><span>0 s</span><span>{(dur / 2).toFixed(1)} s</span><span>{dur.toFixed(1)} s</span></div>
          </div>
        </section>

        <section className="reticle p-4" aria-label="Verdict">
          <p className="text-sm text-dim">Verdict for the whole recording</p>
          <div className="mt-2 rounded-md border p-3" style={{ borderColor: `${col}88`, background: `${col}12` }}>
            {s.verdict ? (<>
              <p className="font-display text-2xl font-semibold" style={{ color: col }}>{nm(s.verdict_name)}</p>
              <p className="mt-1 text-sm text-dim">{pct(s.confidence ?? 0)} mean confidence · {pct(s.agreement ?? 0)} of {s.window_counts.ok} trusted windows agree</p>
            </>) : <><p className="font-display text-xl font-semibold" style={{ color: col }}>No verdict</p><p className="mt-1 text-sm text-dim">None of the windows could be trusted.</p></>}
          </div>
          {s.verdict && <div className="mt-4"><p className="mb-2 text-xs text-faint">Share of windows by predicted condition</p><ProbBars classes={classes} probs={s.share} /></div>}
          {r.episodes.length > 0 && (
            <div className="mt-4 border-t border-line/70 pt-3">
              <p className="mb-2 text-xs text-faint">Fault episodes (2+ windows in a row)</p>
              <ul className="space-y-1.5 text-sm">{r.episodes.map((e, i) => <li key={i} className="flex items-baseline justify-between gap-2"><span style={{ color: color(e.code) }}>{nm(e.name)}</span><span className="tabular-nums text-dim">{e.t_start_s.toFixed(1)}–{e.t_end_s.toFixed(1)} s</span></li>)}</ul>
            </div>
          )}
          {r.warnings.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-line/70 pt-3 text-sm text-amber" role="alert">{r.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function UploadPanel({ meta }: { meta: Meta }) {
  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState("RandomForest");
  const [budget, setBudget] = useState("all");
  const [hop, setHop] = useState("8400");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = useMutation({
    mutationFn: (f: File) => {
      const fd = new FormData();
      fd.append("file", f); fd.append("model", model); fd.append("budget", budget); fd.append("hop", hop);
      return api<UploadResult>("/api/live/upload", { method: "POST", body: fd });
    },
  });
  const loadExample = async (q: string, label: string) => {
    const blob = await (await fetch(`/api/live/example.csv?conditions=${q}`)).blob();
    const f = new File([blob], `example_${label.toLowerCase().replace(/[^a-z]+/g, "_")}.csv`, { type: "text/csv" });
    setFile(f); setHop("8400"); run.mutate(f);
  };
  const pick = (f?: File | null) => { if (f) { setFile(f); run.reset(); } };

  return (
    <div className="space-y-4">
      <HowTo steps={[
        <>Drop a recording below, or press an example to load one. Files: <code className="rounded bg-raised px-1">.csv</code> <code className="rounded bg-raised px-1">.parquet</code> <code className="rounded bg-raised px-1">.npy</code> <code className="rounded bg-raised px-1">.f32</code>.</>,
        <>It needs five channels at <b className="text-ink">42 kHz</b>: Accelerometer 1, 2, 3 (m/s²), Microphone (V), Temperature (°C). CSV and Parquet use those names as column titles, or exactly five columns in that order.</>,
        <>The recording is cut into 0.2 s windows. Each gets a prediction, and the verdict is the average over the windows that look trustworthy. At least 8,400 samples (0.2 s) are needed; up to about 24 s.</>,
        <>Windows that look nothing like the training data are shown dashed and left out of the verdict.</>,
      ]} />
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="reticle space-y-5 p-4" aria-label="Upload settings">
          <div>
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
              className={`rounded-md border-2 border-dashed p-5 text-center text-sm transition ${drag ? "border-phosphor bg-phosphor/10" : "border-line"}`}>
              <p className="text-dim">{file ? <><b className="break-all text-ink">{file.name}</b><br /><span className="text-xs">{(file.size / 1024).toFixed(0)} KB</span></> : "Drop a recording here"}</p>
              <button onClick={() => input.current?.click()} className="mt-2 rounded-md border border-line px-3 py-1 text-dim transition hover:border-phosphor hover:text-phosphor">Choose a file</button>
              <input ref={input} type="file" accept=".csv,.txt,.parquet,.npy,.f32" className="sr-only" aria-label="Recording file" onChange={(e) => pick(e.target.files?.[0])} />
            </div>
            <button disabled={!file || run.isPending} onClick={() => file && run.mutate(file)}
              className="mt-3 w-full rounded-md bg-phosphor px-4 py-2.5 font-medium text-glass shadow-[0_0_24px_rgba(107,240,168,.28)] transition hover:brightness-110 disabled:opacity-50">
              {run.isPending ? "Analyzing…" : "Analyze recording"}
            </button>
          </div>
          <div>
            <p className="text-sm font-medium">Or try an example</p>
            <p className="text-xs text-faint">Built from held-out test windows</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {EXAMPLES.map((e) => <button key={e.q} onClick={() => loadExample(e.q, e.label)} className="rounded-md border border-line px-2.5 py-1.5 text-left text-sm text-dim transition hover:border-phosphor hover:text-phosphor">{e.label}</button>)}
              <a className="text-xs text-faint underline-offset-2 hover:text-phosphor hover:underline" href="/api/live/example.csv?conditions=H_H,B_R,H_H" download>Download the first example as CSV to see the format</a>
            </div>
          </div>
          <ModelPicker meta={meta} model={model} budget={budget} setModel={setModel} setBudget={setBudget} />
          <label className="block text-sm"><span className="font-medium">Window step</span>
            <select value={hop} onChange={(e) => setHop(e.target.value)} className="mt-1 w-full rounded-md border border-line bg-glass px-2.5 py-1.5 text-sm text-ink">
              <option value="8400">0.2 s, no overlap</option>
              <option value="4200">0.1 s, 50% overlap (as in training)</option>
            </select>
            <span className="mt-1 block text-xs text-faint">Use no overlap for the examples: they are stitched from separate recordings, and a window that straddles a seam is not physical.</span>
          </label>
        </aside>
        <div>
          {run.isError && <div role="alert" className="reticle p-5 text-sm"><p className="font-medium text-amber">That file could not be analyzed</p><p className="mt-1 text-dim">{run.error instanceof Error ? run.error.message : "Request failed."}</p></div>}
          {run.isPending && <div className="reticle flex h-72 items-center justify-center text-sm text-dim">Cutting into windows and predicting…</div>}
          {run.data && !run.isPending && <Result r={run.data} classes={meta.classes} />}
          {!run.data && !run.isPending && !run.isError && <div className="reticle flex h-72 items-center justify-center p-6 text-center text-sm text-dim">Results appear here: the recording, a prediction for every 0.2 s window, and one verdict.</div>}
        </div>
      </div>
    </div>
  );
}
