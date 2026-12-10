"""Semi-supervised learners and the label-budget sweep.

Convention: unlabeled windows carry label -1 (sklearn). All methods are trained on the full
training matrix (labeled + unlabeled) and evaluated on the fully labeled, untouched test fold.
"""
from __future__ import annotations

from typing import Callable, Dict

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.pipeline import make_pipeline
from sklearn.semi_supervised import LabelSpreading, SelfTrainingClassifier

from . import config, evaluation, modeling, preprocessing


class ClusterThenLabel(ClassifierMixin, BaseEstimator):
    """k-means on all windows; each cluster takes the majority label of its labeled members.

    Clusters with no labeled member fall back to the label of the nearest labeled cluster.
    """

    def __init__(self, n_clusters: int = 40, random_state: int = config.RANDOM_STATE):
        self.n_clusters = n_clusters
        self.random_state = random_state

    def fit(self, X, y):
        y = np.asarray(y)
        self.classes_ = np.unique(y[y != -1])
        km = KMeans(n_clusters=self.n_clusters, n_init=3, random_state=self.random_state).fit(X)
        votes = np.zeros((self.n_clusters, len(self.classes_)))
        lab = y != -1
        idx = np.searchsorted(self.classes_, y[lab])
        np.add.at(votes, (km.labels_[lab], idx), 1)
        has_vote = votes.sum(1) > 0
        cluster_class = votes.argmax(1)
        if not has_vote.all():
            d = np.linalg.norm(
                km.cluster_centers_[~has_vote, None] - km.cluster_centers_[None, has_vote], axis=2
            )
            cluster_class[~has_vote] = cluster_class[has_vote][d.argmin(1)]
        self.km_, self.cluster_class_ = km, cluster_class
        return self

    def predict(self, X):
        return self.classes_[self.cluster_class_[self.km_.predict(X)]]


def make_semi_zoo(n_pca: int = 20) -> Dict[str, Callable[[], object]]:
    """Return `name -> factory()` for the semi-supervised methods."""
    rs = config.RANDOM_STATE
    base = modeling.make_model_zoo()
    return {
        "SelfTrain_RF": lambda: SelfTrainingClassifier(base["RandomForest"](), threshold=0.9, max_iter=5),
        "SelfTrain_HistGB": lambda: SelfTrainingClassifier(base["HistGB"](), threshold=0.9, max_iter=5),
        "LabelSpreading": lambda: make_pipeline(
            PCA(n_components=n_pca, random_state=rs),
            LabelSpreading(kernel="knn", n_neighbors=15, alpha=0.2, max_iter=50, n_jobs=-1),
        ),
        "ClusterThenLabel": lambda: ClusterThenLabel(random_state=rs),
    }


def _score(model, X_test, y_test) -> dict:
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test) if hasattr(model, "predict_proba") else None
    try:
        return evaluation.compute_metrics(y_test, y_pred, y_proba)
    except Exception:
        return evaluation.compute_metrics(y_test, y_pred, None)


def run_sweep(
    X_train, y_train, groups_train, X_test, y_test,
    budgets, seeds, methods: Dict[str, Callable[[], object]], supervised: bool,
    verbose: bool = True,
) -> pd.DataFrame:
    """Evaluate `methods` over labeled-groups-per-class `budgets` and `seeds`.

    supervised=True  -> each method is fit on the labeled windows only.
    supervised=False -> each method is fit on all windows with -1 for hidden labels.
    A budget of None means "all labels" (a single run; the seed does not matter).
    """
    rows = []
    for budget in budgets:
        for seed in ([seeds[0]] if budget is None else seeds):
            y_semi = preprocessing.mask_labels(y_train, groups_train, budget, random_state=seed)
            lab = y_semi != -1
            frac = float(lab.mean())
            for name, factory in methods.items():
                if supervised:
                    m = factory().fit(X_train[lab], y_semi[lab])
                else:
                    m = factory().fit(X_train, y_semi)
                rec = {"method": name, "groups_per_class": "all" if budget is None else budget,
                       "seed": seed, "labeled_frac": frac, **_score(m, X_test, y_test)}
                rows.append(rec)
                if verbose:
                    print(f"budget={rec['groups_per_class']!s:>3} seed={seed} {name:>17s} "
                          f"labeled={frac:5.1%} f1={rec['f1_macro']:.4f}")
    return pd.DataFrame(rows)
