import { useSearchParams } from "react-router-dom";
import { useMeta } from "../lib/api";
import { ApiNotice, Skeleton } from "../components/Notice";
import DevicePanel from "../live/DevicePanel";
import Simulator from "../live/Simulator";
import UploadPanel from "../live/UploadPanel";

const TABS = [
  { id: "sim", label: "Simulated sensors", hint: "A virtual motor you can break" },
  { id: "upload", label: "Upload a recording", hint: "CSV, Parquet, NumPy or raw float32" },
  { id: "device", label: "Connect a device", hint: "Stream from a board or script" },
] as const;

export default function Live() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("tab"))?.id ?? "sim";
  const meta = useMeta();
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 md:px-8">
      <h1 className="font-display text-4xl font-semibold tracking-tight md:text-5xl">Live monitor</h1>
      <p className="mt-3 max-w-2xl text-lg text-dim">Feed the models a signal that is not in the sample library: a simulated motor, your own recording, or a stream from a device. Each 0.2 s window is turned into features and classified, the way a monitoring system would.</p>

      <div role="tablist" aria-label="Input source" className="mt-8 flex gap-1 overflow-x-auto border-b border-line no-scrollbar">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} id={`tab-${t.id}`} aria-controls={`panel-${t.id}`} onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={`relative whitespace-nowrap px-4 py-2.5 text-left transition ${tab === t.id ? "text-phosphor" : "text-dim hover:text-ink"}`}>
            <span className="block font-medium">{t.label}</span>
            <span className="hidden text-xs text-faint sm:block">{t.hint}</span>
            {tab === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-phosphor" />}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="mt-6">
        {meta.isError ? <ApiNotice error={meta.error} /> : !meta.data ? <Skeleton h={420} /> : (
          tab === "sim" ? <Simulator meta={meta.data} /> : tab === "upload" ? <UploadPanel meta={meta.data} /> : <DevicePanel meta={meta.data} />
        )}
      </div>
    </div>
  );
}
