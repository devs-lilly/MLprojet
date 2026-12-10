"""Model calls and input-reliability checks shared by /predict, /live/upload and the live sockets."""
from __future__ import annotations

import time

import numpy as np

from app.backend import settings
from app.backend.services import features, registry
from src import config

SENSORS = [c.split(" (")[0] for c in config.SENSOR_COLS]
# Held-out test windows peak at max|z| ~ 10 (z-score of the 117 scaled features); noisy or rescaled input
# lands at 100+. Anything above this is far outside what the models were trained on.
OOD_Z = 20.0
FLAT_REL = 1e-6   # a channel whose peak-to-peak range is below this (relative) is a flat line


def probabilities(model, scaled: np.ndarray) -> tuple[np.ndarray, bool]:
    """(n, n_classes) class probabilities in `registry.classes()` order, and whether they are real probabilities.

    Cluster-then-Label has no predict_proba; it is returned one-hot.
    """
    n_cls = len(registry.classes())
    out = np.zeros((len(scaled), n_cls))
    if hasattr(model, "predict_proba"):
        p = np.asarray(model.predict_proba(scaled))
        cls = list(getattr(model, "classes_", range(p.shape[1])))
        for j, c in enumerate(cls):
            out[:, int(c)] = p[:, j]
        return out, True
    pred = np.asarray(model.predict(scaled)).astype(int)
    out[np.arange(len(scaled)), pred] = 1.0
    return out, False


def analyze_windows(windows: np.ndarray, method: str, budget: str) -> list[dict]:
    """windows: (n, 5, 8400) in config.SENSOR_COLS order -> one result dict per window.

    status: "ok" | "unreliable" (far outside the training data) | "sensor_fault" (a vibration/sound
    channel is flat, e.g. unplugged) | "invalid" (non-finite values). Only "ok" results are trustworthy.
    """
    classes = registry.classes()
    model = registry.get_model(method, budget)
    t0 = time.perf_counter()
    out: list[dict | None] = [None] * len(windows)
    vecs, idx = [], []
    for i, w in enumerate(windows):
        if not np.isfinite(w).all():
            out[i] = {"status": "invalid", "detail": "the window contains NaN or infinite samples"}
            continue
        flat = [SENSORS[c] for c in range(4) if float(np.ptp(w[c])) <= FLAT_REL * (abs(float(w[c].mean())) + 1.0)]
        if flat:
            out[i] = {"status": "sensor_fault", "flat_channels": flat}
            continue
        with np.errstate(all="ignore"):
            scaled, _ = features.scaled_vector(w)
        if not np.isfinite(scaled).all():
            out[i] = {"status": "invalid", "detail": "features could not be computed for this window"}
            continue
        vecs.append(scaled[0])
        idx.append(i)
    if vecs:
        x = np.stack(vecs)
        p, has_proba = probabilities(model, x)
        for k, i in enumerate(idx):
            top = int(p[k].argmax())
            z = float(np.abs(x[k]).max())
            out[i] = {
                "status": "unreliable" if z > OOD_Z else "ok",
                "prediction": classes[top], "prediction_name": settings.CLASS_NAMES[classes[top]],
                "confidence": round(float(p[k, top]), 4), "has_probabilities": has_proba,
                "probabilities": {c: round(float(p[k, j]), 4) for j, c in enumerate(classes)},
                "max_abs_z": round(z, 1),
            }
    ms = (time.perf_counter() - t0) * 1000 / max(1, len(windows))
    for r in out:
        r["latency_ms"] = round(ms, 1)
    return out  # type: ignore[return-value]


def summarize(results: list[dict]) -> dict:
    """Combine per-window results into one verdict (mean probability over the trustworthy windows)."""
    classes = registry.classes()
    ok = [r for r in results if r["status"] == "ok"]
    counts = {s: sum(r["status"] == s for r in results) for s in ("ok", "unreliable", "sensor_fault", "invalid")}
    base = {"window_counts": counts, "verdict": None, "verdict_name": None, "confidence": None,
            "agreement": None, "share": {}, "mean_probabilities": {}}
    if not ok:
        return base
    mean = np.mean([[r["probabilities"][c] for c in classes] for r in ok], axis=0)
    top = int(mean.argmax())
    share = {c: round(sum(r["prediction"] == c for r in ok) / len(ok), 4) for c in classes}
    return {**base, "verdict": classes[top], "verdict_name": settings.CLASS_NAMES[classes[top]],
            "confidence": round(float(mean[top]), 4), "agreement": share[classes[top]], "share": share,
            "mean_probabilities": {c: round(float(mean[j]), 4) for j, c in enumerate(classes)}}


def episodes(windows: list[dict], healthy: str = config.HEALTHY_CODE, min_run: int = 2) -> list[dict]:
    """Runs of >= `min_run` consecutive trusted windows predicting the same non-healthy condition.

    The overall verdict averages the whole recording, so a short fault inside a mostly healthy
    recording would be hidden; episodes keep it visible.
    """
    out, run = [], []

    def close():
        if len(run) >= min_run:
            out.append({"code": run[0]["prediction"], "name": run[0]["prediction_name"], "windows": len(run),
                        "t_start_s": run[0]["t_start_s"], "t_end_s": run[-1]["t_end_s"]})

    for w in windows:
        if w["status"] == "ok" and w["prediction"] != healthy and run and run[-1]["prediction"] == w["prediction"]:
            run.append(w)
        else:
            close()
            run = [w] if (w["status"] == "ok" and w["prediction"] != healthy) else []
    close()
    return out
