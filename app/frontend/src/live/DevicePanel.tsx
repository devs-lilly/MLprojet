import { useState } from "react";
import type { Meta } from "../lib/api";
import { useLiveMonitor } from "../lib/live";
import Monitor from "./Monitor";
import { CodeBlock, HowTo, ModelPicker } from "./ui";

const SESSION_OK = /^[A-Za-z0-9_-]{1,32}$/;

function Flow() {
  const steps = [["Sensors", "3 accelerometers, mic, thermocouple"], ["Acquisition", "5 channels, 42,000 samples/s each"], ["Bridge", "script on a PC or Raspberry Pi"], ["This app", "windows, features, model"], ["This page", "status, history, alerts"]];
  return (
    <ol className="flex flex-wrap items-stretch gap-2 text-sm" aria-label="Data flow">
      {steps.map(([t, d], i) => (
        <li key={t} className="flex items-center gap-2">
          <span className="rounded-md border border-line bg-raised px-3 py-2"><b className="block text-ink">{t}</b><span className="text-xs text-dim">{d}</span></span>
          {i < steps.length - 1 && <span aria-hidden="true" className="text-phosphor">→</span>}
        </li>
      ))}
    </ol>
  );
}

export default function DevicePanel({ meta }: { meta: Meta }) {
  const [session, setSession] = useState("device");
  const [model, setModel] = useState("RandomForest");
  const [budget, setBudget] = useState("all");
  const valid = SESSION_OK.test(session);
  const monitor = useLiveMonitor(valid ? session : "device");
  const host = typeof location !== "undefined" ? location.host.replace(/:5173$/, ":8000") : "localhost:8000";
  const cmd = `python app/backend/scripts/stream_to_app.py --source sim --session ${session} --model ${model} --budget ${budget}`;
  const code = "rounded bg-raised px-1";

  return (
    <div className="space-y-4">
      <HowTo title="How to connect a device" steps={[
        <>Choose a <b className="text-ink">session name</b> (below). The device and this page meet in that session.</>,
        <>Run a stream with the command shown. With <code className={code}>--source sim</code> it pretends to be a device, so you can test the link without any hardware.</>,
        <>This page starts showing live predictions as soon as data arrives. With a real board, use <code className={code}>--source serial</code> and read the notes on hardware below first.</>,
      ]} />

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="reticle space-y-4 p-4" aria-label="Device connection settings">
          <label className="block text-sm"><span className="font-medium">Session name</span>
            <input value={session} onChange={(e) => setSession(e.target.value)} maxLength={32} aria-invalid={!valid}
              className={`mt-1 w-full rounded-md border bg-glass px-2.5 py-1.5 text-sm text-ink ${valid ? "border-line" : "border-fault"}`} />
            <span className={`mt-1 block text-xs ${valid ? "text-faint" : "text-fault"}`}>{valid ? "Letters, digits, - and _ (up to 32). Anyone who can reach this server can watch a session." : "Use only letters, digits, - and _."}</span>
          </label>
          <ModelPicker meta={meta} model={model} budget={budget} setModel={setModel} setBudget={setBudget} />
          <CodeBlock label="Run this in a terminal at the repo root">{cmd}</CodeBlock>
          <p className="text-xs text-faint">Needs <code className={code}>pip install websockets</code>. Add <code className={code}>--conditions H_H,B_R,R_U</code> to cycle faults, or <code className={code}>--host</code> if the API is elsewhere.</p>
        </aside>
        <Monitor monitor={monitor} classes={meta.classes} models={meta.models}
          empty={<>Waiting for a device on session{" "}<b className="text-ink">{session}</b>. Run the command on the left.</>} />
      </div>

      <section className="reticle space-y-5 p-5 text-sm" aria-label="Connection reference">
        <h2 className="font-display text-lg font-semibold">How the pieces fit</h2>
        <Flow />

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold">Streaming protocol</h3>
            <CodeBlock>{`ws://${host}/api/live/ws?session=${session}&model=${model}&budget=${budget}&hop=4200`}</CodeBlock>
            <ul className="list-disc space-y-1.5 pl-5 text-dim marker:text-phosphor">
              <li><b className="text-ink">Send</b> binary frames of little-endian <code className={code}>float32</code>, interleaved: <code className={code}>a1 a2 a3 mic temp</code> for sample 1, then sample 2, and so on. Any frame size that is a multiple of 20 bytes.</li>
              <li>Units: m/s², m/s², m/s², V, °C. Rate: 42,000 samples per second per channel.</li>
              <li><b className="text-ink">Receive</b> one JSON message per window (every <code className={code}>hop</code> samples, 8,400 = 0.2 s): <code className={code}>prediction</code>, <code className={code}>confidence</code>, <code className={code}>probabilities</code>, <code className={code}>status</code>, <code className={code}>latency_ms</code>.</li>
              <li><code className={code}>status</code> is <code className={code}>ok</code>, <code className={code}>unreliable</code> (far outside the training data), <code className={code}>sensor_fault</code> (flat channel) or <code className={code}>invalid</code>. Only <code className={code}>ok</code> is trustworthy.</li>
              <li>Text messages: <code className={code}>{`{"type":"config","model":"HistGB","budget":"5"}`}</code> switches model, <code className={code}>{`{"type":"reset"}`}</code> clears the buffer.</li>
            </ul>
            <CodeBlock label="One window over plain HTTP (168,000 bytes: 8400 samples × 5 channels × 4 bytes)">{`curl --data-binary @window.f32 \\\n  "http://${host}/api/live/window?model=${model}&budget=${budget}"`}</CodeBlock>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold">Before you wire a real board</h3>
            <ul className="list-disc space-y-2 pl-5 text-dim marker:text-amber">
              <li><b className="text-ink">Sampling speed.</b> The models need five synchronized channels at 42 kHz each. A classic Arduino Uno reads roughly 10,000 samples per second <i>in total</i>, which is far too slow. You need a faster board or external ADCs that sample all channels together.</li>
              <li><b className="text-ink">Sensors and units.</b> The models learned this dataset's accelerometers, microphone and thermocouple. Convert your readings to m/s², V and °C with <code className={code}>--scale</code> and <code className={code}>--offset</code>.</li>
              <li><b className="text-ink">Another motor is another problem.</b> A different motor, mounting or calibration is outside what was validated. The models still answer, and the answer may be confidently wrong. To use your own machine, collect labeled recordings and re-run the notebooks.</li>
              <li><b className="text-ink">Checks you get.</b> The bridge measures the real sample rate and warns if it is not 42 kHz. The server flags flat channels and signals far outside the training data. Subtle degradation, such as moderate noise, is <i>not</i> caught.</li>
              <li><b className="text-ink">Not tested on hardware.</b> The serial bridge and <code className={code}>arduino_example.ino</code> (it only illustrates the line format <code className={code}>a1,a2,a3,mic,temp</code>) have not been run against a physical board. The simulated device exercises the same socket end to end.</li>
            </ul>
            <CodeBlock label="Serial bridge for a board that prints one comma-separated line per sample">{`python app/backend/scripts/stream_to_app.py --source serial \\\n  --port /dev/ttyUSB0 --baud 2000000 \\\n  --scale 1,1,1,1,1 --offset 0,0,0,0,0 --session ${session}`}</CodeBlock>
          </div>
        </div>
      </section>
    </div>
  );
}
