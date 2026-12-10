"""Train and persist the demo models (seed 0) and precompute confusion matrices.

Run from the repo root:  python app/backend/scripts/export_artifacts.py
Uses the splits written by notebook 06. Writes
  app/backend/artifacts/models/<method>__<budget>.joblib   (38 models)
  app/backend/artifacts/confusions.json
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

import joblib
import numpy as np
from sklearn.metrics import f1_score, recall_score

from app.backend import settings
from src import config, preprocessing, semi_supervised
from src.evaluation import confusion
from src.modeling import make_model_zoo

SEED = 0


def main() -> None:
    settings.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    sp = settings.SPLITS
    X_train, X_test = np.load(sp / "X_train.npy"), np.load(sp / "X_test.npy")
    y_train, y_test = np.load(sp / "y_train.npy"), np.load(sp / "y_test.npy")
    groups = np.load(sp / "groups_train.npy", allow_pickle=True)
    classes = list(joblib.load(sp / "label_encoder.joblib").classes_)

    sup, semi = make_model_zoo(), semi_supervised.make_semi_zoo()
    out: dict = {"classes": classes, "seed": SEED, "results": {}}

    for budget in settings.BUDGETS:
        gpc = None if budget == "all" else int(budget)
        y_semi = preprocessing.mask_labels(y_train, groups, gpc, random_state=SEED)
        lab = y_semi != -1
        jobs = [(n, f, True) for n, f in sup.items()]
        if budget != "all":
            jobs += [(n, f, False) for n, f in semi.items()]
        for name, factory, supervised in jobs:
            t0 = time.time()
            model = factory().fit(X_train[lab], y_semi[lab]) if supervised else factory().fit(X_train, y_semi)
            pred = model.predict(X_test)
            joblib.dump(model, settings.MODELS_DIR / f"{name}__{budget}.joblib", compress=3)
            out["results"].setdefault(name, {})[budget] = {
                "f1_macro": float(f1_score(y_test, pred, average="macro")),
                "labeled_frac": float(lab.mean()),
                "confusion": confusion(y_test, pred, len(classes)).tolist(),
                "recall": recall_score(y_test, pred, average=None, zero_division=0).round(4).tolist(),
            }
            print(f"{name:>17s} budget={budget:>3s} f1={out['results'][name][budget]['f1_macro']:.4f} ({time.time() - t0:.0f}s)", flush=True)

    (settings.ARTIFACTS / "confusions.json").write_text(json.dumps(out))
    print("done")


if __name__ == "__main__":
    main()
