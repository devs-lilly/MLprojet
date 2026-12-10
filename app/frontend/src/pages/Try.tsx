import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { predict, useMeta, useSample, useSamples, useSpectrogram, useSpectrum, useSweep } from "../lib/api";
import type { ClassInfo, ModelInfo, PredictResponse, SampleCard } from "../lib/api";
import { budgetLabel, color, MODEL_COLOR, pct, SENSOR_COLOR } from "../lib/classes";
import Scope from "../viz/Scope";
import SpectrumChart from "../viz/SpectrumChart";
import SpectrogramCanvas from "../viz/SpectrogramCanvas";
import ProbBars from "../viz/ProbBars";
import Gauge from "../viz/Gauge";
import { ApiNotice, Skeleton } from "../components/Notice";

const sizeLabel = (n: string) => n.replace("Accelerometer ", "Accel ").replace("Microphone", "Mic").replace("Temperature", "Temp");
const unitFix = (u: string) => u.replace("^2", "²");

/* ------------------------------------------------------------------ sample library */
function Spark({ spark, c }: { spark: number[][]; c: string }) {
  const n = spark.length, W = 120, H = 28;
  const top = spark.map(([, hi], i) => `${(i / (n - 1)) * W},${H / 2 - hi * (H / 2 - 1)}`);
  const bot = spark.map(([lo], i) => `${(i / (n - 1)) * W},${H / 2 - lo * (H / 2 - 1)}`).reverse();
  return <svg viewBox={`0 0 ${W} ${H}`} className="h-7 w-full" aria-hidden="true"><polygon points={[...top, ...bot].join(" ")} fill={c} opacity=".75" /></svg>;
}

