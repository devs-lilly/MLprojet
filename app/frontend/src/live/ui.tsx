import { useState, type ReactNode } from "react";
import type { Meta } from "../lib/api";
import { budgetLabel } from "../lib/classes";

export function ModelPicker({ meta, model, budget, setModel, setBudget }: { meta: Meta; model: string; budget: string; setModel: (m: string) => void; setBudget: (b: string) => void }) {
  const semi = meta.models.find((m) => m.id === model)?.family === "semi";
  const onModel = (id: string) => {
    setModel(id);
    if (meta.models.find((m) => m.id === id)?.family === "semi" && budget === "all") setBudget("3");
  };
  const sel = "mt-1 w-full rounded-md border border-line bg-glass px-2.5 py-1.5 text-sm text-ink";
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      <label className="text-sm"><span className="font-medium">Model</span>
        <select value={model} onChange={(e) => onModel(e.target.value)} className={sel}>
          <optgroup label="Supervised">{meta.models.filter((m) => m.family === "supervised").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>
          <optgroup label="Semi-supervised">{meta.models.filter((m) => m.family === "semi").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>
        </select>
      </label>
      <label className="text-sm"><span className="font-medium">Labels it was trained with</span>
        <select value={budget} onChange={(e) => setBudget(e.target.value)} className={sel}>
          {meta.budgets.map((b) => <option key={b} value={b} disabled={b === "all" && semi}>{budgetLabel(b)}</option>)}
        </select>
      </label>
    </div>
  );
}

export function CodeBlock({ children, label }: { children: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative">
      {label && <p className="mb-1 text-xs text-faint">{label}</p>}
      <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-md border border-line bg-glass p-3 pr-16 text-[13px] leading-relaxed text-ink"><code>{children}</code></pre>
      <button onClick={() => { navigator.clipboard?.writeText(children); setDone(true); setTimeout(() => setDone(false), 1400); }}
        className={`absolute right-2 ${label ? "top-8" : "top-2"} rounded border border-line px-2 py-0.5 text-xs text-dim transition hover:border-phosphor hover:text-phosphor`}>{done ? "Copied" : "Copy"}</button>
    </div>
  );
}

export function HowTo({ title = "How to use this", steps, children }: { title?: string; steps: ReactNode[]; children?: ReactNode }) {
  return (
    <details open className="reticle group p-4 text-sm">
      <summary className="cursor-pointer list-none font-display text-base font-semibold marker:hidden">{title}<span className="ml-2 text-xs font-normal text-faint group-open:hidden">show</span></summary>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-dim marker:text-phosphor">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      {children}
    </details>
  );
}
