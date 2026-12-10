"""Lazy, cached access to exported models and the sample library."""
from __future__ import annotations

import json
from functools import lru_cache

import joblib
import numpy as np

from app.backend import settings


class ArtifactsMissing(RuntimeError):
    pass


def valid_pair(method: str, budget: str) -> bool:
    if method not in settings.MODELS or budget not in settings.BUDGETS:
        return False
    return not (budget == "all" and settings.MODELS[method]["family"] == "semi")


@lru_cache(maxsize=24)
def get_model(method: str, budget: str):
    path = settings.MODELS_DIR / f"{method}__{budget}.joblib"
    if not path.exists():
        raise ArtifactsMissing(f"model file missing: {path.name} (run export_artifacts.py)")
    return joblib.load(path)


@lru_cache(maxsize=1)
def classes() -> list[str]:
    return list(joblib.load(settings.SPLITS / "label_encoder.joblib").classes_)


@lru_cache(maxsize=1)
def samples() -> tuple[list[dict], np.ndarray]:
    meta_p, npz_p = settings.ARTIFACTS / "samples.json", settings.ARTIFACTS / "samples.npz"
    if not (meta_p.exists() and npz_p.exists()):
        raise ArtifactsMissing("samples missing (run build_samples.py)")
    return json.loads(meta_p.read_text()), np.load(npz_p)["signals"]


def get_sample(sample_id: str) -> tuple[dict, np.ndarray] | None:
    meta, sig = samples()
    for i, m in enumerate(meta):
        if m["id"] == sample_id:
            return m, sig[i]
    return None
