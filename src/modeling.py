"""Supervised baseline estimators and train/evaluate helper — classical sklearn only."""
from __future__ import annotations

import time
from typing import Callable, Dict

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from . import config


def make_model_zoo() -> Dict[str, Callable[[], object]]:
    """Return `name -> factory()` for the three base learners used throughout the project.

    They serve both as supervised baselines (trained on labeled windows only) and as the
    underlying classifiers wrapped by self-training.
    """
    rs = config.RANDOM_STATE
    return {
        "LogReg": lambda: LogisticRegression(max_iter=2000, random_state=rs),
        "RandomForest": lambda: RandomForestClassifier(n_estimators=200, n_jobs=-1, random_state=rs),
        "HistGB": lambda: HistGradientBoostingClassifier(random_state=rs),
    }


def train_eval(model, X_train, y_train, X_test, y_test, metrics_fn) -> tuple[object, dict]:
    """Fit, predict, and compute metrics. Returns (fitted_model, metrics_dict)."""
    t0 = time.time()
    model.fit(X_train, y_train)
    train_time = time.time() - t0

    y_pred = model.predict(X_test)
    y_proba = _predict_proba(model, X_test)

    m = metrics_fn(y_test, y_pred, y_proba)
    m["train_time_s"] = round(train_time, 4)
    return model, m


def _predict_proba(model, X) -> np.ndarray | None:
    """Return class probabilities, or None if the model cannot provide them."""
    if hasattr(model, "predict_proba"):
        try:
            return model.predict_proba(X)
        except Exception:
            return None
    return None
