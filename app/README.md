# Motor Fault Lab (web app)

Interactive front end for the project: a landing page, a **model bench** to predict on held-out
recordings, a **results** explorer, and two long-form articles (the motor and its signals; how the
pipeline was built). React + TypeScript (Vite) on the front, FastAPI on the back.

```
app/
├── backend/    FastAPI: routers/ (meta, samples, predict, results), services/ (features, registry, spectra, explain)
│   ├── scripts/build_samples.py      held-out sample windows + class spectra  -> artifacts/
│   ├── scripts/export_artifacts.py   trains and saves the 38 demo models     -> artifacts/
│   └── tests/                        pytest + TestClient
└── frontend/   React app: pages/, viz/ (canvas + SVG charts), widgets/ (article demos), content/*.mdx
```

The API reuses the project library (`src/`) and the notebook outputs: it computes the same 119 features
from a raw window, applies the saved variance filter and scaler, and feeds the model. Nothing in the
pipeline is modified.

## Live monitor (`/live`)

Three ways to feed the models a signal that is not in the sample library:

| Source | What it does |
|---|---|
| Simulated sensors | A virtual motor replays whole held-out windows over the live socket. Inject a fault, add noise, unplug a sensor. |
| Upload a recording | `.csv`, `.parquet`, `.npy` or `.f32` with 5 channels at 42 kHz. Cut into 0.2 s windows; one prediction per window, one verdict, and fault episodes. |
| Connect a device | A board or script streams samples over a WebSocket; the page follows the session live. |

```bash
# a stand-in device (no hardware); open /live?tab=device and use the same --session
python app/backend/scripts/stream_to_app.py --source sim --session device --conditions H_H,B_R --seconds-each 15
# a board printing "a1,a2,a3,mic,temp" per line (NOT tested with hardware)
python app/backend/scripts/stream_to_app.py --source serial --port /dev/ttyUSB0 --baud 2000000 --scale 1,1,1,1,1 --offset 0,0,0,0,0
```

Protocol: `WS /api/live/ws?session=NAME&model=&budget=&hop=` takes binary little-endian float32 frames, interleaved
`a1 a2 a3 mic temp` (m/s², m/s², m/s², V, °C), any multiple of 20 bytes, 42 kHz; it answers with one JSON message per
window. `WS /api/live/watch?session=NAME` receives the same messages plus a short waveform preview.
`POST /api/live/window` takes exactly one window (168,000 bytes) over HTTP.

Reliability checks per window: `sensor_fault` (a vibration/sound channel is flat), `unreliable` (largest feature
z-score above 20; held-out windows peak near 10), `invalid` (NaN). They catch gross mismatches (wrong units or gain,
unplugged sensor) but **not** subtle degradation: with Random Forest on the 32 held-out windows, accuracy was 88%
clean, 84% at 5% added noise and 44% at 10%, while the check stayed quiet.

Limits: the models need 5 synchronized channels at 42 kHz with this dataset's sensors and units. A classic Arduino
Uno samples about 10 kHz in total, far too slow; `arduino_example.ino` only illustrates the line format. The serial
bridge and sketch were not run against hardware; the simulated device exercises the same socket end to end. A
different motor or sensor setup is outside what was validated.

## Prerequisites

Run notebooks 01–09 first (they create `data/features/splits/` and the `reports/` tables), then build the app artifacts once:

```bash
python app/backend/scripts/build_samples.py       # ~1 GB RAM; needs data/interim/motor_clean.parquet
python app/backend/scripts/export_artifacts.py    # ~10 min; 38 models, seed 0
```

`build_samples.py` picks 32 windows (4 per condition) from **held-out test recordings**, so no demo
model has seen them. `export_artifacts.py` trains every method at every label budget with seed 0 and
stores the models plus confusion matrices. Artifacts are gitignored.

## Run everything with one command

```bash
./app/dev.sh          # API on :8000, site on :5173; Ctrl-C stops both
```

It checks that the artifacts exist, runs `npm install` if needed, and starts the API (auto-reload on backend
changes) and the Vite dev server together. Override ports with `API_PORT=9000 WEB_PORT=3000 ./app/dev.sh`.

## Run the two servers separately (development)

```bash
uvicorn app.backend.main:app --reload --port 8000        # from the repo root
cd app/frontend && npm install && npm run dev            # http://localhost:5173 (proxies /api to :8000)
```

## Run (one port)

```bash
cd app/frontend && npm run build
uvicorn app.backend.main:app --port 8000                 # serves the built app and the API on :8000
```

Or with Docker (artifacts, splits and reports are mounted read-only):

```bash
docker compose -f app/docker-compose.yml up --build
```

## Tests

```bash
pytest app/backend/tests          # API: meta, samples, spectra, predict, results vs CSVs
cd app/frontend && npm test       # utility tests (vitest); npm run build also type-checks
```

## API

| Route | Purpose |
|---|---|
| `GET /api/meta` | conditions, sensors, models, label budgets |
| `GET /api/samples`, `/api/samples/{id}?points=`, `…/spectrum`, `…/spectrogram?channel=` | sample library and views |
| `POST /api/predict` | `{sample_id, models[], budget}` -> probabilities, correctness, latency, standout features |
| `POST /api/live/upload` | multipart `file`, `model`, `budget`, `hop`, `fs`: windowed predictions, verdict, fault episodes |
| `WS /api/live/ws`, `WS /api/live/watch`, `POST /api/live/window` | streaming device socket, session watcher, one-shot window |
| `GET /api/live/example.csv?conditions=`, `/api/samples/{id}/raw`, `/csv` | demo recordings and the exact bytes a device would send |
| `GET /api/results/{summary,sweep,gain,recordings,confusion}` | numbers from `reports/` and the exported models |
| `GET /api/spectra/classes` | mean Welch spectra per condition |

## Notes and limits

- The demo models use one random choice of labeled recordings (seed 0). The results page averages five.
- Semi-supervised methods are unavailable at the "all labels" budget (nothing is unlabeled).
- Cluster-then-label returns hard labels only, so the UI shows no probabilities for it.
- Docker: the image builds, serves the app, and answers predictions for all seven models. `app/backend/requirements.txt` pins scikit-learn, numpy, scipy and joblib to the versions that trained the models: with an unpinned (newer) scikit-learn, self-training models failed to predict. One early container run crashed during a prediction and could not be reproduced in four later runs; if you see it, check `docker logs`.
