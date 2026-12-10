"""Turn an uploaded recording (CSV / Parquet / NumPy / raw float32) into model windows."""
from __future__ import annotations

import io
import re
from pathlib import PurePath

import numpy as np
import pandas as pd

from src import config

WIN = config.WINDOW_SAMPLES                  # 8400 samples = 0.2 s at 42 kHz
FS = config.SAMPLING_RATE_HZ
MAX_BYTES = 40 * 1024 * 1024
MAX_WINDOWS = 240                            # about 24 s of data at 50% overlap
N_CH = len(config.SENSOR_COLS)
EXTS = (".csv", ".txt", ".parquet", ".npy", ".f32")

_ALIASES = {
    0: {"accelerometer1", "accel1", "acc1"}, 1: {"accelerometer2", "accel2", "acc2"},
    2: {"accelerometer3", "accel3", "acc3"}, 3: {"microphone", "mic"}, 4: {"temperature", "temp"},
}


class IngestError(ValueError):
    """A problem with the uploaded data that the user can fix; the message says how."""


def _norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(name).split("(")[0].lower())


def _from_frame(df: pd.DataFrame, notes: list[str]) -> np.ndarray:
    by_name: dict[int, str] = {}
    for col in df.columns:
        for ch, aliases in _ALIASES.items():
            if _norm(col) in aliases and ch not in by_name:
                by_name[ch] = col
    if len(by_name) == N_CH:
        return df[[by_name[c] for c in range(N_CH)]].to_numpy(dtype=np.float64)
    numeric = df.select_dtypes("number")
    if len(by_name) == 0 and numeric.shape[1] == N_CH:
        notes.append("Column names were not recognised, so the five columns were taken in this order: "
                     + ", ".join(config.SENSOR_COLS) + ".")
        return numeric.to_numpy(dtype=np.float64)
    missing = [config.SENSOR_COLS[c] for c in range(N_CH) if c not in by_name]
    raise IngestError("Could not find these columns: " + ", ".join(missing) + ". Expected five columns named "
                      + ", ".join(config.SENSOR_COLS) + ", or exactly five numeric columns in that order.")


def _read_csv(raw: bytes) -> pd.DataFrame:
    head = raw[:4096].decode("utf-8", "replace")
    sep = ";" if head.count(";") > head.count(",") else ","
    df = pd.read_csv(io.BytesIO(raw), sep=sep)
    try:
        [float(c) for c in df.columns]                          # all-numeric header -> there is no header row
        df = pd.read_csv(io.BytesIO(raw), sep=sep, header=None)
    except ValueError:
        pass
    return df


def parse_recording(filename: str, raw: bytes) -> tuple[np.ndarray, list[str]]:
    """Return ((n_samples, 5) float array in config.SENSOR_COLS order, notes)."""
    ext = PurePath(filename or "").suffix.lower()
    if ext not in EXTS:
        raise IngestError(f"Unsupported file type '{ext or filename}'. Use one of: {', '.join(EXTS)}.")
    notes: list[str] = []
    try:
        if ext == ".f32":
            if len(raw) % (4 * N_CH):
                raise IngestError(f".f32 files hold interleaved little-endian float32 samples, {N_CH} per frame; "
                                  f"this file size is not a multiple of {4 * N_CH} bytes.")
            x = np.frombuffer(raw, dtype="<f4").reshape(-1, N_CH).astype(np.float64)
        elif ext == ".npy":
            arr = np.load(io.BytesIO(raw), allow_pickle=False)
            if arr.ndim != 2 or N_CH not in arr.shape:
                raise IngestError(f"A .npy file must be a 2-D array with {N_CH} channels; got shape {arr.shape}.")
            x = (arr if arr.shape[1] == N_CH else arr.T).astype(np.float64)
        elif ext == ".parquet":
            x = _from_frame(pd.read_parquet(io.BytesIO(raw)), notes)
        else:
            x = _from_frame(_read_csv(raw), notes)
    except IngestError:
        raise
    except Exception as e:                                       # unreadable / corrupt file
        raise IngestError(f"The file could not be read as {ext}: {e}") from e
    if len(x) < WIN:
        raise IngestError(f"The recording has {len(x)} samples; at least {WIN} are needed "
                          f"(0.2 s at {FS // 1000} kHz).")
    bad = int((~np.isfinite(x)).sum())
    if bad:
        raise IngestError(f"The file contains {bad} NaN or infinite values. Remove or interpolate them first.")
    return x, notes


def window_recording(x: np.ndarray, hop: int) -> tuple[np.ndarray, np.ndarray]:
    """(n, 5, WIN) float32 windows and their start indices."""
    if not 1000 <= hop <= WIN:
        raise IngestError(f"hop must be between 1000 and {WIN} samples.")
    starts = np.arange(0, len(x) - WIN + 1, hop)
    if len(starts) > MAX_WINDOWS:
        secs = ((MAX_WINDOWS - 1) * hop + WIN) / FS
        raise IngestError(f"That would be {len(starts)} windows; the limit is {MAX_WINDOWS} "
                          f"(about {secs:.0f} s at this hop). Upload a shorter excerpt or raise the hop.")
    wins = np.stack([x[s:s + WIN].T for s in starts]).astype(np.float32)
    return wins, starts


def decimate(ch: np.ndarray, points: int) -> np.ndarray:
    """Min/max-preserving decimation to ~`points` samples (keeps peaks visible)."""
    if points >= len(ch):
        return ch
    out = []
    for b in np.array_split(ch, max(1, points // 2)):
        i, j = int(b.argmin()), int(b.argmax())
        out += [b[min(i, j)], b[max(i, j)]]
    return np.array(out)
