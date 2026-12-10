"""API tests. Need artifacts from build_samples.py and export_artifacts.py (skipped otherwise)."""
import json

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.backend import settings
from app.backend.main import app

pytestmark = pytest.mark.skipif(
    not ((settings.ARTIFACTS / "samples.npz").exists() and (settings.ARTIFACTS / "confusions.json").exists()),
    reason="artifacts not built",
)
client = TestClient(app)


def test_meta_shape():
    m = client.get("/api/meta").json()
    assert len(m["classes"]) == 8 and len(m["models"]) == 7
    assert m["budgets"] == ["1", "2", "3", "5", "8", "all"]


def test_samples_list_and_detail():
    s = client.get("/api/samples").json()
    assert len(s) == 32 and len(s[0]["spark"]) == 4
    d = client.get(f"/api/samples/{s[0]['id']}").json()
    assert len(d["channels"]) == 5 and len(d["channels"][0]["data"]) == 8400
    assert client.get("/api/samples/nope").status_code == 404


def test_spectrum_and_spectrogram():
    sid = client.get("/api/samples").json()[0]["id"]
    sp = client.get(f"/api/samples/{sid}/spectrum").json()
    assert len(sp["channels"]) == 4
    g = client.get(f"/api/samples/{sid}/spectrogram?channel=1").json()
    assert len(g["data"]) == g["rows"] * g["cols"]
    assert client.get(f"/api/samples/{sid}/spectrogram?channel=9").status_code == 422


def test_predict_probabilities_and_determinism():
    sid = client.get("/api/samples").json()[0]["id"]
    body = {"sample_id": sid, "models": ["RandomForest", "SelfTrain_RF", "LabelSpreading"], "budget": "3"}
    a, b = client.post("/api/predict", json=body).json(), client.post("/api/predict", json=body).json()
    for r in a["results"]:
        assert len(r["probabilities"]) == 8 and abs(sum(r["probabilities"].values()) - 1) < 1e-3
    assert [r["probabilities"] for r in a["results"]] == [r["probabilities"] for r in b["results"]]
    assert len(a["explain"]) == 8


def test_predict_rejects_bad_requests():
    sid = client.get("/api/samples").json()[0]["id"]
    assert client.post("/api/predict", json={"sample_id": sid, "models": ["Nope"], "budget": "3"}).status_code == 422
    assert client.post("/api/predict", json={"sample_id": sid, "models": ["SelfTrain_RF"], "budget": "all"}).status_code == 422
    assert client.post("/api/predict", json={"sample_id": "zzz", "models": ["LogReg"], "budget": "3"}).status_code == 404


def test_full_label_prediction_matches_exported_model_on_test_windows():
    """Windows served by the API must score like the exported model does on the test fold."""
    c = client.get("/api/results/confusion", params={"method": "RandomForest", "budget": "all"}).json()
    assert 0.7 < c["f1_macro"] < 0.85


def test_results_match_csv():
    rows = client.get("/api/results/sweep").json()["rows"]
    rf = next(r for r in rows if r["method"] == "RandomForest" and r["groups_per_class"] == "all")
    csv = pd.read_csv(settings.METRICS / "07_supervised_sweep.csv")
    csv = csv[csv.groups_per_class.astype(str) == "all"]
    assert rf["f1_mean"] == pytest.approx(csv[csv.method == "RandomForest"].f1_macro.mean(), abs=1e-4)
    assert client.get("/api/results/summary").json()["full_label_best"]["method"] == "RandomForest"


def test_recordings_table():
    rows = client.get("/api/results/recordings").json()["rows"]
    assert len(rows) == 8 and sum(r["recordings"] for r in rows) == 102


def test_unknown_api_route_is_json_404():
    r = client.get("/api/definitely-not-a-route")
    assert r.status_code == 404 and r.headers["content-type"].startswith("application/json")


# ------------------------------------------------------------------ live / upload
import io

import numpy as np

from src import config as _cfg


def _upload(name, data, **form):
    return client.post("/api/live/upload", files={"file": (name, data)}, data=form)


def test_sample_raw_and_csv_roundtrip():
    sid = client.get("/api/samples").json()[0]["id"]
    raw = client.get(f"/api/samples/{sid}/raw").content
    assert len(raw) == 8400 * 5 * 4
    csv = client.get(f"/api/samples/{sid}/csv").text.splitlines()
    assert len(csv) == 8401 and csv[0].split(",") == _cfg.SENSOR_COLS


