import { useQuery } from "@tanstack/react-query";

export type ClassInfo = { code: string; name: string };
export type ModelInfo = { id: string; family: "supervised" | "semi"; label: string; blurb: string };
export type Meta = {
  classes: ClassInfo[]; sensors: string[]; sampling_rate_hz: number; window_samples: number; window_seconds: number;
  overlap: number; n_features: number; n_features_raw: number; models: ModelInfo[]; budgets: string[]; semi_budgets: string[]; demo_seed: number;
};
export type SampleCard = {
  id: string; window_id: number; fault_code: string; label: string; load: string; recording: string; start_time_s: number;
  spark: number[][][];
};
export type Channel = { name: string; unit: string; data: number[] };
export type Sample = Omit<SampleCard, "spark"> & { fs: number; channels: Channel[] };
export type SpectrumChannel = { name: string; fft: { f: number[]; db: number[] }; welch: { f: number[]; db: number[] } };
export type Spectrum = { fs: number; channels: SpectrumChannel[] };
export type Spectrogram = { channel: string; fmax: number; duration_s: number; rows: number; cols: number; data: number[] };
export type Prediction = {
  model: string; family: string; budget: string; probabilities: Record<string, number>; prediction: string; prediction_name: string;
  confidence: number; has_probabilities: boolean; correct: boolean; latency_ms: number;
};
export type PredictResponse = {
  sample_id: string; truth: string; truth_name: string; results: Prediction[];
  explain: { feature: string; value: number; z: number }[];
};
export type SweepRow = {
  family: "supervised" | "semi"; method: string; groups_per_class: string; f1_mean: number; f1_std: number; acc_mean: number;
  labeled_frac: number; n_seeds: number;
};
export type GainRow = { method: string; vs: string; groups_per_class: string; mean: number; std: number };
export type Summary = {
  full_label_best: { method: string; f1: number };
  best_by_budget: { budget: string; best_supervised: string; supervised_f1: number; best_semi: string; semi_f1: number }[];
  finding: string;
};
export type ConfusionResp = { classes: ClassInfo[]; matrix: number[][]; recall: number[]; f1_macro: number; seed: number };
export type ClassSpectra = { freq_hz: number[]; classes: Record<string, { label: string; psd_db: Record<string, number[]> }> };

export class ApiError extends Error {}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  if (!r.ok) {
    let detail = r.statusText;
    try { detail = (await r.json()).detail ?? detail; } catch { /* keep status text */ }
    throw new ApiError(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return r.json();
}

const stale = { staleTime: 5 * 60_000, retry: 1 };
export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: () => api<Meta>("/api/meta"), ...stale });
export const useSamples = () => useQuery({ queryKey: ["samples"], queryFn: () => api<SampleCard[]>("/api/samples"), ...stale });
export const useSample = (id?: string, points = 0) =>
  useQuery({ queryKey: ["sample", id, points], queryFn: () => api<Sample>(`/api/samples/${id}?points=${points}`), enabled: !!id, ...stale });
export const useSpectrum = (id?: string) =>
  useQuery({ queryKey: ["spectrum", id], queryFn: () => api<Spectrum>(`/api/samples/${id}/spectrum`), enabled: !!id, ...stale });
export const useSpectrogram = (id?: string, channel = 0) =>
  useQuery({ queryKey: ["spectrogram", id, channel], queryFn: () => api<Spectrogram>(`/api/samples/${id}/spectrogram?channel=${channel}`), enabled: !!id, ...stale });
export const useSweep = () => useQuery({ queryKey: ["sweep"], queryFn: () => api<{ budgets: string[]; rows: SweepRow[] }>("/api/results/sweep"), ...stale });
export const useGain = () => useQuery({ queryKey: ["gain"], queryFn: () => api<{ rows: GainRow[] }>("/api/results/gain"), ...stale });
export const useSummary = () => useQuery({ queryKey: ["summary"], queryFn: () => api<Summary>("/api/results/summary"), ...stale });
export const useConfusion = (method: string, budget: string) =>
  useQuery({ queryKey: ["confusion", method, budget], queryFn: () => api<ConfusionResp>(`/api/results/confusion?method=${method}&budget=${budget}`), ...stale });
export const useClassSpectra = () => useQuery({ queryKey: ["classSpectra"], queryFn: () => api<ClassSpectra>("/api/spectra/classes"), ...stale });

export function predict(body: { sample_id: string; models: string[]; budget: string }) {
  return api<PredictResponse>("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
