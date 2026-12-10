from fastapi import APIRouter

from app.backend import settings
from app.backend.services import registry
from src import config

router = APIRouter(prefix="/api")


@router.get("/health")
def health():
    ok = (settings.ARTIFACTS / "samples.npz").exists() and any(settings.MODELS_DIR.glob("*.joblib"))
    return {"status": "ok" if ok else "artifacts-missing"}


@router.get("/meta")
def meta():
    cls = registry.classes()
    return {
        "classes": [{"code": c, "name": settings.CLASS_NAMES[c]} for c in cls],
        "sensors": [c.split(" (")[0] for c in config.SENSOR_COLS],
        "sampling_rate_hz": config.SAMPLING_RATE_HZ,
        "window_samples": config.WINDOW_SAMPLES,
        "window_seconds": config.WINDOW_SECONDS,
        "overlap": config.WINDOW_OVERLAP,
        "n_features": 117,
        "n_features_raw": 119,
        "models": [{"id": k, **v} for k, v in settings.MODELS.items()],
        "budgets": settings.BUDGETS,
        "semi_budgets": settings.SEMI_BUDGETS,
        "demo_seed": 0,
    }
