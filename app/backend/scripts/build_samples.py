"""Extract held-out sample windows + class spectra from the cleaned recordings.

Run from the repo root:  python app/backend/scripts/build_samples.py
Needs data/interim/motor_clean.parquet (sensor columns only are read, ~1 GB RAM).
Writes app/backend/artifacts/{samples.npz, samples.json, class_spectra.json}.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import numpy as np
import pandas as pd
from scipy.signal import welch

from app.backend import settings
from src import config

PER_CLASS = 4
SPECTRA_WINDOWS_PER_CLASS = 24


def pick_windows(group: pd.DataFrame, n: int) -> list[int]:
    """Pick n windows spread across the class's held-out recordings and across each recording."""
    recs = [g.sort_values("start_idx") for _, g in group.groupby(["source_file", "experiment"], observed=True)]
    rng = np.random.default_rng(config.RANDOM_STATE)
    order = rng.permutation(len(recs))
    picks, rounds = [], 0
    while len(picks) < n:
        for i in order:
            rec = recs[i]
            # evenly spaced position inside the recording, shifted each round
            pos = int((rounds + 0.5) * len(rec) / max(1, -(-n // len(recs))))
            pos = min(pos % len(rec), len(rec) - 1)
            idx = int(rec.iloc[pos]["window_id"])
            if idx not in picks:
                picks.append(idx)
            if len(picks) == n:
                break
        rounds += 1
    return picks


def main() -> None:
    settings.ARTIFACTS.mkdir(parents=True, exist_ok=True)
    wins = pd.read_parquet(config.DATA_PROCESSED).set_index("window_id")
    meta = pd.read_parquet(settings.SPLITS / "test_meta.parquet")
    test = meta.join(wins[["start_idx", "end_idx", "start_time_s"]], on="window_id")

    chosen = []
    for code in config.FAULT_CODES:
        g = test[test["fault_code"].astype(str) == code]
        chosen += [(code, wid) for wid in pick_windows(g, PER_CLASS)]

    print("reading sensor columns ...")
    sig = pd.read_parquet(config.DATA_INTERIM, columns=config.SENSOR_COLS)
    arrays = {c: sig[c].to_numpy(dtype=np.float32) for c in config.SENSOR_COLS}
    del sig

    def window(wid: int) -> np.ndarray:
        r = wins.loc[wid]
        s, e = int(r["start_idx"]), int(r["end_idx"])
        return np.stack([arrays[c][s:e] for c in config.SENSOR_COLS])

    signals, cards = [], []
    for i, (code, wid) in enumerate(chosen):
        r = wins.loc[wid]
        signals.append(window(wid))
        cards.append({
            "id": f"s{i:02d}",
            "window_id": int(wid),
            "fault_code": code,
            "label": settings.CLASS_NAMES[code],
            "load": str(r["load"]),
            "recording": f"{test.set_index('window_id').loc[wid, 'source_file']}#{int(test.set_index('window_id').loc[wid, 'experiment'])}",
            "start_time_s": round(float(r["start_time_s"]), 3),
        })
    np.savez_compressed(settings.ARTIFACTS / "samples.npz", signals=np.stack(signals).astype(np.float32))
    (settings.ARTIFACTS / "samples.json").write_text(json.dumps(cards, indent=1))
    print(f"saved {len(cards)} sample windows")

    # ---- mean Welch spectra per class (any recording; descriptive, for the domain article) ----
    rng = np.random.default_rng(config.RANDOM_STATE)
    spectra = {}
    chans = config.ACCEL_COLS + [config.MIC_COL]
    grid = np.linspace(20, 10_000, 240)
    for code in config.FAULT_CODES:
        ids = wins.index[wins["fault_code"].astype(str) == code].to_numpy()
        ids = rng.choice(ids, size=min(SPECTRA_WINDOWS_PER_CLASS, len(ids)), replace=False)
        per = {c: [] for c in chans}
        for wid in ids:
            w = window(int(wid))
            for k, c in enumerate(config.SENSOR_COLS[:4]):
                f, p = welch(w[k] - w[k].mean(), fs=config.SAMPLING_RATE_HZ, nperseg=2048)
                per[c].append(np.interp(grid, f, p))
        spectra[code] = {
            "label": settings.CLASS_NAMES[code],
            "psd_db": {c.split(" (")[0]: np.round(10 * np.log10(np.mean(per[c], axis=0) + 1e-18), 2).tolist() for c in chans},
        }
    (settings.ARTIFACTS / "class_spectra.json").write_text(json.dumps({"freq_hz": np.round(grid, 1).tolist(), "classes": spectra}))
    print("saved class spectra")


if __name__ == "__main__":
    main()
