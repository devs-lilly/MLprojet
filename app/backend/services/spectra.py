"""Server-side spectral views of a sample window (display only)."""
from __future__ import annotations

import numpy as np
from scipy.signal import spectrogram, welch

from src import config

FS = config.SAMPLING_RATE_HZ
FMAX = 10_000.0


def _pool(freq: np.ndarray, y: np.ndarray, n: int = 300) -> tuple[list[float], list[float]]:
    keep = (freq >= 5) & (freq <= FMAX)
    f, y = freq[keep], y[keep]
    edges = np.linspace(0, len(f), n + 1).astype(int)
    fo = [float(f[a:b].mean()) for a, b in zip(edges[:-1], edges[1:]) if b > a]
    yo = [float(y[a:b].max()) for a, b in zip(edges[:-1], edges[1:]) if b > a]
    return fo, yo


def spectrum(signals: np.ndarray) -> dict:
    out = {"fs": FS, "channels": []}
    for i, col in enumerate(config.SENSOR_COLS[:4]):          # temperature has no spectrum
        x = signals[i] - signals[i].mean()
        mag = np.abs(np.fft.rfft(x * np.hanning(len(x)))) / len(x)
        ff = np.fft.rfftfreq(len(x), 1 / FS)
        f_fft, m_fft = _pool(ff, 20 * np.log10(mag + 1e-12))
        fw, pw = welch(x, fs=FS, nperseg=2048)
        f_w, p_w = _pool(fw, 10 * np.log10(pw + 1e-18))
        out["channels"].append({
            "name": col.split(" (")[0], "fft": {"f": f_fft, "db": m_fft}, "welch": {"f": f_w, "db": p_w},
        })
    return out


def spectrogram_image(signal: np.ndarray, rows: int = 128) -> dict:
    x = signal - signal.mean()
    f, t, s = spectrogram(x, fs=FS, nperseg=512, noverlap=384, scaling="spectrum")
    keep = f <= FMAX
    f, s = f[keep], 10 * np.log10(s[keep] + 1e-18)
    idx = np.linspace(0, len(f) - 1, rows).astype(int)
    img = s[idx]                                               # (rows, time)
    lo, hi = np.percentile(img, 2), np.percentile(img, 99.5)
    norm = np.clip((img - lo) / (hi - lo + 1e-9), 0, 1)
    return {"fmax": FMAX, "duration_s": float(t[-1] + 256 / FS), "rows": int(norm.shape[0]),
            "cols": int(norm.shape[1]), "data": np.round(norm[::-1] * 255).astype(int).flatten().tolist()}