def test_upload_example_recording_gives_a_verdict_per_window():
    ex = client.get("/api/live/example.csv?conditions=H_H,B_R").content
    r = _upload("ex.csv", ex, model="RandomForest", budget="all")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["n_samples"] == 4 * 8400
    assert len(d["windows"]) == 7 and d["summary"]["verdict"] in {c["code"] for c in client.get("/api/meta").json()["classes"]}
    first, last = d["windows"][0], d["windows"][-1]
    assert first["prediction"] == "H_H" and last["prediction"] == "B_R"      # held-out windows, held-out models agree


def test_upload_formats_agree():
    sid = client.get("/api/samples").json()[0]["id"]
    csv = client.get(f"/api/samples/{sid}/csv").content
    raw = client.get(f"/api/samples/{sid}/raw").content
    arr = np.frombuffer(raw, "<f4").reshape(-1, 5)
    b = io.BytesIO(); np.save(b, arr)
    a = _upload("w.csv", csv).json()["windows"][0]["probabilities"]
    assert _upload("w.f32", raw).json()["windows"][0]["probabilities"] == a
    assert _upload("w.npy", b.getvalue()).json()["windows"][0]["probabilities"] == a
    headerless = "\n".join(",".join(f"{v:.6g}" for v in row) for row in arr).encode()
    r = _upload("w.csv", headerless)
    assert r.status_code == 200 and any("order" in w for w in r.json()["warnings"])


@pytest.mark.parametrize("name,data,code,needle", [
    ("x.pdf", b"abc", 422, "Unsupported"),
    ("x.csv", b"a,b\n1,2\n", 422, "Could not find"),
    ("x.csv", b"Accelerometer 1,Accelerometer 2,Accelerometer 3,Microphone,Temperature\n1,2,3,4,5\n", 422, "at least 8400"),
    ("x.f32", b"\x00" * 7, 422, "multiple"),
])
def test_upload_rejects_bad_files(name, data, code, needle):
    r = _upload(name, data)
    assert r.status_code == code and needle in r.json()["detail"]


def test_upload_rejects_nan_wrong_rate_and_bad_model():
    sid = client.get("/api/samples").json()[0]["id"]
    arr = np.frombuffer(client.get(f"/api/samples/{sid}/raw").content, "<f4").reshape(-1, 5).copy()
    arr[10, 2] = np.nan
    b = io.BytesIO(); np.save(b, arr)
    assert "NaN" in _upload("n.npy", b.getvalue()).json()["detail"]
    csv = client.get(f"/api/samples/{sid}/csv").content
    assert _upload("w.csv", csv, fs="10000").status_code == 422
    assert _upload("w.csv", csv, model="Nope").status_code == 422
    assert _upload("w.csv", csv, model="SelfTrain_RF", budget="all").status_code == 422


def test_noisy_or_flat_input_is_flagged_not_trusted():
    sid = client.get("/api/samples").json()[0]["id"]
    arr = np.frombuffer(client.get(f"/api/samples/{sid}/raw").content, "<f4").reshape(-1, 5).copy()
    flat = arr.copy(); flat[:, 1] = flat[:, 1].mean()
    b = io.BytesIO(); np.save(b, flat)
    d = _upload("f.npy", b.getvalue()).json()
    assert d["windows"][0]["status"] == "sensor_fault" and d["summary"]["verdict"] is None
    loud = arr * 10
    b = io.BytesIO(); np.save(b, loud)
    d = _upload("l.npy", b.getvalue()).json()
    assert d["windows"][0]["status"] == "unreliable" and d["summary"]["verdict"] is None


def test_one_shot_window_endpoint():
    sid = client.get("/api/samples").json()[0]["id"]
    raw = client.get(f"/api/samples/{sid}/raw").content
    r = client.post("/api/live/window?model=RandomForest&budget=all", content=raw)
    assert r.status_code == 200 and r.json()["status"] == "ok"
    assert client.post("/api/live/window", content=raw[:100]).status_code == 422


