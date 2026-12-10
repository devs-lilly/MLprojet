import { useMemo } from "react";
import { useSweep } from "../lib/api";
import { MODEL_COLOR } from "../lib/classes";
import F1Chart from "../viz/F1Chart";
import { Skeleton } from "../components/Notice";
import { Figure } from "../components/ArticleLayout";

export default function ResultsEmbed() {
  const { data } = useSweep();
  const visible = useMemo(() => new Set(["RandomForest", "SelfTrain_RF", "LabelSpreading", "ClusterThenLabel"]), []);
  return (
    <Figure title="F1 against labeled recordings per class" caption="Dashed: Random Forest trained on labeled windows only. Solid: methods that also use the unlabeled windows. Mean of five random draws; bands are one standard deviation. Hover for values.">
      {data ? <F1Chart rows={data.rows} budgets={data.budgets} visible={visible} height={340} /> : <Skeleton h={340} />}
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-display text-sm text-dim">{[...visible].map((m) => <span key={m} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: MODEL_COLOR[m] }} />{m}</span>)}</div>
    </Figure>
  );
}
