"""Ingest endpoints: file upload, one-shot window, and a streaming socket for a real or simulated device.

A device opens  WS /api/live/ws?session=NAME  and sends binary frames of interleaved little-endian float32
samples (n x 5, in config.SENSOR_COLS order, 42 kHz). The server cuts the stream into 0.2 s windows, predicts
each one and answers on the same socket. Browsers can follow a session with  WS /api/live/watch?session=NAME.
"""
from __future__ import annotations

import io
import json
import re

import numpy as np
import pandas as pd
from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from app.backend import settings
from app.backend.services import inference, registry
from app.backend.services.ingest import FS, MAX_BYTES, N_CH, WIN, IngestError, decimate, parse_recording, window_recording
from src import config

router = APIRouter(prefix="/api/live")

SESSION_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
PREVIEW_POINTS = 320
MAX_BUFFER_WINDOWS = 6
_watchers: dict[str, set[WebSocket]] = {}
_last_device: dict[str, dict] = {}            # latest device announcement per session, replayed to late watchers


def _check_model(model: str, budget: str):
    if not registry.valid_pair(model, budget):
        raise HTTPException(422, f"unavailable model/budget combination: {model} @ {budget}")


def _meta_block(model: str, budget: str, hop: int) -> dict:
    return {"model": model, "budget": budget, "window_samples": WIN, "hop_samples": hop, "fs": FS,
            "channels": config.SENSOR_COLS, "classes": registry.classes()}


def _preview(window: np.ndarray) -> list[list[float]]:
    """Five short min/max-decimated traces of one window, for watchers' oscilloscope."""
    return [np.round(decimate(window[c], PREVIEW_POINTS), 4).tolist() for c in range(N_CH)]


