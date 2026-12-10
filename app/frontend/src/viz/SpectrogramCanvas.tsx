import { useEffect, useRef } from "react";
import type { Spectrogram } from "../lib/api";
import { useSize } from "../lib/hooks";

/** dark glass -> teal -> phosphor -> amber -> white */
const STOPS: [number, [number, number, number]][] = [[0, [7, 16, 18]], [0.35, [18, 80, 86]], [0.65, [107, 240, 168]], [0.88, [255, 181, 71]], [1, [255, 255, 255]]];
function ramp(t: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1], [t1, c1] = STOPS[i], k = (t - t0) / (t1 - t0);
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

export default function SpectrogramCanvas({ data, height = 320 }: { data: Spectrogram; height?: number }) {
  const [wrap, { w }] = useSize<HTMLDivElement>();
  const ref = useRef<HTMLCanvasElement>(null);
  const padL = 52, padB = 30, padT = 8, padR = 12;
  useEffect(() => {
    const cv = ref.current; if (!cv || w < 10) return;
    const off = document.createElement("canvas"); off.width = data.cols; off.height = data.rows;
    const octx = off.getContext("2d")!, img = octx.createImageData(data.cols, data.rows);
    data.data.forEach((v, i) => { const [r, g, b] = ramp(v / 255); img.data.set([r, g, b, 255], i * 4); });
    octx.putImageData(img, 0, 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = height * dpr;
    const ctx = cv.getContext("2d")!; ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, padL, padT, w - padL - padR, height - padT - padB);
    ctx.fillStyle = "#5B7573"; ctx.font = "11px 'Bricolage Grotesque Variable', sans-serif";
    ctx.textAlign = "right";
    for (let k = 0; k <= 5; k++) { const f = (data.fmax * k) / 5, y = height - padB - ((height - padT - padB) * k) / 5; ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, padL - 6, y + 4); }
    ctx.textAlign = "center";
    for (let k = 0; k <= 5; k++) { const t = (data.duration_s * 1000 * k) / 5; ctx.fillText(`${t.toFixed(0)} ms`, padL + ((w - padL - padR) * k) / 5, height - 10); }
  }, [data, w, height]);
  return (
    <div ref={wrap} style={{ height }}>
      <canvas ref={ref} style={{ width: "100%", height }} role="img" aria-label={`Spectrogram of ${data.channel}, frequency up to ${data.fmax} hertz over ${(data.duration_s * 1000).toFixed(0)} milliseconds`} />
    </div>
  );
}
