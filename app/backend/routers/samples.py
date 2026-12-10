import io

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Response

from app.backend import settings
from app.backend.services import registry, spectra
from app.backend.services.ingest import decimate
from src import config

router = APIRouter(prefix="/api/samples")


def _spark(sig: np.ndarray, n: int = 48) -> list[list[float]]:
    """Min/max envelope per bucket, per channel, normalized to [-1, 1] (thumbnail only)."""
    out = []
    for ch in sig:
        c = ch - ch.mean()
        c = c / (np.abs(c).max() + 1e-9)
        b = np.array_split(c, n)
        out.append([[round(float(x.min()), 3), round(float(x.max()), 3)] for x in b])
    return out


def _load(sample_id: str):
    hit = registry.get_sample(sample_id)
    if hit is None:
        raise HTTPException(404, f"unknown sample '{sample_id}'")
    return hit


@router.get("")
def list_samples():
    meta, sig = registry.samples()
    return [{**m, "spark": _spark(sig[i][:4])} for i, m in enumerate(meta)]


@router.get("/{sample_id}")
def get_sample(sample_id: str, points: int = 0):
    """`points`=0 returns every sample; otherwise a min/max-preserving decimation (200-8400)."""
    if points and not 200 <= points <= len(_load(sample_id)[1][0]):
        raise HTTPException(422, "points must be 0 or between 200 and 8400")
    meta, sig = _load(sample_id)
    if points:
        sig = [decimate(c, points) for c in sig]
    return {
        **meta,
        "fs": config.SAMPLING_RATE_HZ,
        "channels": [
            {"name": col.split(" (")[0], "unit": col.split("(")[1].rstrip(")"), "data": np.round(sig[i], 4).tolist()}
            for i, col in enumerate(config.SENSOR_COLS)
        ],
    }


@router.get("/{sample_id}/spectrum")
def sample_spectrum(sample_id: str):
    _, sig = _load(sample_id)
    return spectra.spectrum(sig)


@router.get("/{sample_id}/spectrogram")
def sample_spectrogram(sample_id: str, channel: int = 0):
    if not 0 <= channel < 4:
        raise HTTPException(422, "channel must be 0-3 (accelerometers 1-3, microphone)")
    _, sig = _load(sample_id)
    return {"channel": config.SENSOR_COLS[channel].split(" (")[0], **spectra.spectrogram_image(sig[channel])}


@router.get("/{sample_id}/raw")
def sample_raw(sample_id: str):
    """The window as interleaved little-endian float32, shape (8400, 5): exactly what a device streams."""
    _, sig = _load(sample_id)
    return Response(sig.T.astype("<f4").tobytes(), media_type="application/octet-stream",
                    headers={"X-Samples": str(sig.shape[1]), "X-Channels": str(sig.shape[0])})


@router.get("/{sample_id}/csv")
def sample_csv(sample_id: str):
    """One window as CSV with the column names the upload endpoint expects."""
    _, sig = _load(sample_id)
    buf = io.StringIO()
    pd.DataFrame(sig.T, columns=config.SENSOR_COLS).to_csv(buf, index=False, float_format="%.6g")
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{sample_id}.csv"'})
