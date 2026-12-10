import { describe, expect, it } from "vitest";
import { smoothVerdict, verdictKey } from "./verdict";
import type { LiveEvent } from "./live";

const ev = (prediction: string, confidence = 0.9, status: LiveEvent["status"] = "ok", extra: Partial<LiveEvent> = {}): LiveEvent => ({
  type: "prediction", seq: 0, t_start_s: 0, t_end_s: 0.2, status, prediction, prediction_name: prediction, confidence, latency_ms: 50, model: "RandomForest", budget: "all", ...extra,
});

describe("smoothVerdict", () => {
  it("has no verdict before any data", () => expect(smoothVerdict([]).kind).toBe("none"));
  it("reports healthy when the recent windows agree", () => {
    const v = smoothVerdict([ev("H_H"), ev("H_H"), ev("H_H")]);
    expect(v.kind).toBe("healthy");
  });
  it("ignores a single stray window", () => {
    expect(smoothVerdict([ev("B_R"), ev("B_R"), ev("B_R"), ev("H_H"), ev("B_R")]).kind).toBe("fault");
  });
  it("names the fault and averages its confidence", () => {
    const v = smoothVerdict([ev("B_R", 0.8), ev("B_R", 0.6)]);
    expect(v).toMatchObject({ kind: "fault", code: "B_R" });
    expect(v.kind === "fault" && v.confidence).toBeCloseTo(0.7);
  });
  it("is unsure when windows disagree", () => {
    expect(smoothVerdict([ev("H_H"), ev("B_R"), ev("R_U"), ev("K_A"), ev("S_W")]).kind).toBe("unsure");
  });
  it("puts a bad latest reading ahead of older good ones", () => {
    const v = smoothVerdict([ev("H_H"), ev("H_H"), ev("", 0, "sensor_fault", { prediction: undefined, flat_channels: ["Accel 2"] })]);
    expect(v.kind === "input" && v.reason).toContain("Accel 2");
    expect(smoothVerdict([ev("H_H"), ev("H_H", 1, "unreliable")]).kind).toBe("input");
  });
  it("gives distinct keys per fault", () => {
    expect(verdictKey({ kind: "fault", code: "B_R", name: "x", confidence: 1, windows: 1 })).not.toBe(verdictKey({ kind: "fault", code: "R_U", name: "x", confidence: 1, windows: 1 }));
  });
});
