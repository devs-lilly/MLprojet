"""Label masking invariants and semi-supervised wrappers on synthetic data."""
import numpy as np
import pytest

from src import preprocessing, semi_supervised


def _toy(n_classes=4, groups_per_class=6, win=10, seed=0):
    rng = np.random.default_rng(seed)
    y, g, X = [], [], []
    for c in range(n_classes):
        for k in range(groups_per_class):
            y += [c] * win
            g += [f"c{c}_g{k}"] * win
            X.append(rng.normal(loc=c * 5.0, size=(win, 3)))
    return np.vstack(X), np.array(y), np.array(g)


def test_mask_keeps_whole_groups_and_every_class():
    _, y, g = _toy()
    out = preprocessing.mask_labels(y, g, groups_per_class=2, random_state=1)
    labeled = out != -1
    for grp in np.unique(g):
        assert len(set(labeled[g == grp])) == 1          # group fully labeled or fully hidden
    for c in np.unique(y):
        assert len(np.unique(g[labeled & (y == c)])) == 2
    assert np.array_equal(out[labeled], y[labeled])


def test_mask_is_reproducible_and_seed_dependent():
    _, y, g = _toy()
    a = preprocessing.mask_labels(y, g, 1, random_state=3)
    assert np.array_equal(a, preprocessing.mask_labels(y, g, 1, random_state=3))
    assert any(not np.array_equal(a, preprocessing.mask_labels(y, g, 1, random_state=s)) for s in range(4, 12))


def test_mask_none_and_oversized_budget_keep_all_labels():
    _, y, g = _toy()
    assert np.array_equal(preprocessing.mask_labels(y, g, None), y)
    assert np.array_equal(preprocessing.mask_labels(y, g, 99), y)


def test_mask_rejects_mixed_class_group():
    with pytest.raises(ValueError):
        preprocessing.mask_labels(np.array([0, 1]), np.array(["a", "a"]), 1)


def test_cluster_then_label_recovers_separated_classes():
    X, y, g = _toy()
    y_semi = preprocessing.mask_labels(y, g, 1)
    m = semi_supervised.ClusterThenLabel(n_clusters=8).fit(X, y_semi)
    assert (m.predict(X) == y).mean() > 0.95


def test_run_sweep_shapes():
    X, y, g = _toy()
    zoo = {"CTL": lambda: semi_supervised.ClusterThenLabel(n_clusters=8)}
    df = semi_supervised.run_sweep(X, y, g, X, y, budgets=[1, None], seeds=[0, 1],
                                   methods=zoo, supervised=False, verbose=False)
    assert len(df) == 2 + 1                               # 2 seeds at budget 1, one run for all labels
    assert {"method", "groups_per_class", "seed", "labeled_frac", "f1_macro"} <= set(df.columns)
