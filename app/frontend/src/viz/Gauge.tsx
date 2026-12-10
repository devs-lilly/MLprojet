import { motion } from "framer-motion";

/** 240-degree confidence dial. */
export default function Gauge({ value, color, label }: { value: number; color: string; label: string }) {
  const R = 46, C = 60, start = 150, sweep = 240;
  const pt = (deg: number) => [C + R * Math.cos((deg * Math.PI) / 180), C + R * Math.sin((deg * Math.PI) / 180)];
  const arc = (a0: number, a1: number) => { const [x0, y0] = pt(a0), [x1, y1] = pt(a1); return `M${x0} ${y0} A${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  return (
    <svg viewBox="0 0 120 110" className="w-28" role="img" aria-label={`${label}: ${(value * 100).toFixed(0)} percent confidence`}>
      <path d={arc(start, start + sweep)} fill="none" stroke="#16292B" strokeWidth="9" strokeLinecap="round" />
      <motion.path d={arc(start, start + sweep)} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" pathLength={1} strokeDasharray={1} style={{ filter: `drop-shadow(0 0 5px ${color})` }}
        initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 1 - Math.max(value, 0.01) }} transition={{ duration: 0.8, ease: "easeOut" }} />
      <text x="60" y="64" textAnchor="middle" fontSize="22" fontWeight="600" fill="#E4F0EC">{(value * 100).toFixed(0)}<tspan fontSize="11" fill="#8FA7A3">%</tspan></text>
      <text x="60" y="82" textAnchor="middle" fontSize="9" fill="#5B7573">confidence</text>
    </svg>
  );
}