# ---------------------------------------------------------------- file upload
@router.post("/upload")
def upload(file: UploadFile = File(...), model: str = Form("RandomForest"), budget: str = Form("all"),
           hop: int = Form(WIN // 2), fs: float = Form(float(FS))):
    """Predict every 0.2 s window of an uploaded recording and combine them into one verdict."""
    _check_model(model, budget)
    if abs(fs - FS) > 1:
        raise HTTPException(422, f"The models were trained on {FS} Hz data; a {fs:g} Hz recording would shift every "
                                 "frequency feature and give confident wrong answers. Resample or re-record at 42 kHz.")
    raw = file.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, f"File is larger than {MAX_BYTES // 2**20} MB.")
    try:
        x, notes = parse_recording(file.filename or "", raw)
        wins, starts = window_recording(x, hop)
    except IngestError as e:
        raise HTTPException(422, str(e)) from e

    results = inference.analyze_windows(wins, model, budget)
    summary = inference.summarize(results)
    warnings = list(notes)
    c = summary["window_counts"]
    if c["unreliable"]:
        warnings.append(f"{c['unreliable']} of {len(results)} windows look very different from the training data "
                        "(different sensors, units, gain or heavy noise?). They are excluded from the verdict.")
    if c["sensor_fault"]:
        warnings.append(f"{c['sensor_fault']} windows have a flat vibration or sound channel (sensor unplugged?).")
    if c["invalid"]:
        warnings.append(f"{c['invalid']} windows could not be analysed.")
    if summary["verdict"] is None:
        warnings.append("No trustworthy window, so no verdict.")
    windows = [{"i": i, "t_start_s": round(float(s) / FS, 4), "t_end_s": round(float(s + WIN) / FS, 4), **r}
               for i, (s, r) in enumerate(zip(starts, results))]
    eps = inference.episodes(windows)
    if eps and summary["verdict"] == config.HEALTHY_CODE:
        warnings.append("The recording is mostly healthy overall, but " + ("a fault episode was" if len(eps) == 1 else f"{len(eps)} fault episodes were")
                        + " detected (see the list under the verdict).")
    return {
        "filename": file.filename, "fs": FS, "n_samples": len(x), "duration_s": round(len(x) / FS, 3),
        "hop_samples": hop, "model": model, "budget": budget, "classes": registry.classes(),
        "windows": windows, "summary": summary, "episodes": eps, "warnings": warnings,
        "preview": [{"name": inference.SENSORS[c], "unit": config.SENSOR_COLS[c].split("(")[1].rstrip(")"),
                     "data": np.round(decimate(x[:, c], 1600), 4).tolist()} for c in range(N_CH)],
    }


# ---------------------------------------------------------------- one-shot window over HTTP
@router.post("/window")
async def one_window(request: Request, model: str = "RandomForest", budget: str = "all"):
    """Body: exactly 8400 x 5 interleaved little-endian float32 (168,000 bytes). Handy for curl and microcontrollers."""
    _check_model(model, budget)
    body = await request.body()
    if len(body) != WIN * N_CH * 4:
        raise HTTPException(422, f"Expected {WIN * N_CH * 4} bytes ({WIN} samples x {N_CH} channels x float32), got {len(body)}.")
    window = np.frombuffer(body, dtype="<f4").reshape(WIN, N_CH).T.copy()
    res = (await run_in_threadpool(inference.analyze_windows, window[None], model, budget))[0]
    return {"model": model, "budget": budget, **res}


# ---------------------------------------------------------------- example recordings
@router.get("/example.csv")
def example_csv(conditions: str = "H_H,B_R,H_H"):
    """A demo recording built from held-out test windows, two per condition, joined in time."""
    codes = [c for c in conditions.split(",") if c]
    if not 1 <= len(codes) <= 8 or any(c not in settings.CLASS_NAMES for c in codes):
        raise HTTPException(422, f"conditions: 1-8 comma-separated codes from {list(settings.CLASS_NAMES)}")
    meta, sig = registry.samples()
    used: set[int] = set()
    parts = []
    for code in codes:
        ids = [i for i, m in enumerate(meta) if m["fault_code"] == code and i not in used][:2]
        if len(ids) < 2:
            ids = [i for i, m in enumerate(meta) if m["fault_code"] == code][:2]
        used.update(ids)
        parts += [sig[i].T for i in ids]
    buf = io.StringIO()
    pd.DataFrame(np.concatenate(parts), columns=config.SENSOR_COLS).to_csv(buf, index=False, float_format="%.6g")
    name = "example_" + "_".join(codes) + ".csv"
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---------------------------------------------------------------- sockets
async def _broadcast(session: str, payload: dict):
    if payload.get("type") == "device":
        _last_device[session] = payload
    dead = []
    for ws in list(_watchers.get(session, ())):
        try:
            await ws.send_json(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        _watchers.get(session, set()).discard(ws)


@router.websocket("/watch")
async def watch(ws: WebSocket, session: str = "device"):
    """Receive every prediction of a session (from a device or the browser simulator)."""
    await ws.accept()
    if not SESSION_RE.match(session):
        await ws.close(code=1008, reason="bad session name")
        return
    _watchers.setdefault(session, set()).add(ws)
    await ws.send_json({"type": "hello", "session": session, "watchers": len(_watchers[session])})
    if session in _last_device:
        await ws.send_json(_last_device[session])
    try:
        while True:
            await ws.receive_text()                    # watchers send nothing; this detects disconnects
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        _watchers.get(session, set()).discard(ws)


@router.websocket("/ws")
async def device(ws: WebSocket, session: str = "device", model: str = "RandomForest", budget: str = "all",
                 hop: int = WIN // 2):
    """A device streams samples; each completed 0.2 s window is answered with a prediction message."""
    await ws.accept()
    if not SESSION_RE.match(session) or not registry.valid_pair(model, budget) or not 1000 <= hop <= WIN:
        await ws.send_json({"type": "error", "detail": "bad session, model/budget or hop"})
        await ws.close(code=1008)
        return
    buf = np.zeros((0, N_CH), dtype=np.float32)
    start = 0                                           # stream index of buf[0]
    seq = 0
    await ws.send_json({"type": "ready", "session": session, **_meta_block(model, budget, hop)})
    await _broadcast(session, {"type": "device", **_meta_block(model, budget, hop)})
    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                break
            if msg.get("text") is not None:
                try:
                    cmd = json.loads(msg["text"])
                except ValueError:
                    continue
                if cmd.get("type") == "config":
                    m, b = cmd.get("model", model), str(cmd.get("budget", budget))
                    if registry.valid_pair(m, b):
                        model, budget = m, b
                        await ws.send_json({"type": "config", **_meta_block(model, budget, hop)})
                        await _broadcast(session, {"type": "device", **_meta_block(model, budget, hop)})
                    else:
                        await ws.send_json({"type": "error", "detail": f"unavailable model/budget: {m} @ {b}"})
                elif cmd.get("type") == "reset":
                    buf, start = buf[:0], 0
                continue
            data = msg.get("bytes")
            if data is None:
                continue
            if len(data) % (4 * N_CH):
                await ws.send_json({"type": "error", "detail": f"frame size {len(data)} is not a multiple of {4 * N_CH} bytes "
                                                                 f"(float32 x {N_CH} channels)"})
                continue
            buf = np.concatenate([buf, np.frombuffer(data, dtype="<f4").reshape(-1, N_CH)])
            while len(buf) >= WIN:
                window = buf[:WIN].T.copy()
                res = (await run_in_threadpool(inference.analyze_windows, window[None], model, budget))[0]
                out = {"type": "prediction", "session": session, "seq": seq, "model": model, "budget": budget,
                       "t_start_s": round(start / FS, 4), "t_end_s": round((start + WIN) / FS, 4), **res}
                await ws.send_json(out)
                await _broadcast(session, {**out, "preview": _preview(window)})
                seq += 1
                buf, start = buf[hop:], start + hop
            if len(buf) > MAX_BUFFER_WINDOWS * WIN:    # the device is faster than the models: drop the oldest data
                drop = len(buf) - WIN
                buf, start = buf[drop:], start + drop
                await ws.send_json({"type": "warning", "detail": "server is behind; oldest samples were dropped"})
    except (WebSocketDisconnect, RuntimeError):
        pass
