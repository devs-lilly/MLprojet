import { useEffect, useRef, useState } from "react";
import type { SampleCard } from "./api";
import { gauss, mulberry32 } from "./rng";

export type ReadingStatus = "ok" | "unreliable" | "sensor_fault" | "invalid";
export type LiveEvent = {
  type: "prediction"; seq: number; t_start_s: number; t_end_s: number; status: ReadingStatus;
  prediction?: string; prediction_name?: string; confidence?: number; has_probabilities?: boolean;
  probabilities?: Record<string, number>; max_abs_z?: number; latency_ms: number; flat_channels?: string[]; detail?: string;
  model: string; budget: string; preview?: number[][];
};
export type DeviceInfo = { model: string; budget: string; hop_samples: number; window_samples: number; fs: number };

export const WIN = 8400;
export const N_CH = 5;
export const SENSOR_NAMES = ["Accel 1", "Accel 2", "Accel 3", "Mic", "Temp"];

export const wsUrl = (path: string) => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`;

/** Follow a session: every prediction a device (or the browser simulator) produces arrives here. */
export function useLiveMonitor(session: string) {
  const [conn, setConn] = useState<"connecting" | "open" | "closed">("connecting");
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [lastAt, setLastAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setEvents([]); setTotal(0); setDevice(null); setLastAt(0); setConn("connecting");
    let ws: WebSocket | null = null, retry = 0, stopped = false;
    const open = () => {
      ws = new WebSocket(wsUrl(`/api/live/watch?session=${encodeURIComponent(session)}`));
      ws.onopen = () => setConn("open");
      ws.onclose = () => { setConn("closed"); if (!stopped) retry = window.setTimeout(open, 1500); };
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.type === "device") setDevice(d);
        else if (d.type === "prediction") {
          setEvents((e) => [...e.slice(-119), d]);
          setTotal((n) => n + 1);
          setLastAt(Date.now());
        }
      };
    };
    open();
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { stopped = true; window.clearTimeout(retry); window.clearInterval(t); ws?.close(); };
  }, [session]);

  const streaming = conn === "open" && lastAt > 0 && now - lastAt < 2500;
  return { conn, device, events, total, streaming, latest: events[events.length - 1] as LiveEvent | undefined, clear: () => { setEvents([]); setTotal(0); } };
}

/* ------------------------------------------------------------------ browser-side simulated device */
type Raw = { data: Float32Array; mean: number[]; std: number[] };
const rawCache = new Map<string, Promise<Raw>>();
function loadRaw(id: string): Promise<Raw> {
  let p = rawCache.get(id);
  if (!p) {
    p = fetch(`/api/samples/${id}/raw`).then(async (r) => {
      if (!r.ok) throw new Error(`could not load ${id}`);
      const data = new Float32Array(await r.arrayBuffer());
      const mean: number[] = [], std: number[] = [];
      for (let c = 0; c < N_CH; c++) {
        let s = 0; for (let i = c; i < data.length; i += N_CH) s += data[i];
        const m = s / WIN; let v = 0;
        for (let i = c; i < data.length; i += N_CH) v += (data[i] - m) ** 2;
        mean.push(m); std.push(Math.sqrt(v / WIN));
      }
      return { data, mean, std };
    });
    rawCache.set(id, p);
  }
  return p;
}

export type SimSettings = { condition: string; noise: number; dropped: boolean[] };

/**
 * A fake device in the browser: it streams whole held-out windows of the chosen condition over the same
 * socket a real device would use. Fault, noise and unplugged sensors can be changed while it runs.
 */
export function useSimulatedDevice(opts: { running: boolean; session: string; model: string; budget: string; cards?: SampleCard[]; settings: SimSettings }) {
  const { running, session, model, budget, cards } = opts;
  const [state, setState] = useState<"idle" | "connecting" | "streaming" | "error">("idle");
  const [error, setError] = useState("");
  const [sentWindows, setSentWindows] = useState(0);
  const cfg = useRef(opts.settings); cfg.current = opts.settings;
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!running || !cards?.length) { setState("idle"); return; }
    setState("connecting"); setError(""); setSentWindows(0);
    const rnd = mulberry32(Date.now());
    let cur = { cond: "", k: 0 }, busy = false, timer = 0, dead = false;
    const ws = new WebSocket(wsUrl(`/api/live/ws?session=${encodeURIComponent(session)}&model=${model}&budget=${budget}&hop=${WIN}`));
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    const tick = async () => {
      if (busy || dead || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 2_000_000) return;
      busy = true;
      try {
        const { condition, noise, dropped } = cfg.current;
        const ids = cards.filter((c) => c.fault_code === condition).map((c) => c.id);
        if (!ids.length) return;
        if (cur.cond !== condition) cur = { cond: condition, k: Math.floor(rnd() * ids.length) };
        const raw = await loadRaw(ids[cur.k % ids.length]);
        cur.k++;
        const out = new Float32Array(raw.data);                       // one whole 0.2 s window (no seams inside)
        for (let c = 0; c < 4; c++) {
          for (let i = c; i < out.length; i += N_CH) {
            if (dropped[c]) out[i] = raw.mean[c];                     // unplugged sensor: flat line
            else if (noise > 0) out[i] += gauss(rnd) * (noise / 100) * raw.std[c];
          }
        }
        if (!dead && ws.readyState === WebSocket.OPEN) { ws.send(out.buffer); setSentWindows((n) => n + 1); }
      } catch (e) { setError(String(e)); setState("error"); }
      finally { busy = false; }
    };
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.type === "ready" && !timer) { setState("streaming"); tick(); timer = window.setInterval(tick, 200); } else if (d.type === "error") { setError(d.detail); setState("error"); } };
    ws.onerror = () => { setError("could not reach the API socket"); setState("error"); };
    ws.onclose = () => { if (!dead) setState((s) => (s === "error" ? s : "idle")); };
    return () => { dead = true; window.clearInterval(timer); ws.close(); wsRef.current = null; };
    // model/budget changes are sent as a config message below instead of reconnecting
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, session, cards]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "config", model, budget }));
  }, [model, budget]);

  return { state, error, sentWindows };
}
