import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useSpring } from "framer-motion";
import { useMeta, useSample, useSamples, useSummary, useSweep } from "../lib/api";
import { budgetLabel, color, MODEL_COLOR, SENSOR_COLOR } from "../lib/classes";
import { useCountUp, useReducedMotion } from "../lib/hooks";
import Scope from "../viz/Scope";
import F1Chart from "../viz/F1Chart";
import { ApiNotice, Skeleton } from "../components/Notice";

const short = (n: string) => n.replace("Accelerometer ", "Accel ").replace("Microphone", "Mic");

function Hero() {
  const meta = useMeta();
  const samples = useSamples();
  const [code, setCode] = useState("H_H");
  const sample = samples.data?.find((s) => s.fault_code === code);
  const detail = useSample(sample?.id, 1200);
  const traces = useMemo(
    () => (detail.data ? [0, 2, 3].map((i, k) => ({ label: short(detail.data!.channels[i].name), unit: detail.data!.channels[i].unit, data: detail.data!.channels[i].data, color: SENSOR_COLOR[k] })) : []),
    [detail.data],
  );
  const name = meta.data?.classes.find((c) => c.code === code)?.name ?? "";

  return (
    <section className="graticule relative border-b border-line/60">
      <div className="mx-auto max-w-[1280px] px-5 pb-12 pt-10 md:px-8 md:pt-14">
        <h1 className="font-display max-w-5xl text-[clamp(2.3rem,5.2vw,4.5rem)] font-semibold leading-[1.02] tracking-tight">
          Diagnose a motor from the way it <span className="text-phosphor glow-text">shakes</span>.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-dim">
          Three accelerometers, a microphone and a thermocouple record a running induction motor 42,000 times a second. Choose a condition to see a real recording, then ask seven classifiers what they make of it.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/try" className="rounded-md bg-phosphor px-6 py-3 font-medium text-glass shadow-[0_0_28px_rgba(107,240,168,.35)] transition hover:brightness-110">Try the models</Link>
          <Link to="/article/pipeline" className="rounded-md border border-line px-6 py-3 transition hover:border-phosphor hover:text-phosphor">See how it was built</Link>
        </div>

        <div className="reticle mt-9 overflow-hidden">
          <div className="flex flex-wrap gap-2 border-b border-line/70 p-3" role="tablist" aria-label="Motor condition">
            {(meta.data?.classes ?? []).map((c) => (
              <button key={c.code} role="tab" aria-selected={code === c.code} onClick={() => setCode(c.code)}
                className="relative rounded-full border px-3.5 py-1.5 text-sm transition-colors"
                style={{ borderColor: code === c.code ? color(c.code) : "#21393B", color: code === c.code ? color(c.code) : "#8FA7A3", background: code === c.code ? `${color(c.code)}14` : "transparent" }}>
                {c.name.replace(/_/g, " ")}
              </button>
            ))}
          </div>
          <div className="graticule-fine p-2 md:p-4">
            {traces.length ? <Scope traces={traces} durationMs={200} sweepMs={1500} sweepKey={code} height={300} ariaLabel={`${name} recording, 0.2 seconds`} /> : <Skeleton h={300} />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-4 py-2.5 text-sm text-dim">
            <span><b className="font-medium text-ink">{name.replace(/_/g, " ")}</b>{sample && <> · {sample.load.toLowerCase()} · recording {sample.recording}</>}</span>
            <span>0.2 s window, 8,400 samples per channel · held out from training</span>
          </div>
        </div>
        {(meta.error || samples.error) && <div className="mt-4"><ApiNotice error={meta.error ?? samples.error} /></div>}
      </div>
    </section>
  );
}

function Spec({ k, v, unit, note }: { k: string; v: number; unit?: string; note: string }) {
  const reduced = useReducedMotion();
  const n = useCountUp(v, 1100, !reduced);
  return (
    <div className="border-l border-line pl-5">
      <dt className="text-sm text-dim">{k}</dt>
      <dd className="mt-1 font-display text-4xl font-semibold tabular-nums">{Math.round(n).toLocaleString()}{unit && <span className="ml-1 text-lg font-normal text-dim">{unit}</span>}</dd>
      <p className="mt-1 max-w-[16rem] text-sm text-faint">{note}</p>
    </div>
  );
}

function SpecSheet() {
  const { data } = useMeta();
  if (!data) return <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8"><Skeleton h={110} /></div>;
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-16 md:px-8" aria-label="Project at a glance">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
        <Spec k="Sampling rate" v={data.sampling_rate_hz / 1000} unit="kHz" note="Every sensor, in sync" />
        <Spec k="Motor conditions" v={data.classes.length} note="Healthy plus seven faults" />
        <Spec k="Features per window" v={data.n_features} note="Time, frequency and envelope measures" />
        <Spec k="Models to compare" v={data.models.length} note="Three supervised, four semi-supervised" />
      </dl>
    </section>
  );
}

