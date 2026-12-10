import json

import pandas as pd
from fastapi import APIRouter, HTTPException

from app.backend import settings
from app.backend.services import registry

router = APIRouter(prefix="/api")


def _csv(path):
    if not path.exists():
        raise HTTPException(503, f"{path.name} not found - run notebooks 07-09")
    return pd.read_csv(path)


def _sweep_frame() -> pd.DataFrame:
    sup = _csv(settings.METRICS / "07_supervised_sweep.csv").assign(family="supervised")
    sem = _csv(settings.METRICS / "08_semi_sweep.csv").assign(family="semi")
    d = pd.concat([sup, sem], ignore_index=True)
    d["groups_per_class"] = d["groups_per_class"].astype(str)
    return d


@router.get("/results/sweep")
def sweep():
    d = _sweep_frame()
    agg = (d.groupby(["family", "method", "groups_per_class"], sort=False)
           .agg(f1_mean=("f1_macro", "mean"), f1_std=("f1_macro", "std"), acc_mean=("accuracy", "mean"),
                labeled_frac=("labeled_frac", "mean"), n_seeds=("seed", "nunique")).reset_index())
    agg["f1_std"] = agg["f1_std"].fillna(0.0)
    return {"budgets": settings.BUDGETS, "rows": json.loads(agg.round(5).to_json(orient="records"))}


@router.get("/results/gain")
def gain():
    d = _csv(settings.TABLES / "09_paired_gain.csv")
    d["groups_per_class"] = d["groups_per_class"].astype(str)
    return {"rows": json.loads(d.round(5).to_json(orient="records"))}


@router.get("/results/summary")
def summary():
    d = _sweep_frame()
    mean = d.groupby(["method", "groups_per_class", "family"])["f1_macro"].mean().reset_index()
    full = mean[mean.groups_per_class == "all"].sort_values("f1_macro", ascending=False)
    best_by_budget = []
    for b in settings.SEMI_BUDGETS:
        m = mean[mean.groups_per_class == b]
        best_sup = m[m.family == "supervised"].sort_values("f1_macro", ascending=False).iloc[0]
        best_semi = m[m.family == "semi"].sort_values("f1_macro", ascending=False).iloc[0]
        best_by_budget.append({"budget": b, "best_supervised": best_sup["method"], "supervised_f1": round(float(best_sup["f1_macro"]), 4),
                               "best_semi": best_semi["method"], "semi_f1": round(float(best_semi["f1_macro"]), 4)})
    return {
        "full_label_best": {"method": full.iloc[0]["method"], "f1": round(float(full.iloc[0]["f1_macro"]), 4)},
        "best_by_budget": best_by_budget,
        "finding": "Using unlabeled windows did not beat the supervised baseline: self-training stays within +/-0.03 F1; "
                   "Label Spreading and Cluster-then-Label are clearly worse.",
    }


@router.get("/results/confusion")
def confusion(method: str, budget: str):
    if not registry.valid_pair(method, budget):
        raise HTTPException(422, f"unavailable combination: {method} @ {budget}")
    path = settings.ARTIFACTS / "confusions.json"
    if not path.exists():
        raise HTTPException(503, "confusions.json missing - run export_artifacts.py")
    data = json.loads(path.read_text())
    r = data["results"][method][budget]
    return {"classes": [{"code": c, "name": settings.CLASS_NAMES[c]} for c in data["classes"]],
            "matrix": r["confusion"], "recall": r["recall"], "f1_macro": r["f1_macro"], "seed": data["seed"]}


@router.get("/spectra/classes")
def class_spectra():
    path = settings.ARTIFACTS / "class_spectra.json"
    if not path.exists():
        raise HTTPException(503, "class_spectra.json missing - run build_samples.py")
    return json.loads(path.read_text())


@router.get("/results/recordings")
def recordings():
    """Training recordings per class (the unit that label budgets are counted in)."""
    d = _csv(settings.TABLES / "06_recordings_per_class.csv")
    return {"rows": [{"code": r["class"], "name": settings.CLASS_NAMES[r["class"]], "recordings": int(r["recordings"]),
                      "windows_per_recording": float(r["windows_per_recording"])} for _, r in d.iterrows()]}
