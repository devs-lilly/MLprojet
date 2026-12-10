"""Raw window -> scaled model input. Mirrors notebook 06 exactly."""
from __future__ import annotations

import json
from functools import lru_cache

import joblib
import numpy as np

from app.backend import settings
from src import config, features


@lru_cache(maxsize=1)
def _state():
    names = json.loads((settings.SPLITS / "feature_names.json").read_text())   # the 117 kept columns, in order
    scaler = joblib.load(settings.SPLITS / "scaler.joblib")
    return names, scaler


def feature_names() -> list[str]:
    return list(_state()[0])


def window_features(signals: np.ndarray) -> dict[str, float]:
    """signals: (5, 8400) in config.SENSOR_COLS order -> flat dict of 119 raw features."""
    sigs = {c: signals[i].astype(np.float32) for i, c in enumerate(config.SENSOR_COLS)}
    return features.compute_features_for_window(
        sigs, fs=config.SAMPLING_RATE_HZ, accel_cols=config.ACCEL_COLS,
        mic_col=config.MIC_COL, temp_col=config.TEMP_COL,
    )


def scaled_vector(signals: np.ndarray) -> tuple[np.ndarray, dict[str, float]]:
    """Return ((1, 117) standardized vector, raw feature dict)."""
    names, scaler = _state()
    raw = window_features(signals)
    x = np.array([[raw[n] for n in names]], dtype=np.float64)
    return scaler.transform(x).astype(np.float32), raw
