import time

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.backend import settings
from app.backend.services import explain, features, inference, registry

router = APIRouter(prefix="/api")


class PredictRequest(BaseModel):
    sample_id: str
    models: list[str] = Field(min_length=1, max_length=len(settings.MODELS))
    budget: str = "3"


@router.post("/predict")
def predict(req: PredictRequest):
    hit = registry.get_sample(req.sample_id)
    if hit is None:
        raise HTTPException(404, f"unknown sample '{req.sample_id}'")
    meta, sig = hit
    bad = [m for m in req.models if not registry.valid_pair(m, req.budget)]
    if bad:
        raise HTTPException(422, f"unavailable model/budget combination: {bad} @ {req.budget}")

    scaled, raw = features.scaled_vector(sig)
    classes = registry.classes()
    results = []
    for name in req.models:
        model = registry.get_model(name, req.budget)
        t0 = time.perf_counter()
        p, has_proba = inference.probabilities(model, scaled)
        probs = [float(v) for v in p[0]]
        latency = (time.perf_counter() - t0) * 1000
        top = int(np.argmax(probs))
        results.append({
            "model": name, "family": settings.MODELS[name]["family"], "budget": req.budget,
            "probabilities": {c: round(probs[i], 5) for i, c in enumerate(classes)},
            "prediction": classes[top], "prediction_name": settings.CLASS_NAMES[classes[top]],
            "confidence": round(probs[top], 5), "has_probabilities": has_proba,
            "correct": classes[top] == meta["fault_code"], "latency_ms": round(latency, 2),
        })
    return {
        "sample_id": req.sample_id, "truth": meta["fault_code"], "truth_name": meta["label"],
        "results": results, "explain": explain.top_deviations(scaled, raw),
    }
