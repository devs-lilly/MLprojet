# Induction Motor Fault Diagnosis — Semi-Supervised Learning

Classical-ML pipeline that diagnoses the health state of a three-phase induction motor from
synchronized multi-sensor recordings (3 accelerometers, 1 microphone, 1 thermocouple) sampled at
**42 kHz**. Task: **8-class fault diagnosis** (Healthy + 7 fault codes) when only a few recordings
are labeled. Question: *how much do the unlabeled windows help, and how few labels are enough?*

Dataset reference: *Comprehensive Fault Diagnosis of Three-Phase Induction Motors Using
Synchronized Multi-Sensor Data Collection* — Nature *Scientific Data*, 2025.

## Method

- **Label unit = recording.** Labels are hidden per `(source_file, experiment)` group
  (`preprocessing.mask_labels`), never per window, because neighbouring windows overlap by 50 %.
  Every class keeps at least one labeled recording. Hidden windows get label `-1`.
- **Label budget** = labeled recordings per class: 1, 2, 3, 5, 8, and all. Each budget is drawn with 5 seeds.
- **Test fold** (26 held-out recordings) is fully labeled, never masked, and used only for evaluation.
- **Simulated regime:** all labels exist; they are hidden to mimic costly annotation.

### Models

| Family | Models |
|---|---|
| Supervised baseline (labeled windows only) | LogisticRegression, RandomForest, HistGradientBoosting |
| Semi-supervised | Self-training (RF, HistGB; confidence ≥ 0.9, 5 rounds), Label Spreading (kNN graph on PCA-20), Cluster-then-Label (k-means, 40 clusters) |

Semi-supervised hyper-parameters are fixed, not tuned.

## Results

Run notebooks 06 → 09, then see `reports/tables/09_master_results.csv`, `09_paired_gain.csv`
and `reports/figures/09_comparison/`. Notebook 10 prints the summary tables.

## Repo Layout

```
data/{raw,interim,processed,features}/   # data lake (gitignored)
notebooks/01..10_*.ipynb                  # numbered, run in order
src/                                      # reusable pipeline modules
models/final/                             # best semi-supervised pipeline
reports/{figures,metrics,tables}/         # results artifacts
tests/                                    # pytest sanity checks
```

## Pipeline Overview

| # | Notebook | Outputs |
|---|---|---|
| 01 | `01_data_understanding` | schema dump, class summary, raw-signal small-multiples |
| 02 | `02_data_cleaning` | `motor_clean.parquet`, MAD outlier flags, dtype QA |
| 03 | `03_exploratory_data_analysis` | FFT/Welch/Hilbert/correlation/spectrogram figures |
| 04 | `04_signal_segmentation_and_windowing` | `motor_windows.parquet` (0.2 s windows, 50% overlap) |
| 05 | `05_feature_engineering` | `motor_features.parquet` (119 features), feature dictionary |
| 06 | `06_preprocessing_and_label_masking` | group-aware split, scaling, `data/features/splits/`, recordings-per-class table |
| 07 | `07_supervised_baseline` | full-label upper bound + labeled-only label-budget sweep |
| 08 | `08_semi_supervised_learning` | self-training, Label Spreading, Cluster-then-Label sweep |
| 09 | `09_comparison_and_evaluation` | master table, paired gain, McNemar, confusion matrices, `semi_supervised_pipeline.joblib` |
| 10 | `10_final_report_and_conclusions` | read-out of saved tables (no retraining) |

## Web app

`app/` holds an interactive app (React + FastAPI): landing page, a model bench to predict on held-out
recordings with all seven models at any label budget, a results explorer, and two articles. See
[`app/README.md`](app/README.md) for setup (build the sample and model artifacts once, then
then `./app/dev.sh` to start the API and the site together, or Docker).

## Setup

```bash
pip install -r requirements.txt
```

Place `motor_dataset.parquet` (553 MB) under `data/raw/`. NB 02 needs several GB of RAM.

## How to Run

```bash
for nb in notebooks/0*.ipynb notebooks/10*.ipynb; do
    jupyter nbconvert --to notebook --execute "$nb" --inplace
done
pytest tests/
```

## Reproducibility

- All randomness routed through `src.config.RANDOM_STATE = 42`; label-masking seeds are explicit (0–4).
- Sampling rate (42 kHz) and line frequency (50 Hz) are stored in `src/config.py`.
- Feature definitions: `reports/tables/05_feature_dictionary.csv`.

## Tests

`pytest tests/` covers time-domain features, the window-count formula and group-leakage invariants,
the label-masking helper (whole groups, every class kept, reproducible), and the semi-supervised wrappers.

## License & Acknowledgments

Built on the public motor-fault dataset cited above. Classical-ML methodology only; no deep learning.
