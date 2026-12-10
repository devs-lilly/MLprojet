"""Which features of this window deviate most from the training distribution."""
from __future__ import annotations

import numpy as np

from app.backend.services import features as feat


def top_deviations(scaled: np.ndarray, raw: dict[str, float], k: int = 8) -> list[dict]:
    names = feat.feature_names()
    z = scaled[0]
    order = np.argsort(-np.abs(z))[:k]
    return [{"feature": names[i], "value": float(raw[names[i]]), "z": round(float(z[i]), 2)} for i in order]
