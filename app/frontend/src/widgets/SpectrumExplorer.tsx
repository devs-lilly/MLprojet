import { useMemo, useState } from "react";
import { useClassSpectra } from "../lib/api";
import type { Spectrum } from "../lib/api";
import { color } from "../lib/classes";
import SpectrumChart from "../viz/SpectrumChart";
import { Skeleton } from "../components/Notice";
import { Figure } from "../components/ArticleLayout";

const CHANNELS = ["Accelerometer 1", "Accelerometer 2", "Accelerometer 3", "Microphone"];

export default function SpectrumExplorer() {
  const { data } = useClassSpectra();
  const [picked, setPicked] = useState<string[]>(["H_H", "B_R"]);
  const [ch, setCh] = useState(CHANNELS[0]);
  const [fmax, setFmax] = useState(1000);
  const [log, setLog] = useState(false);
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length >= 4 ? [...p.slice(1), c] : [...p, c]));
  const spec: Spectrum | null = useMemo(() => {
    if (!data || !picked.length) return null;
    return { fs: 42000, channels: picked.map((c) => ({ name: data.classes[c].label.replace(/_/g, " "), fft: { f: data.freq_hz, db: data.classes[c].psd_db[ch] }, welch: { f: data.freq_hz, db: data.classes[c].psd_db[ch] } })) };
  }, [data, picked, ch]);
  const pill = (on: boolean) => `rounded px-2.5 py-1 text-xs transition ${on ? "bg-phosphor/15 text-phosphor" : "text-dim hover:text-ink"}`;
  return (
    <Figure title="Compare the spectra of different conditions" caption="Average power spectrum of 24 randomly chosen windows per condition, from any recording (descriptive only; these are not the held-out samples). Pick up to four conditions and look for where their curves part ways.">
      {!data ? <Skeleton h={340} /> : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {Object.entries(data.classes).map(([code, c]) => (
              <button key={code} onClick={() => toggle(code)} aria-pressed={picked.includes(code)} className="rounded-full border px-3 py-1 text-sm transition"
                style={{ borderColor: picked.includes(code) ? color(code) : "#21393B", color: picked.includes(code) ? color(code) : "#8FA7A3", background: picked.includes(code) ? `${color(code)}14` : "transparent" }}>{c.label.replace(/_/g, " ")}</button>
            ))}
          </div>
          {spec && <SpectrumChart data={spec} kind="welch" fmax={fmax} log={log} height={330} colors={picked.map((c) => color(c))} />}
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-dim">
            <span className="flex">{CHANNELS.map((c) => <button key={c} onClick={() => setCh(c)} className={pill(ch === c)}>{c.replace("Accelerometer ", "Accel ").replace("Microphone", "Mic")}</button>)}</span>
            <span className="flex">{[1000, 10000].map((f) => <button key={f} onClick={() => setFmax(f)} className={pill(fmax === f)}>0–{f / 1000} kHz</button>)}</span>
            <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} className="accent-[#6BF0A8]" />Log frequency</label>
          </div>
        </>
      )}
    </Figure>
  );
}
