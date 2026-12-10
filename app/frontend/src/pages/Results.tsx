import { useMemo, useState } from "react";
import { useConfusion, useGain, useMeta, useSummary, useSweep } from "../lib/api";
import { budgetLabel, color, MODEL_COLOR } from "../lib/classes";
import F1Chart from "../viz/F1Chart";
import GainBars from "../viz/GainBars";
import ConfusionMatrix from "../viz/ConfusionMatrix";
import { ApiNotice, Skeleton } from "../components/Notice";

const ALL = ["LogReg", "RandomForest", "HistGB", "SelfTrain_RF", "SelfTrain_HistGB", "LabelSpreading", "ClusterThenLabel"];

function Section({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className="mt-20">
      <h2 className="font-display text-2xl font-semibold md:text-3xl">{title}</h2>
      <p className="mt-2 max-w-3xl text-dim">{lead}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function Results() {
  const meta = useMeta(), sweep = useSweep(), gain = useGain(), summary = useSummary();
  const [visible, setVisible] = useState<Set<string>>(new Set(["RandomForest", "HistGB", "SelfTrain_RF", "SelfTrain_HistGB", "LabelSpreading", "ClusterThenLabel"]));
  const [cm, setCm] = useState("RandomForest");
  const [cb, setCb] = useState("3");
  const conf = useConfusion(cm, cb);
  const toggle = (m: string) => setVisible((s) => { const n = new Set(s); n.has(m) ? n.delete(m) : n.add(m); return n; });
  const modelInfo = (id: string) => meta.data?.models.find((m) => m.id === id);
  const semi = (id: string) => modelInfo(id)?.family === "semi";
  const budgets = sweep.data?.budgets ?? ["1", "2", "3", "5", "8", "all"];
  const cmBudgets = semi(cm) ? budgets.filter((b) => b !== "all") : budgets;
  const gainRows = useMemo(() => gain.data?.rows ?? [], [gain.data]);
  const gainBudgets = ["1", "2", "3", "5", "8"];

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-10 md:px-8">
      <h1 className="font-display text-4xl font-semibold md:text-5xl">Results</h1>
      <p className="mt-3 max-w-3xl text-lg text-dim">{summary.data ? <>With every label, the best model (<b className="text-ink">{summary.data.full_label_best.method}</b>) reaches an F1 of <b className="text-ink">{summary.data.full_label_best.f1.toFixed(2)}</b>. The question here was how much of that survives when most labels are hidden, and whether unlabeled windows help.</> : "Loading…"}</p>
      {summary.error && <div className="mt-6"><ApiNotice error={summary.error} /></div>}

      <Section title="Accuracy against label budget" lead="Each point is the mean over five random choices of which recordings stay labeled. Dashed lines are supervised models; solid lines also use the unlabeled windows. Shaded bands show one standard deviation.">
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Methods shown">
          {ALL.map((m) => (
            <button key={m} onClick={() => toggle(m)} aria-pressed={visible.has(m)} className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition"
              style={{ borderColor: visible.has(m) ? MODEL_COLOR[m] : "#21393B", color: visible.has(m) ? "#E4F0EC" : "#5B7573" }}>
              <i className="h-2.5 w-2.5 rounded-full" style={{ background: visible.has(m) ? MODEL_COLOR[m] : "#21393B" }} />{modelInfo(m)?.label ?? m}
              <span className="text-xs text-faint">{semi(m) ? "semi" : "sup"}</span>
            </button>
          ))}
        </div>
        <div className="reticle p-4">{sweep.data ? <F1Chart rows={sweep.data.rows} budgets={sweep.data.budgets} visible={visible} height={430} /> : sweep.error ? <ApiNotice error={sweep.error} /> : <Skeleton h={430} />}</div>
        {summary.data && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <caption className="pb-2 text-left text-dim">Best supervised vs best semi-supervised F1 at each label budget. Gaps under about 0.03 are within the spread between random draws, so they are not wins.</caption>
              <thead className="text-dim"><tr><th className="py-1.5 font-medium">Labeled per class</th><th className="font-medium">Best supervised</th><th className="font-medium">Best semi-supervised</th></tr></thead>
              <tbody>
                {summary.data.best_by_budget.map((r) => (
                  <tr key={r.budget} className="border-t border-line/60"><td className="py-2">{r.budget}</td>
                    <td>{r.best_supervised} <b className="ml-1 tabular-nums">{r.supervised_f1.toFixed(3)}</b></td>
                    <td>{r.best_semi} <b className="ml-1 tabular-nums">{r.semi_f1.toFixed(3)}</b></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Did the unlabeled windows help?" lead="Each bar compares a semi-supervised method with its supervised counterpart trained on the same labeled recordings: self-training against the model it wraps, and the other two against the best supervised model at that budget. Above zero would mean the unlabeled data paid off.">
        <div className="reticle p-4">{gain.data ? <GainBars rows={gainRows} budgets={gainBudgets} /> : gain.error ? <ApiNotice error={gain.error} /> : <Skeleton h={340} />}</div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-dim">{["SelfTrain_RF", "SelfTrain_HistGB", "LabelSpreading", "ClusterThenLabel"].map((m) => <span key={m} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: MODEL_COLOR[m] }} />{modelInfo(m)?.label ?? m}</span>)}</div>
        <p className="mt-5 max-w-3xl text-dim"><b className="text-ink">Short answer: no.</b> Self-training moves F1 by less than its own run-to-run spread, sometimes up and sometimes down. Label Spreading and cluster-then-label do clearly worse, and the gap widens as labels increase. In this dataset, one more labeled recording per class is worth far more than all the unlabeled windows.</p>
      </Section>

      <Section title="Where the models get confused" lead="Pick a model and a label budget. Counts are held-out windows from the demo models (one random draw of labeled recordings), so small budgets look noisier than the averages above.">
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm text-dim">Model<br /><select value={cm} onChange={(e) => { setCm(e.target.value); if (semi(e.target.value) && cb === "all") setCb("3"); }} className="mt-1 rounded-md border border-line bg-panel px-3 py-2 text-ink">{ALL.map((m) => <option key={m} value={m}>{modelInfo(m)?.label ?? m}</option>)}</select></label>
          <label className="text-sm text-dim">Labeled per class<br /><select value={cb} onChange={(e) => setCb(e.target.value)} className="mt-1 rounded-md border border-line bg-panel px-3 py-2 text-ink">{cmBudgets.map((b) => <option key={b} value={b}>{budgetLabel(b)}</option>)}</select></label>
          {conf.data && <p className="pb-2 text-sm text-dim">F1-macro on this draw: <b className="text-ink">{conf.data.f1_macro.toFixed(3)}</b></p>}
        </div>
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="reticle p-4">{conf.data ? <ConfusionMatrix data={conf.data} /> : conf.error ? <ApiNotice error={conf.error} /> : <Skeleton h={420} />}</div>
          <div>
            <h3 className="font-display text-lg font-semibold">Recall per condition</h3>
            <p className="text-sm text-faint">The share of each condition's windows that were identified correctly.</p>
            <ul className="mt-3 space-y-2">
              {conf.data?.classes.map((c, i) => (
                <li key={c.code} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="truncate text-dim">{c.name.replace(/_/g, " ")}</span>
                  <span className="h-2.5 rounded-full bg-raised"><span className="block h-2.5 rounded-full transition-[width] duration-500" style={{ width: `${conf.data!.recall[i] * 100}%`, background: color(c.code) }} /></span>
                  <span className="text-right tabular-nums">{(conf.data!.recall[i] * 100).toFixed(0)}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section title="What these results don't tell you" lead="Read the numbers with these limits in mind.">
        <ul className="max-w-3xl list-disc space-y-2 pl-5 text-dim">
          <li>The low-label setting is simulated: every recording has a label, and we hide most of them.</li>
          <li>A label budget counts recordings, not windows. Each recording yields 99 overlapping windows, so one recording per class is still hundreds of labeled windows.</li>
          <li>The semi-supervised methods use fixed settings. A different confidence threshold or graph size might change the picture, but tuning on a handful of labeled recordings is unreliable, and tuning on the test recordings would be cheating.</li>
          <li>The test set is 26 recordings. With only two to five recordings per condition, a single recording can swing a condition's recall.</li>
        </ul>
      </Section>
    </div>
  );
}
