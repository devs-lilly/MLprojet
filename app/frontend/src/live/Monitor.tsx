import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { ClassInfo, ModelInfo } from "../lib/api";
import { budgetLabel, color, pct, SENSOR_COLOR } from "../lib/classes";
import { N_CH, SENSOR_NAMES, type LiveEvent, type useLiveMonitor } from "../lib/live";
import { smoothVerdict, verdictKey } from "../lib/verdict";
import ProbBars from "../viz/ProbBars";
import Scope from "../viz/Scope";

const UNITS = ["m/s²", "m/s²", "m/s²", "V", "°C"];
const nm = (s?: string) => (s ?? "").replace(/_/g, " ");
type LogRow = { t: number; text: string; tone: "good" | "bad" | "warn" };

function Cell({ e }: { e?: LiveEvent }) {
  if (!e) return <i className="h-full flex-1 rounded-[2px] bg-raised/50" />;
  if (e.status !== "ok") {
    return <i title={`${e.t_start_s.toFixed(1)} s: ${e.status.replace("_", " ")}`} className="flex h-full flex-1 items-center justify-center rounded-[2px] border border-dashed border-amber/70 text-[9px] leading-none text-amber">!</i>;
  }
  return <i title={`${e.t_start_s.toFixed(1)} s: ${nm(e.prediction_name)} (${pct(e.confidence ?? 0)})`} className="h-full flex-1 rounded-[2px]" style={{ background: color(e.prediction!), opacity: 0.35 + 0.65 * (e.confidence ?? 0) }} />;
}

