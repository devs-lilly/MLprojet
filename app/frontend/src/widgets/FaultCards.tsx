import { useConfusion } from "../lib/api";
import { color } from "../lib/classes";
import { Figure } from "../components/ArticleLayout";

const FAULTS: { code: string; name: string; text: string }[] = [
  { code: "H_H", name: "Healthy", text: "The reference: the motor running as built. Every other condition is judged against it." },
  { code: "B_R", name: "Broken rotor bar", text: "A bar in the rotor cage is cracked or open, so current distribution in the rotor becomes uneven." },
  { code: "F_B", name: "Faulty bearing", text: "A worn or damaged bearing that supports the shaft, which tends to add impacts and extra vibration." },
  { code: "K_A", name: "Keyway misalignment", text: "The key that couples the shaft to what it drives sits out of line, disturbing how torque is transmitted." },
  { code: "R_M", name: "Rotor mass unbalance", text: "Mass is distributed unevenly on the rotor, so the shaft is pulled off-center once per turn." },
  { code: "R_U", name: "Rotor unbalance", text: "A second rotor-unbalance condition. The dataset lists it separately; how it was produced differs from the one above in ways we did not verify." },
  { code: "S_W", name: "Shaft wobble", text: "The shaft does not spin on a true axis, so it wobbles as it turns." },
  { code: "V_U", name: "Voltage unbalance", text: "The three supply phases carry unequal voltage, an electrical fault rather than a mechanical one." },
];

export default function FaultCards() {
  const { data } = useConfusion("RandomForest", "all");
  return (
    <Figure title="The eight conditions" caption="Descriptions are general engineering definitions, written to orient you. The bar shows how often the full-label Random Forest recognizes each condition on the held-out recordings.">
      <ul className="grid gap-3 sm:grid-cols-2">
        {FAULTS.map((f) => {
          const i = data?.classes.findIndex((c) => c.code === f.code) ?? -1;
          const r = i >= 0 ? data!.recall[i] : null;
          return (
            <li key={f.code} className="rounded-md border border-line p-3.5" style={{ borderLeft: `3px solid ${color(f.code)}` }}>
              <p className="flex items-baseline justify-between"><b className="text-[15px] text-ink">{f.name}</b><span className="text-xs text-faint">{f.code}</span></p>
              <p className="mt-1 text-sm leading-relaxed text-dim">{f.text}</p>
              <div className="mt-3 flex items-center gap-2 text-xs text-dim">
                <span className="h-1.5 flex-1 rounded-full bg-raised"><span className="block h-1.5 rounded-full transition-[width] duration-700" style={{ width: `${(r ?? 0) * 100}%`, background: color(f.code) }} /></span>
                <span className="w-24 text-right tabular-nums">{r === null ? "…" : `${(r * 100).toFixed(0)}% recognized`}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Figure>
  );
}
