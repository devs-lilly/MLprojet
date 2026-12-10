import type { LiveEvent } from "./live";

export type Verdict =
  | { kind: "none" }
  | { kind: "input"; reason: string }
  | { kind: "unsure"; windows: number }
  | { kind: "healthy"; confidence: number; windows: number }
  | { kind: "fault"; code: string; name: string; confidence: number; windows: number };

export const verdictKey = (v: Verdict) => (v.kind === "fault" ? `fault:${v.code}` : v.kind);

/** One verdict from the last `n` windows, so a single noisy window does not flip the display. */
export function smoothVerdict(events: LiveEvent[], n = 5, healthyCode = "H_H"): Verdict {
  const last = events[events.length - 1];
  if (!last) return { kind: "none" };
  if (last.status === "sensor_fault") return { kind: "input", reason: `Flat signal on ${(last.flat_channels ?? []).join(", ")}: is the sensor unplugged?` };
  if (last.status === "unreliable") return { kind: "input", reason: "The signal is far outside what the models were trained on (units, gain or heavy noise?). No prediction is trusted." };
  if (last.status === "invalid") return { kind: "input", reason: last.detail ?? "This window could not be analysed." };

  const recent = events.slice(-n).filter((e) => e.status === "ok" && e.prediction);
  const votes = new Map<string, number>();
  for (const e of recent) votes.set(e.prediction!, (votes.get(e.prediction!) ?? 0) + 1);
  const [code, count] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (!count || count / recent.length < 0.6) return { kind: "unsure", windows: recent.length };
  const mine = recent.filter((e) => e.prediction === code);
  const confidence = mine.reduce((s, e) => s + (e.confidence ?? 0), 0) / mine.length;
  return code === healthyCode
    ? { kind: "healthy", confidence, windows: recent.length }
    : { kind: "fault", code, name: mine[0].prediction_name ?? code, confidence, windows: recent.length };
}
