import { describe, expect, it } from "vitest";
import { gauss, mulberry32, shuffle } from "./rng";
import { budgetLabel, color, pct } from "./classes";

describe("rng", () => {
  it("is reproducible for a seed and differs across seeds", () => {
    const a = Array.from({ length: 5 }, mulberry32(7)), b = Array.from({ length: 5 }, mulberry32(7)), c = Array.from({ length: 5 }, mulberry32(8));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
  it("shuffle keeps every element exactly once", () => {
    const out = shuffle([1, 2, 3, 4, 5, 6], mulberry32(1));
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("gauss is roughly centered", () => {
    const r = mulberry32(3);
    const mean = Array.from({ length: 4000 }, () => gauss(r)).reduce((a, b) => a + b, 0) / 4000;
    expect(Math.abs(mean)).toBeLessThan(0.1);
  });
});

describe("classes helpers", () => {
  it("gives every condition its own color", () => {
    const codes = ["H_H", "B_R", "F_B", "K_A", "R_M", "R_U", "S_W", "V_U"];
    expect(new Set(codes.map(color)).size).toBe(8);
  });
  it("formats budgets and percentages", () => {
    expect(budgetLabel("all")).toBe("all labels");
    expect(budgetLabel("3")).toBe("3 per class");
    expect(pct(0.235, 1)).toBe("23.5%");
  });
});