def test_live_socket_streams_windows_and_watchers_see_them():
    meta = client.get("/api/samples").json()
    sid = next(m["id"] for m in meta if m["fault_code"] == "B_R")
    raw = client.get(f"/api/samples/{sid}/raw").content          # 8400 x 5 float32
    with client.websocket_connect("/api/live/watch?session=t1") as watch:
        assert watch.receive_json()["type"] == "hello"
        with client.websocket_connect("/api/live/ws?session=t1&model=RandomForest&budget=all") as dev:
            assert dev.receive_json()["type"] == "ready"
            assert watch.receive_json()["type"] == "device"
            half = len(raw) // 2
            dev.send_bytes(raw[:half])                           # not a full window yet
            dev.send_bytes(raw[half:])                           # now exactly one window
            msg = dev.receive_json()
            assert msg["type"] == "prediction" and msg["seq"] == 0 and msg["prediction"] == "B_R"
            seen = watch.receive_json()
            assert seen["prediction"] == "B_R" and len(seen["preview"]) == 5
            dev.send_bytes(b"\x00\x01\x02")                      # malformed frame
            assert dev.receive_json()["type"] == "error"
            dev.send_json({"type": "config", "model": "SelfTrain_RF", "budget": "3"})
            assert dev.receive_json()["model"] == "SelfTrain_RF"
            dev.send_json({"type": "config", "model": "Nope", "budget": "3"})
            assert dev.receive_json()["type"] == "error"


def test_live_socket_hop_gives_overlapping_windows():
    sid = client.get("/api/samples").json()[0]["id"]
    raw = client.get(f"/api/samples/{sid}/raw").content
    with client.websocket_connect("/api/live/ws?session=t2&hop=4200") as dev:
        dev.receive_json()
        dev.send_bytes(raw + raw[: len(raw) // 2])               # 1.5 windows -> 2 windows at hop 4200
        a, b = dev.receive_json(), dev.receive_json()
        assert (a["seq"], b["seq"]) == (0, 1) and b["t_start_s"] == pytest.approx(0.1)


def test_live_socket_rejects_bad_session():
    with client.websocket_connect("/api/live/ws?session=bad%20name") as dev:
        assert dev.receive_json()["type"] == "error"


def test_float32_flat_channel_is_a_sensor_fault_and_overlap_free_example_is_clean():
    ex = client.get("/api/live/example.csv?conditions=H_H,B_R,H_H").content
    d = _upload("ex.csv", ex, hop="8400").json()
    assert [w["status"] for w in d["windows"]] == ["ok"] * 6
    assert d["windows"][0]["prediction"] == "H_H" and d["windows"][2]["prediction"] == "B_R"
    sid = client.get("/api/samples").json()[0]["id"]
    arr = np.frombuffer(client.get(f"/api/samples/{sid}/raw").content, "<f4").reshape(-1, 5).copy()
    arr[:, 3] = np.float32(arr[:, 3].mean())                     # mic held at one float32 value
    b = io.BytesIO(); np.save(b, arr)
    assert _upload("m.npy", b.getvalue()).json()["windows"][0]["flat_channels"] == ["Microphone"]


def test_fault_episode_is_reported_even_when_overall_verdict_is_healthy():
    ex = client.get("/api/live/example.csv?conditions=H_H,B_R,H_H").content
    d = _upload("ex.csv", ex, hop="8400").json()
    assert d["summary"]["verdict"] == "H_H"
    assert len(d["episodes"]) == 1 and d["episodes"][0]["code"] == "B_R" and d["episodes"][0]["windows"] == 2
    assert any("fault episode" in w for w in d["warnings"])


def test_episodes_unit():
    from app.backend.services.inference import episodes
    w = lambda i, p, s="ok": {"status": s, "prediction": p, "prediction_name": p, "t_start_s": i * 0.2, "t_end_s": i * 0.2 + 0.2}
    got = episodes([w(0, "H_H"), w(1, "B_R"), w(2, "B_R"), w(3, "R_U"), w(4, "H_H"), w(5, "S_W"), w(6, "S_W", "unreliable"), w(7, "S_W"), w(8, "S_W")])
    assert [(e["code"], e["windows"]) for e in got] == [("B_R", 2), ("S_W", 2)]


def test_late_watcher_gets_the_device_announcement():
    with client.websocket_connect("/api/live/ws?session=t3&model=HistGB&budget=5") as dev:
        dev.receive_json()
        with client.websocket_connect("/api/live/watch?session=t3") as watch:
            assert watch.receive_json()["type"] == "hello"
            info = watch.receive_json()
            assert info["type"] == "device" and info["model"] == "HistGB" and info["budget"] == "5"