function Doors() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 md:px-8">
      <h2 className="font-display text-3xl font-semibold md:text-4xl">What you can do here</h2>
      <div className="mt-8 grid gap-5 md:grid-cols-6">
        <Link to="/try" className="reticle group col-span-full p-7 transition hover:border-phosphor/60 md:col-span-4">
          <h3 className="font-display text-2xl font-semibold">Test the models on real recordings</h3>
          <p className="mt-2 max-w-lg text-dim">Pick one of 32 held-out windows, choose how many labeled recordings the models were allowed to see, and compare their predictions side by side with the true condition.</p>
          <div className="mt-6 flex items-end gap-1.5" aria-hidden="true">
            {[0.9, 0.2, 0.12, 0.05, 0.3, 0.08, 0.04, 0.1].map((h, i) => (
              <motion.span key={i} className="w-full rounded-sm" style={{ background: color(["H_H", "B_R", "F_B", "K_A", "R_M", "R_U", "S_W", "V_U"][i]), height: 54 * h + 4, transformOrigin: "bottom" }}
                initial={{ scaleY: 0.2 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.05, duration: 0.5 }} />
            ))}
          </div>
          <p className="mt-5 text-phosphor transition group-hover:translate-x-1">Open the model bench</p>
        </Link>
        <Link to="/results" className="reticle group col-span-full p-7 transition hover:border-phosphor/60 md:col-span-2">
          <h3 className="font-display text-xl font-semibold">Results, including the disappointing one</h3>
          <p className="mt-2 text-sm text-dim">How accuracy grows with labels, and why unlabeled data didn't help here.</p>
          <p className="mt-5 text-phosphor transition group-hover:translate-x-1">Explore the results</p>
        </Link>
        <Link to="/article/domain" className="reticle group col-span-full p-7 transition hover:border-phosphor/60 md:col-span-3">
          <h3 className="font-display text-xl font-semibold">The motor, the faults and the signals</h3>
          <p className="mt-2 text-sm text-dim">What each condition is, what the sensors pick up, and how to read a spectrum.</p>
          <p className="mt-5 text-phosphor transition group-hover:translate-x-1">Read the article</p>
        </Link>
        <Link to="/article/pipeline" className="reticle group col-span-full p-7 transition hover:border-phosphor/60 md:col-span-3">
          <h3 className="font-display text-xl font-semibold">How the pipeline was built</h3>
          <p className="mt-2 text-sm text-dim">From raw recordings to a fair test, with interactive demos of windowing, leakage and label masking.</p>
          <p className="mt-5 text-phosphor transition group-hover:translate-x-1">Read the article</p>
        </Link>
      </div>
    </section>
  );
}

const STEPS = [
  ["Understand the data", "553 MB of recordings across eight motor conditions, each run loaded and unloaded."],
  ["Clean it", "Check for gaps, duplicates and broken timestamps; flag outliers per recording."],
  ["Look at the signals", "Time traces, spectra, spectrograms and envelopes for every condition."],
  ["Cut into windows", "0.2 s slices with 50% overlap: 12,672 windows from 128 recordings."],
  ["Measure each window", "119 features: time statistics, spectral shape and envelope measures."],
  ["Split by recording", "Whole recordings go to train or test, so no window's twin leaks across."],
  ["Hide most labels", "Keep 1 to 8 labeled recordings per class; the rest become unlabeled."],
  ["Train the baselines", "Three supervised models see only the labeled windows."],
  ["Add unlabeled data", "Self-training, Label Spreading and cluster-then-label also see the rest."],
  ["Compare fairly", "Same labeled recordings, same test set, five random draws each."],
];

function Timeline() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 60%"] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });
  return (
    <section className="mx-auto mt-28 max-w-[1280px] px-5 md:px-8">
      <div className="grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="md:sticky md:top-28 md:self-start">
          <h2 className="font-display text-3xl font-semibold md:text-4xl">Ten notebooks, run in order</h2>
          <p className="mt-4 max-w-md text-dim">Each stage writes a file the next one reads, so the whole study can be re-run from the raw recordings.</p>
          <Link to="/article/pipeline" className="mt-6 inline-block text-phosphor hover:underline">Read the full walkthrough</Link>
        </div>
        <div ref={ref} className="relative pl-10">
          <div className="absolute bottom-2 left-[13px] top-2 w-px bg-line" />
          <motion.div className="absolute left-[12px] top-2 w-[3px] origin-top rounded bg-phosphor shadow-[0_0_12px_#6BF0A8]" style={{ scaleY, bottom: 8 }} />
          <ol className="space-y-8">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="relative">
                <span className="absolute -left-10 top-0.5 flex h-[27px] w-[27px] items-center justify-center rounded-full border border-line bg-glass text-xs text-phosphor">{i + 1}</span>
                <h3 className="font-display text-lg font-semibold">{t}</h3>
                <p className="mt-0.5 text-dim">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Finding() {
  const sweep = useSweep();
  const summary = useSummary();
  const budget = "3";
  const row = summary.data?.best_by_budget.find((b) => b.budget === budget);
  const visible = useMemo(() => new Set(["RandomForest", "SelfTrain_RF", "LabelSpreading", "ClusterThenLabel"]), []);
  return (
    <section className="mx-auto mt-28 max-w-[1280px] px-5 md:px-8">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <h2 className="font-display text-3xl font-semibold md:text-4xl">More labels helped. Unlabeled data didn't.</h2>
          <p className="mt-4 max-w-lg text-dim">
            We hid most training labels and asked whether the unlabeled windows could make up for them. {summary.data?.finding}
          </p>
          {row && (
            <p className="mt-4 max-w-lg text-dim">
              With {budgetLabel(budget)}, the best supervised model scores <b className="text-ink">{row.supervised_f1.toFixed(2)}</b> F1 ({row.best_supervised}); the best semi-supervised one scores <b className="text-ink">{row.semi_f1.toFixed(2)}</b> ({row.best_semi}).
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-dim">
            {[...visible].map((m) => <span key={m} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: MODEL_COLOR[m] }} />{m}</span>)}
          </div>
          <Link to="/results" className="mt-6 inline-block text-phosphor hover:underline">Open the full results</Link>
        </div>
        <div className="reticle p-4">
          {sweep.data ? <F1Chart rows={sweep.data.rows} budgets={sweep.data.budgets} visible={visible} height={300} compact /> : sweep.error ? <ApiNotice error={sweep.error} /> : <Skeleton h={300} />}
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <>
      <Hero />
      <SpecSheet />
      <Doors />
      <Timeline />
      <Finding />
    </>
  );
}
