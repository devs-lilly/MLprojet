"""Paths and constants for the API. The repo root is put on sys.path so `src` is importable."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src import config  # noqa: E402

ARTIFACTS = ROOT / "app" / "backend" / "artifacts"
MODELS_DIR = ARTIFACTS / "models"
SPLITS = config.SPLITS_DIR
METRICS = config.METRICS_DIR
TABLES = config.TABLES_DIR
FRONTEND_DIST = ROOT / "app" / "frontend" / "dist"

BUDGETS = ["1", "2", "3", "5", "8", "all"]
SEMI_BUDGETS = ["1", "2", "3", "5", "8"]

# Display names, aligned with src.config.FAULT_CODES / FAULT_LABELS
CLASS_NAMES = dict(zip(config.FAULT_CODES, config.FAULT_LABELS))

MODELS = {
    "LogReg": {"family": "supervised", "label": "Logistic Regression",
               "blurb": "Linear baseline trained on labeled windows only."},
    "RandomForest": {"family": "supervised", "label": "Random Forest",
                     "blurb": "200 trees on labeled windows only. The strongest baseline."},
    "HistGB": {"family": "supervised", "label": "Gradient Boosting",
               "blurb": "Histogram gradient-boosted trees on labeled windows only."},
    "SelfTrain_RF": {"family": "semi", "label": "Self-training (RF)",
                     "blurb": "Random Forest that pseudo-labels confident unlabeled windows (>= 0.9), 5 rounds."},
    "SelfTrain_HistGB": {"family": "semi", "label": "Self-training (GB)",
                         "blurb": "Gradient boosting with the same pseudo-labeling loop."},
    "LabelSpreading": {"family": "semi", "label": "Label Spreading",
                       "blurb": "Labels diffuse over a 15-nearest-neighbour graph of PCA-20 features."},
    "ClusterThenLabel": {"family": "semi", "label": "Cluster-then-Label",
                         "blurb": "k-means (40 clusters) on all windows; each cluster takes its labeled majority. Hard labels only."},
}