export default function Monitor({ monitor, classes, models, empty }: { monitor: ReturnType<typeof useLiveMonitor>; classes: ClassInfo[]; models: ModelInfo[]; empty: ReactNode }) {
  const { conn, device, events, total, streaming, latest } = monitor;
  const verdict = smoothVerdict(events);
  const key = verdictKey(verdict);
  const [log, setLog] = useState<LogRow[]>([]);
  const lastKey = useRef("none");

  useEffect(() => {
    if (!events.length) { lastKey.current = "none"; setLog([]); return; }
    if (key === lastKey.current || key === "none") return;
    lastKey.current = key;
    const t = latest?.t_start_s ?? 0;
    const text = verdict.kind === "fault" ? `${nm(verdict.name)} suspected`
      : verdict.kind === "healthy" ? "Reads healthy"
      : verdict.kind === "input" ? "Input problem" : "Predictions disagree";
    const tone = verdict.kind === "fault" ? "bad" : verdict.kind === "healthy" ? "good" : "warn";
    setLog((l) => [{ t, text, tone } as LogRow, ...l].slice(0, 7));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, events.length === 0]);

  const timed = events.filter((e) => e.status === "ok" || e.status === "unreliable").slice(-20);   // faults skip the model
  const meanLat = timed.length ? timed.reduce((s, e) => s + e.latency_ms, 0) / timed.length : 0;
  const modelLabel = models.find((m) => m.id === (device?.model ?? latest?.model))?.label ?? device?.model;
  const pill = conn !== "open" ? { t: "Reconnecting to the API…", c: "text-amber", dot: "bg-amber" }
    : streaming ? { t: "Live", c: "text-phosphor", dot: "bg-phosphor animate-pulse" }
    : events.length ? { t: "Stream paused", c: "text-amber", dot: "bg-amber" } : { t: "Waiting for data", c: "text-dim", dot: "bg-faint" };

  const tone = verdict.kind === "fault" ? { c: "#FF6B6B", bg: "rgba(255,107,107,.10)" }
    : verdict.kind === "healthy" ? { c: "#6BF0A8", bg: "rgba(107,240,168,.08)" }
    : verdict.kind === "none" ? { c: "#8FA7A3", bg: "transparent" } : { c: "#FFB547", bg: "rgba(255,181,71,.08)" };
  const cells: (LiveEvent | undefined)[] = [...Array(Math.max(0, 60 - events.length)).fill(undefined), ...events.slice(-60)];
  const traces = latest?.preview?.slice(0, N_CH).map((d, i) => ({ label: SENSOR_NAMES[i], unit: UNITS[i], data: d, color: SENSOR_COLOR[i] }));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <section className="reticle overflow-hidden" aria-label="Live signal">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-2.5 text-sm">
            <span className={`flex items-center gap-2 font-medium ${pill.c}`}><i className={`h-2 w-2 rounded-full ${pill.dot}`} />{pill.t}</span>
            <span className="text-dim">{device ? <>{modelLabel} · {budgetLabel(device.budget)} · 0.2 s windows</> : "no device connected"}</span>
          </div>
          <div className="graticule-fine">
            {traces ? <Scope traces={traces} durationMs={200} height={300} ariaLabel="Latest 0.2 second window of all five sensors" />
              : <div className="flex h-[300px] items-center justify-center p-6 text-center text-sm text-dim">{empty}</div>}
          </div>
        </section>

        <section className="reticle p-4" aria-label="Prediction history">
          <div className="flex items-baseline justify-between"><h3 className="font-display text-base font-semibold">Last 12 seconds</h3><span className="text-xs text-faint">one cell per 0.2 s window</span></div>
          <div className="mt-3 flex h-12 gap-[2px]" role="img" aria-label="Prediction history, one colored cell per window">{cells.map((e, i) => <Cell key={i} e={e} />)}</div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-dim">
            {classes.map((c) => <li key={c.code} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: color(c.code) }} />{nm(c.name)}</li>)}
            <li className="flex items-center gap-1.5"><i className="flex h-2.5 w-2.5 items-center justify-center rounded-[2px] border border-dashed border-amber/70" />not trusted</li>
          </ul>
        </section>
      </div>

      <div className="space-y-4">
        <section className="reticle p-4" aria-live="polite" aria-label="Current verdict">
          <p className="text-sm text-dim">Motor status <span className="text-faint">(last 5 windows)</span></p>
          <motion.div key={key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-md border p-3" style={{ borderColor: `${tone.c}88`, background: tone.bg }}>
            {verdict.kind === "none" && <p className="font-display text-xl font-semibold text-dim">No data yet</p>}
            {verdict.kind === "healthy" && <><p className="font-display text-2xl font-semibold" style={{ color: tone.c }}>Healthy</p><p className="mt-1 text-sm text-dim">{pct(verdict.confidence)} average confidence</p></>}
            {verdict.kind === "fault" && <><p className="text-xs font-medium text-fault">Fault suspected</p><p className="font-display text-2xl font-semibold" style={{ color: tone.c }}>{nm(verdict.name)}</p><p className="mt-1 text-sm text-dim">{pct(verdict.confidence)} average confidence over {verdict.windows} windows</p></>}
            {verdict.kind === "unsure" && <><p className="font-display text-xl font-semibold" style={{ color: tone.c }}>Predictions disagree</p><p className="mt-1 text-sm text-dim">The last windows point to different conditions. Treat this as unknown.</p></>}
            {verdict.kind === "input" && <><p className="font-display text-xl font-semibold" style={{ color: tone.c }}>Check the input</p><p className="mt-1 text-sm text-dim">{verdict.reason}</p></>}
          </motion.div>
          {latest?.status === "ok" && latest.probabilities && (
            <div className="mt-4"><p className="mb-2 text-xs text-faint">Latest window{!latest.has_probabilities && " (this model gives hard labels only)"}</p><ProbBars classes={classes} probs={latest.probabilities} /></div>
          )}
        </section>

        <section className="reticle p-4" aria-label="Events and statistics">
          <h3 className="font-display text-base font-semibold">Events</h3>
          {log.length === 0 ? <p className="mt-2 text-sm text-faint">Status changes will be listed here.</p> : (
            <ol className="mt-2 space-y-1.5 text-sm">
              {log.map((r, i) => <li key={`${r.t}-${i}`} className="flex items-baseline gap-2"><span className="w-14 shrink-0 tabular-nums text-faint">{r.t.toFixed(1)} s</span><span className={r.tone === "bad" ? "text-fault" : r.tone === "good" ? "text-phosphor" : "text-amber"}>{r.text}</span></li>)}
            </ol>
          )}
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line/70 pt-3 text-center">
            <div><dt className="text-xs text-faint">Windows</dt><dd className="font-display text-lg tabular-nums">{total}</dd></div>
            <div><dt className="text-xs text-faint">Per window</dt><dd className="font-display text-lg tabular-nums">{meanLat ? `${meanLat.toFixed(0)} ms` : "–"}</dd></div>
            <div><dt className="text-xs text-faint">Window</dt><dd className="font-display text-lg tabular-nums">0.2 s</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}
