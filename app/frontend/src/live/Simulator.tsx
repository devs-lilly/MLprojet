import { useState } from "react";
import { useSamples, type Meta } from "../lib/api";
import { color } from "../lib/classes";
import { SENSOR_NAMES, useLiveMonitor, useSimulatedDevice } from "../lib/live";
import Monitor from "./Monitor";
import { HowTo, ModelPicker } from "./ui";

const nm = (s: string) => s.replace(/_/g, " ");
const SESSION = "sim-" + Math.random().toString(36).slice(2, 8);

export default function Simulator({ meta }: { meta: Meta }) {
  const cards = useSamples();
  const [running, setRunning] = useState(false);
  const [condition, setCondition] = useState("H_H");
  const [noise, setNoise] = useState(0);
  const [dropped, setDropped] = useState([false, false, false, false]);
  const [model, setModel] = useState("RandomForest");
  const [budget, setBudget] = useState("all");
  const monitor = useLiveMonitor(SESSION);
  const sim = useSimulatedDevice({ running, session: SESSION, model, budget, cards: cards.data, settings: { condition, noise, dropped } });
  const toggle = (i: number) => setDropped((d) => d.map((v, j) => (j === i ? !v : v)));

  return (
    <div className="space-y-4">
      <HowTo steps={[
        <>Press <b className="text-ink">Start motor</b>. A virtual motor streams real, held-out sensor data, one 0.2 s window every 0.2 s.</>,
        <>Pick another <b className="text-ink">motor condition</b> while it runs to inject a fault, and watch the status, history and events react.</>,
        <>Add <b className="text-ink">noise</b> or <b className="text-ink">unplug a sensor</b> to see how the models cope with a bad signal.</>,
        <>It uses the same socket a real device would. See <b className="text-ink">Connect a device</b> for that.</>,
      ]} />
      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="reticle space-y-5 p-4" aria-label="Simulated motor controls">
          <div>
            <button onClick={() => setRunning((r) => !r)} disabled={!cards.data}
              className={`w-full rounded-md px-4 py-2.5 font-medium transition disabled:opacity-50 ${running ? "border border-fault text-fault hover:bg-fault/10" : "bg-phosphor text-glass shadow-[0_0_24px_rgba(107,240,168,.28)] hover:brightness-110"}`}>
              {running ? "Stop motor" : "Start motor"}
            </button>
            <p className="mt-2 text-xs text-faint" role="status">{sim.state === "connecting" ? "Connecting…" : sim.state === "streaming" ? `Streaming · ${sim.sentWindows} windows sent` : sim.state === "error" ? <span className="text-fault">{sim.error}</span> : "Stopped"}</p>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Motor condition</legend>
            <p className="text-xs text-faint">The fault you inject</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {meta.classes.map((c) => (
                <button key={c.code} onClick={() => setCondition(c.code)} aria-pressed={condition === c.code}
                  className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition ${condition === c.code ? "border-transparent bg-raised" : "border-line hover:border-faint"}`}
                  style={condition === c.code ? { boxShadow: `inset 0 0 0 1.5px ${color(c.code)}` } : undefined}>
                  <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(c.code) }} />{nm(c.name)}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="noise" className="flex items-baseline justify-between text-sm"><span className="font-medium">Sensor noise</span><span className="text-phosphor tabular-nums">{noise}%</span></label>
            <input id="noise" type="range" min={0} max={30} step={1} value={noise} onChange={(e) => setNoise(+e.target.value)} className="mt-2 w-full" aria-valuetext={`${noise} percent`} />
            <p className="mt-1 text-xs text-faint">Added to the vibration and sound channels, as a share of each channel's own spread. Random Forest on the 32 held-out windows, one random draw: 88% correct clean, 84% at 5%, 44% at 10%. The "not trusted" check stays quiet until far more noise, so this failure is silent.</p>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Sensors</legend>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {dropped.map((d, i) => (
                <button key={i} onClick={() => toggle(i)} aria-pressed={d}
                  className={`rounded-md border px-2 py-1.5 text-xs transition ${d ? "border-amber text-amber" : "border-line text-dim hover:border-faint"}`}>
                  {SENSOR_NAMES[i]}: {d ? "unplugged" : "plugged in"}
                </button>
              ))}
            </div>
          </fieldset>

          <ModelPicker meta={meta} model={model} budget={budget} setModel={setModel} setBudget={setBudget} />
          <p className="text-xs text-faint">Replay, not a physical simulation: the signals are real held-out test windows played back to back. The models never saw them in training.</p>
        </aside>
        <Monitor monitor={monitor} classes={meta.classes} models={meta.models} empty={<>Press{" "}<b className="text-ink">Start motor</b>{" "}to stream sensor data.</>} />
      </div>
    </div>
  );
}
