/** One color per fault class, chosen to stay distinguishable on the dark scope glass. */
export const CLASS_COLOR: Record<string, string> = {
  H_H: "#6BF0A8", B_R: "#FF6B6B", F_B: "#FFB547", K_A: "#5CC8FF",
  R_M: "#C792FF", R_U: "#FF8FD0", S_W: "#F2E34C", V_U: "#9AA8FF",
};
export const color = (code: string) => CLASS_COLOR[code] ?? "#8FA7A3";

export const MODEL_COLOR: Record<string, string> = {
  LogReg: "#8FA7A3", RandomForest: "#E4F0EC", HistGB: "#5CC8FF",
  SelfTrain_RF: "#6BF0A8", SelfTrain_HistGB: "#FFB547", LabelSpreading: "#C792FF", ClusterThenLabel: "#FF6B6B",
};
export const SENSOR_COLOR = ["#6BF0A8", "#5CC8FF", "#9AA8FF", "#FFB547", "#FF8FD0"];

export const budgetLabel = (b: string) => (b === "all" ? "all labels" : `${b} per class`);
export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
export const f2 = (x: number) => x.toFixed(2);
