import { useState } from "react";
import type { ConfusionResp } from "../lib/api";

export default function ConfusionMatrix({ data }: { data: ConfusionResp }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const { classes, matrix } = data;
  const n = classes.length;
  const rowSum = matrix.map((r) => r.reduce((a, b) => a + b, 0));
  const short = (name: string) => name.split("_").map((w) => w[0]).join("");
  return (
    <div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `4.2rem repeat(${n}, minmax(0, 1fr))` }} role="table" aria-label="Confusion matrix: rows are true condition, columns are predicted condition">
        <div />
        {classes.map((c) => <div key={c.code} className="pb-1 text-center text-xs text-dim" title={c.name.replace(/_/g, " ")}>{short(c.name)}</div>)}
        {matrix.map((row, i) => (
          <div key={classes[i].code} className="contents" role="row">
            <div className="flex items-center pr-2 text-xs text-dim" title={classes[i].name.replace(/_/g, " ")}>{short(classes[i].name)}</div>
            {row.map((v, j) => {
              const f = rowSum[i] ? v / rowSum[i] : 0, diag = i === j;
              const on = hover && (hover[0] === i || hover[1] === j);
              return (
                <div key={j} role="cell" onPointerEnter={() => setHover([i, j])} onPointerLeave={() => setHover(null)}
                  title={`True ${classes[i].name.replace(/_/g, " ")}, predicted ${classes[j].name.replace(/_/g, " ")}: ${v} windows (${(f * 100).toFixed(0)}% of that condition)`}
                  className="grid aspect-square place-items-center rounded-[3px] text-[11px] tabular-nums"
                  style={{ background: diag ? `rgba(107,240,168,${0.06 + f * 0.8})` : `rgba(255,107,107,${f * 0.95})`, outline: on ? "1px solid #FFB547" : "none", color: f > 0.45 ? "#071012" : "#8FA7A3" }}>
                  {v > 0 ? v : ""}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-faint">Rows: true condition. Columns: predicted. Green diagonal = correct; red = confused with another condition. Shading is the share of that condition's windows.</p>
    </div>
  );
}
