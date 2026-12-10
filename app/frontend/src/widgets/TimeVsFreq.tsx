import { useMemo, useState } from "react";
import { useMeta, useSample, useSamples, useSpectrum } from "../lib/api";
import { color } from "../lib/classes";
import Scope from "../viz/Scope";
import SpectrumChart from "../viz/SpectrumChart";
import { Skeleton } from "../components/Notice";
import { Figure } from "../components/ArticleLayout";

export default function TimeVsFreq() {
  const meta = useMeta(), samples = useSamples();
  const [code, setCode] = useState("H_H");
  const sid = samples.data?.find((s) => s.fault_code === code)?.id;
  const sample = useSample(sid, 1200), spec = useSpectrum(sid);
  const traces = useMemo(() => sample.data ? [{ label: "Accel 1", unit: "m/s²", data: sample.data.channels[0].data, color: "#6BF0A8" }] : [], [sample.data]);
  const one = useMemo(() => spec.data ? { fs: spec.data.fs, channels: [spec.data.channels[0]] } : null, [spec.data]);
  return (
    <Figure title="The same 0.2 seconds, two ways" caption="Left: acceleration over time, what the sensor literally measures. Right: the same samples re-expressed as how much energy sits at each frequency. Switch condition and watch which view changes more.">
      <div className="mb-3 flex flex-wrap gap-2">
        {(meta.data?.classes ?? []).map((c) => (
          <button key={c.code} onClick={() => setCode(c.code)} aria-pressed={code === c.code} className="rounded-full border px-3 py-1 text-sm transition"
            style={{ borderColor: code === c.code ? color(c.code) : "#21393B", color: code === c.code ? color(c.code) : "#8FA7A3", background: code === c.code ? `${color(c.code)}14` : "transparent" }}>{c.name.replace(/_/g, " ")}</button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="graticule-fine rounded">{traces.length ? <Scope traces={traces} durationMs={200} sweepMs={900} sweepKey={code} height={260} laneLabels={false} /> : <Skeleton h={260} />}</div>
        <div>{one ? <SpectrumChart data={one} kind="welch" fmax={2000} height={260} colors={[color(code)]} /> : <Skeleton h={260} />}</div>
      </div>
    </Figure>
  );
}