function Library({ cards, active, onPick, showTruth, setShowTruth, classes }: { cards: SampleCard[]; active?: string; onPick: (id: string) => void; showTruth: boolean; setShowTruth: (b: boolean) => void; classes: ClassInfo[] }) {
  const ordered = useMemo(() => [...cards].sort((a, b) => ((parseInt(a.id.slice(1)) * 11) % 32) - ((parseInt(b.id.slice(1)) * 11) % 32)), [cards]);
  const pickRandom = () => onPick(ordered[Math.floor(Math.random() * ordered.length)].id);
  return (
    <section aria-label="Sample windows" className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Recordings</h2>
        <button onClick={pickRandom} className="rounded-md border border-line px-2.5 py-1 text-sm text-dim transition hover:border-phosphor hover:text-phosphor">Random window</button>
      </div>
      <p className="mt-1 text-sm text-faint">32 windows from recordings the models never trained on.</p>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-dim">
        <input type="checkbox" checked={showTruth} onChange={(e) => setShowTruth(e.target.checked)} className="accent-[#6BF0A8]" />
        Show the true condition
      </label>
      <ul className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-2 lg:grid lg:max-h-[620px] lg:grid-cols-1 lg:overflow-y-auto lg:overflow-x-visible lg:pb-0 lg:pr-1">
        {ordered.map((c, i) => {
          const on = c.id === active;
          return (
            <li key={c.id} className="min-w-[148px] shrink-0 lg:min-w-0">
              <button onClick={() => onPick(c.id)} aria-pressed={on} className={`w-full rounded-md border p-2.5 text-left transition ${on ? "border-phosphor bg-phosphor/10" : "border-line hover:border-faint"}`}>
                <span className="flex items-center justify-between text-sm">
                  <span className="font-medium">Window {i + 1}</span>
                  <span className="text-xs text-faint">{c.load.toLowerCase()}</span>
                </span>
                <Spark spark={c.spark[0]} c={showTruth ? color(c.fault_code) : "#6BF0A8"} />
                {showTruth && <span className="mt-0.5 flex items-center gap-1.5 text-xs text-dim"><i className="h-2 w-2 rounded-full" style={{ background: color(c.fault_code) }} />{classes.find((k) => k.code === c.fault_code)?.name.replace(/_/g, " ")}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ signal viewer */
type View = "wave" | "spectrum" | "spectrogram";

function Viewer({ sid, title, truth, children }: { sid?: string; title: string; truth: React.ReactNode; children?: React.ReactNode }) {
  const [view, setView] = useState<View>("wave");
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState(0);
  const [kind, setKind] = useState<"fft" | "welch">("welch");
  const [fmax, setFmax] = useState(1000);
  const [log, setLog] = useState(false);
  const [ch, setCh] = useState(0);
  const sample = useSample(sid, 2400);
  const spec = useSpectrum(view === "spectrum" ? sid : undefined);
  const gram = useSpectrogram(view === "spectrogram" ? sid : undefined, ch);
  useEffect(() => setPos(0), [zoom, sid]);

  const traces = useMemo(() => sample.data?.channels.map((c, i) => ({ label: sizeLabel(c.name), unit: unitFix(c.unit), data: c.data, color: SENSOR_COLOR[i] })) ?? [], [sample.data]);
  const span = 1 / zoom, z0 = pos * (1 - span), zoomRange: [number, number] = [z0, z0 + span];

  const tab = (v: View, t: string) => (
    <button role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`relative px-3 py-2 text-sm transition-colors ${view === v ? "text-phosphor" : "text-dim hover:text-ink"}`}>
      {t}{view === v && <motion.i layoutId="view-tab" className="absolute inset-x-2 bottom-0 h-[2px] bg-phosphor" />}
    </button>
  );
  const pill = (on: boolean) => `rounded px-2.5 py-1 text-xs transition ${on ? "bg-phosphor/15 text-phosphor" : "text-dim hover:text-ink"}`;

  return (
    <section aria-label="Signal viewer" className="reticle min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 pt-2">
        <div role="tablist" aria-label="Signal view" className="flex">{tab("wave", "Waveform")}{tab("spectrum", "Spectrum")}{tab("spectrogram", "Spectrogram")}</div>
        <div className="pb-2 text-sm text-dim">{title} · {truth}</div>
      </div>
      <div className="graticule-fine min-h-[370px] p-3">
        {!sid ? <p className="grid h-[340px] place-items-center text-dim">Pick a recording from the list to begin.</p>
          : sample.isLoading ? <Skeleton h={340} />
          : view === "wave" && sample.data ? <Scope traces={traces} durationMs={200} zoom={zoomRange} sweepMs={900} sweepKey={`${sid}-${zoom}-${pos}`} height={370} ariaLabel="All five sensor channels for this window" />
          : view === "spectrum" ? (spec.data ? <SpectrumChart data={spec.data} kind={kind} fmax={fmax} log={log} height={340} /> : <Skeleton h={340} />)
          : view === "spectrogram" ? (gram.data ? <SpectrogramCanvas data={gram.data} height={340} /> : <Skeleton h={340} />)
          : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line/70 px-4 py-2.5 text-sm text-dim">
        {view === "wave" && (<>
          <label className="flex items-center gap-2">Zoom
            <span className="flex">{[1, 2, 4, 8].map((z) => <button key={z} onClick={() => setZoom(z)} className={pill(zoom === z)}>{z}×</button>)}</span>
          </label>
          <label className={`flex items-center gap-2 ${zoom === 1 ? "opacity-40" : ""}`}>Position
            <input type="range" min={0} max={1} step={0.01} value={pos} disabled={zoom === 1} onChange={(e) => setPos(+e.target.value)} className="w-40" aria-label="Scroll position" />
          </label>
        </>)}
        {view === "spectrum" && (<>
          <span className="flex">{(["welch", "fft"] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={pill(kind === k)}>{k === "welch" ? "Welch PSD" : "FFT"}</button>)}</span>
          <span className="flex">{[1000, 10000].map((f) => <button key={f} onClick={() => setFmax(f)} className={pill(fmax === f)}>0–{f / 1000} kHz</button>)}</span>
          <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} className="accent-[#6BF0A8]" />Log frequency</label>
        </>)}
        {view === "spectrogram" && <span className="flex items-center gap-1">Sensor {["Accel 1", "Accel 2", "Accel 3", "Mic"].map((n, i) => <button key={n} onClick={() => setCh(i)} className={pill(ch === i)}>{n}</button>)}</span>}
        <span className="ml-auto text-faint">Temperature barely changes in 0.2 s; it matters across a whole recording.</span>
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ model panel */
function ModelPanel({ models, selected, setSelected, budget, setBudget, budgets, fracs, onRun, busy, hasSemiSelected }: {
  models: ModelInfo[]; selected: string[]; setSelected: (s: string[]) => void; budget: string; setBudget: (b: string) => void; budgets: string[];
  fracs: Record<string, number>; onRun: () => void; busy: boolean; hasSemiSelected: boolean;
}) {
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((m) => m !== id) : [...selected, id]);
  const idx = budgets.indexOf(budget);
  const group = (fam: "supervised" | "semi", title: string, sub: string) => (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium">{title}</legend>
      <p className="text-xs text-faint">{sub}</p>
      <div className="mt-2 space-y-1.5">
        {models.filter((m) => m.family === fam).map((m) => {
          const off = fam === "semi" && budget === "all";
          return (
            <label key={m.id} title={m.blurb} className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-sm transition ${selected.includes(m.id) && !off ? "border-line bg-raised" : "border-transparent"} ${off ? "cursor-not-allowed opacity-40" : "hover:border-line"}`}>
              <input type="checkbox" disabled={off} checked={selected.includes(m.id) && !off} onChange={() => toggle(m.id)} className="accent-[#6BF0A8]" />
              <i className="h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[m.id] }} />{m.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
  return (
    <section aria-label="Models" className="reticle p-4">
      <h2 className="font-display text-lg font-semibold">Models</h2>
      <div className="mt-3">
        <label htmlFor="budget" className="flex items-baseline justify-between text-sm"><span className="font-medium">Labeled recordings per class</span><span className="text-phosphor">{budget === "all" ? "all" : budget}</span></label>
        <input id="budget" type="range" min={0} max={budgets.length - 1} step={1} value={idx} onChange={(e) => setBudget(budgets[+e.target.value])} className="mt-2 w-full" aria-valuetext={budgetLabel(budget)} />
        <div className="flex justify-between px-0.5 text-xs text-faint">{budgets.map((b) => <span key={b} className={b === budget ? "text-ink" : ""}>{b}</span>)}</div>
        <p className="mt-2 text-xs text-dim">The models trained with {fracs[budget] ? <b className="text-ink">{pct(fracs[budget], 1)}</b> : "…"} of the training windows labeled{budget === "all" ? "." : "; they discard or pseudo-label the rest."}</p>
      </div>
      {group("supervised", "Supervised", "Learn from the labeled windows only")}
      {group("semi", "Semi-supervised", "Also use the unlabeled windows")}
      {budget === "all" && <p className="mt-3 text-xs text-amber">With every label known there is nothing unlabeled, so the semi-supervised methods are off.</p>}
      {budget !== "all" && !hasSemiSelected && <p className="mt-3 text-xs text-faint">Tip: select a self-training model to see what the unlabeled windows do.</p>}
      <button onClick={onRun} disabled={busy || !selected.length} className="mt-5 w-full rounded-md bg-phosphor px-4 py-2.5 font-medium text-glass shadow-[0_0_24px_rgba(107,240,168,.28)] transition hover:brightness-110 disabled:opacity-50">
        {busy ? "Predicting…" : "Predict this window"}
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ results */
function Results({ res, classes, models }: { res: PredictResponse; classes: ClassInfo[]; models: ModelInfo[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const right = res.results.filter((r) => r.correct).length;
  const label = (id: string) => models.find((m) => m.id === id)?.label ?? id;
  const nm = (code: string) => classes.find((c) => c.code === code)?.name.replace(/_/g, " ") ?? code;
  return (
    <section aria-label="Predictions" className="reticle p-4" aria-live="polite">
      <div className="rounded-md border p-3" style={{ borderColor: `${color(res.truth)}88`, background: `${color(res.truth)}10` }}>
        <p className="text-sm text-dim">True condition</p>
        <p className="font-display text-xl font-semibold" style={{ color: color(res.truth) }}>{res.truth_name.replace(/_/g, " ")}</p>
        <p className="mt-1 text-sm text-dim"><b className="text-ink">{right} of {res.results.length}</b> selected models got it right.</p>
      </div>
      <ul className="mt-3 space-y-2">
        {res.results.map((r) => {
          const expanded = open === r.model;
          return (
            <li key={r.model} className="rounded-md border border-line">
              <button className="w-full p-3 text-left" onClick={() => setOpen(expanded ? null : r.model)} aria-expanded={expanded}>
                <span className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-medium"><i className="h-2.5 w-2.5 rounded-full" style={{ background: MODEL_COLOR[r.model] }} />{label(r.model)}</span>
                  <span className={r.correct ? "text-phosphor" : "text-fault"}>{r.correct ? "Correct" : "Wrong"}</span>
                </span>
                <span className="mt-1.5 flex items-center justify-between text-sm">
                  <span style={{ color: color(r.prediction) }}>{nm(r.prediction)}</span>
                  <span className="tabular-nums text-dim">{r.has_probabilities ? pct(r.confidence, 0) : "hard label"}</span>
                </span>
                <span className="mt-2 flex h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                  {classes.map((c) => <motion.i key={c.code} className="h-full" style={{ background: color(c.code) }} initial={{ width: 0 }} animate={{ width: `${(r.probabilities[c.code] ?? 0) * 100}%` }} transition={{ duration: 0.6 }} />)}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="flex items-start gap-3 border-t border-line/70 p-3">
                      <div className="min-w-0 flex-1">
                        {r.has_probabilities ? <ProbBars classes={classes} probs={r.probabilities} truth={res.truth} /> : <p className="text-xs text-dim">This method assigns each window to a cluster and returns only its label, so there are no probabilities to show.</p>}
                        <p className="mt-2 text-xs text-faint">Predicted in {r.latency_ms.toFixed(1)} ms</p>
                      </div>
                      {r.has_probabilities && <Gauge value={r.confidence} color={color(r.prediction)} label={label(r.model)} />}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      <h3 className="mt-5 font-display text-base font-semibold">What stood out in this window</h3>
      <p className="text-xs text-faint">Features furthest from the training average (standard deviations).</p>
      <ul className="mt-2 space-y-1.5">
        {res.explain.map((e) => (
          <li key={e.feature} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-xs">
            <span className="truncate text-dim" title={e.feature}>{e.feature}</span>
            <span className="relative h-2 rounded bg-raised">
              <i className="absolute inset-y-0 left-1/2 w-px bg-faint" />
              <motion.i className="absolute inset-y-0 rounded" style={{ background: e.z > 0 ? "#FFB547" : "#5CC8FF", left: e.z > 0 ? "50%" : undefined, right: e.z < 0 ? "50%" : undefined }}
                initial={{ width: 0 }} animate={{ width: `${Math.min(50, (Math.abs(e.z) / 8) * 50)}%` }} transition={{ duration: 0.5 }} />
            </span>
            <span className="text-right tabular-nums text-ink">{e.z > 0 ? "+" : ""}{e.z.toFixed(1)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ page */
export default function Try() {
  const meta = useMeta();
  const samples = useSamples();
  const sweep = useSweep();
  const [sid, setSid] = useState<string>();
  const [showTruth, setShowTruth] = useState(false);
  const [selected, setSelected] = useState<string[]>(["RandomForest", "SelfTrain_RF", "LabelSpreading"]);
  const [budget, setBudget] = useState("3");
  const mut = useMutation({ mutationFn: predict });
  const ran = useRef(false);

  const fracs = useMemo(() => Object.fromEntries((sweep.data?.rows ?? []).filter((r) => r.method === "RandomForest").map((r) => [r.groups_per_class, r.labeled_frac])), [sweep.data]);
  const models = meta.data?.models ?? [];
  const effective = selected.filter((m) => !(budget === "all" && models.find((x) => x.id === m)?.family === "semi"));
  const hasSemi = selected.some((m) => models.find((x) => x.id === m)?.family === "semi");

  useEffect(() => { if (!sid && samples.data) { const o = [...samples.data].sort((a, b) => ((parseInt(a.id.slice(1)) * 11) % 32) - ((parseInt(b.id.slice(1)) * 11) % 32)); setSid(o[0].id); } }, [samples.data, sid]);
  const run = () => { if (sid && effective.length) { ran.current = true; mut.mutate({ sample_id: sid, models: effective, budget }); } };
  useEffect(() => { mut.reset(); ran.current = false; /* eslint-disable-next-line */ }, [sid]);
  useEffect(() => { if (!ran.current) return; const t = setTimeout(run, 200); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [budget, selected.join(",")]);

  const card = samples.data?.find((s) => s.id === sid);
  const res = mut.data && mut.data.sample_id === sid ? mut.data : undefined;
  const classes = meta.data?.classes ?? [];
  const truthNode = res ? <span style={{ color: color(res.truth) }}>{res.truth_name.replace(/_/g, " ")}</span> : showTruth && card ? <span style={{ color: color(card.fault_code) }}>{card.label.replace(/_/g, " ")}</span> : <span className="text-amber">condition hidden until you predict</span>;

  return (
    <div className="mx-auto max-w-[1380px] px-5 py-10 md:px-8">
      <h1 className="font-display text-4xl font-semibold md:text-5xl">Model bench</h1>
      <p className="mt-3 max-w-3xl text-dim">Choose a recording, look at what the sensors saw, and ask the models to name the condition. Then change how many labels they were trained with and watch the predictions move.</p>
      {(meta.error || samples.error) && <div className="mt-6"><ApiNotice error={meta.error ?? samples.error} /></div>}
      <div className="mt-8 grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)_380px]">
        {samples.data ? <Library cards={samples.data} active={sid} onPick={setSid} showTruth={showTruth} setShowTruth={setShowTruth} classes={classes} /> : <Skeleton h={500} />}
        <div className="min-w-0 space-y-5">
          <Viewer sid={sid} title={card ? `Window · ${card.load.toLowerCase()}` : "No window selected"} truth={truthNode} />
          {mut.error && <ApiNotice error={mut.error} />}
          {res && <Results res={res} classes={classes} models={models} />}
          {!res && !mut.isPending && <p className="reticle p-5 text-dim">Press <b className="text-ink">Predict this window</b> to see each model's answer. Nothing is hidden or retrained: the models were fitted in advance, and this window comes from a recording none of them saw.</p>}
        </div>
        <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          {meta.data ? <ModelPanel models={models} selected={selected} setSelected={setSelected} budget={budget} setBudget={setBudget} budgets={meta.data.budgets} fracs={fracs} onRun={run} busy={mut.isPending} hasSemiSelected={hasSemi} /> : <Skeleton h={420} />}
        </div>
      </div>
      <p className="mt-8 max-w-3xl text-sm text-faint">The demo models were trained once with one random choice of labeled recordings (seed {meta.data?.demo_seed ?? 0}). The Results page shows averages over five choices, which is the fairer picture: single draws vary a lot at small label counts.</p>
    </div>
  );
}
