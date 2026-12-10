import { motion } from "framer-motion";
import type { ClassInfo } from "../lib/api";
import { color } from "../lib/classes";

export default function ProbBars({ classes, probs, truth }: { classes: ClassInfo[]; probs: Record<string, number>; truth?: string }) {
  const order = [...classes].sort((a, b) => (probs[b.code] ?? 0) - (probs[a.code] ?? 0));
  return (
    <ul className="space-y-1.5" aria-label="Class probabilities">
      {order.map((c) => {
        const p = probs[c.code] ?? 0;
        return (
          <li key={c.code} className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-2 text-xs">
            <span className="truncate text-dim" title={c.name}>{c.name.replace(/_/g, " ")}{truth === c.code && <b className="ml-1 text-phosphor" title="true condition">●</b>}</span>
            <span className="h-2 rounded-full bg-raised"><motion.span className="block h-2 rounded-full" style={{ background: color(c.code) }} initial={{ width: 0 }} animate={{ width: `${Math.max(p * 100, p > 0 ? 1.5 : 0)}%` }} transition={{ duration: 0.6, ease: "easeOut" }} /></span>
            <span className="text-right tabular-nums text-ink">{(p * 100).toFixed(1)}%</span>
          </li>
        );
      })}
    </ul>
  );
}
