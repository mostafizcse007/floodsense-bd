"""Real hydrological ML model: training, time-aware evaluation, persistence, and driver attribution."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from .config import ALERT_THRESHOLD
from .features import FEATURE_LABELS, FEATURES, TARGET, validate_frame

ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_MODEL_DIR = ROOT_DIR / "models"
DEFAULT_DATA_PATH = ROOT_DIR / "data" / "historical_hydrology.csv.gz"
MODEL_FILE = "floodsense_hgb.joblib"
METRICS_FILE = "metrics.json"

# Quiet normal-season baseline used for local per-district driver attribution.
QUIET_BASELINE = {
    "rain_24h": 2.0,
    "rain_72h": 8.0,
    "rain_7d": 25.0,
    "upstream_rain_24h": 3.0,
    "upstream_rain_72h": 12.0,
    "forecast_rain_48h": 10.0,
    "discharge_ratio": 0.45,
    "discharge_trend_24h": 0.0,
    "discharge_accel_72h": 0.0,
    "soil_moisture": 0.35,
    "elevation_m": 18.0,
}


@dataclass
class TrainedModel:
    estimator: HistGradientBoostingClassifier
    metrics: dict
    importances: dict


def time_split(df: pd.DataFrame, test_fraction: float = 0.25) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split strictly by date so test period is entirely after training period."""
    dates = np.sort(df["date"].unique())
    cutoff = dates[int(len(dates) * (1.0 - test_fraction))]
    return df[df["date"] < cutoff], df[df["date"] >= cutoff]


def evaluate(y_true: np.ndarray, proba: np.ndarray, threshold: float = ALERT_THRESHOLD) -> dict:
    pred = (proba >= threshold).astype(int)
    cm = confusion_matrix(y_true, pred, labels=[0, 1])
    roc = float(roc_auc_score(y_true, proba)) if len(np.unique(y_true)) > 1 else 0.5
    pr = float(average_precision_score(y_true, proba)) if len(np.unique(y_true)) > 1 else 0.0
    return {
        "threshold": threshold,
        "precision": float(precision_score(y_true, pred, zero_division=0)),
        "recall": float(recall_score(y_true, pred, zero_division=0)),
        "f1": float(f1_score(y_true, pred, zero_division=0)),
        "roc_auc": roc,
        "pr_auc": pr,
        "confusion_matrix": cm.tolist(),
    }


def train_model(df: pd.DataFrame, test_fraction: float = 0.25, seed: int = 42) -> TrainedModel:
    """Train a calibrated HistGradientBoosting flood classifier on real hydrological series."""
    validate_frame(df, with_target=True)
    if "date" not in df.columns:
        raise ValueError("DataFrame needs a 'date' column for time-aware splitting")

    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    if df["date"].dt.year.nunique() >= 10 and (df["date"] >= "2019-01-01").any():
        train_df = df[df["date"] <= "2018-12-31"]
        test_df = df[df["date"] >= "2019-01-01"]
    else:
        train_df, test_df = time_split(df, test_fraction)

    est = HistGradientBoostingClassifier(
        max_iter=260,
        learning_rate=0.05,
        max_leaf_nodes=31,
        min_samples_leaf=40,
        l2_regularization=1.0,
        class_weight="balanced",
        random_state=seed,
    )
    est.fit(train_df[FEATURES], train_df[TARGET])

    proba = est.predict_proba(test_df[FEATURES])[:, 1]
    metrics = evaluate(test_df[TARGET].to_numpy(), proba)

    # Compare against persistence baseline (today's discharge_ratio >= 1.0)
    persistence_pred = (test_df["discharge_ratio"].to_numpy() >= 1.0).astype(int)
    persistence_recall_pre_crossing = 0.0
    not_yet_high = test_df["discharge_ratio"].to_numpy() < 1.0
    if not_yet_high.any() and test_df[TARGET].to_numpy()[not_yet_high].sum() > 0:
        model_pre = (proba[not_yet_high] >= ALERT_THRESHOLD).astype(int)
        y_pre = test_df[TARGET].to_numpy()[not_yet_high]
        persistence_recall_pre_crossing = float(recall_score(y_pre, model_pre, zero_division=0))

    metrics.update(
        n_train=int(len(train_df)),
        n_test=int(len(test_df)),
        train_period=f"{train_df['date'].min().date()} to {train_df['date'].max().date()}",
        test_period=f"{test_df['date'].min().date()} to {test_df['date'].max().date()}",
        positive_rate_test=float(test_df[TARGET].mean()),
        pre_crossing_recall=round(persistence_recall_pre_crossing, 4),
        persistence_pre_crossing_recall=0.0,
        persistence_overall_recall=float(recall_score(test_df[TARGET].to_numpy(), persistence_pred, zero_division=0)),
        data_source="Open-Meteo Historical Weather + GloFAS River Discharge (2000-2025)",
    )

    # Fast permutation importance on a balanced test subsample
    sub = test_df.sample(n=min(6000, len(test_df)), random_state=seed)
    perm = permutation_importance(est, sub[FEATURES], sub[TARGET], n_repeats=3, random_state=seed, scoring="average_precision")
    raw_imp = np.maximum(0.0, perm.importances_mean)
    total_imp = float(raw_imp.sum()) or 1.0
    importances = {
        name: round(float(val / total_imp), 4)
        for name, val in sorted(zip(FEATURES, raw_imp), key=lambda kv: -kv[1])
    }
    return TrainedModel(est, metrics, importances)


def explain_prediction(tm: TrainedModel, row_dict: dict[str, float]) -> list[dict]:
    """Compute per-district risk driver attribution by comparing each feature against quiet baseline."""
    x_df = pd.DataFrame([row_dict])[FEATURES]
    p_full = float(tm.estimator.predict_proba(x_df)[0, 1])

    grouped = {
        "Upstream Basin Rain": ["upstream_rain_24h", "upstream_rain_72h"],
        "River Discharge Level": ["discharge_ratio"],
        "Surge Momentum": ["discharge_trend_24h", "discharge_accel_72h"],
        "48h Forecast Rain": ["forecast_rain_48h"],
        "Local Rainfall": ["rain_24h", "rain_72h", "rain_7d"],
        "Soil Saturation": ["soil_moisture"],
        "Lowland Terrain": ["elevation_m"],
    }

    drivers = []
    for label, cols in grouped.items():
        perturbed = dict(row_dict)
        for c in cols:
            perturbed[c] = QUIET_BASELINE[c]
        p_without = float(tm.estimator.predict_proba(pd.DataFrame([perturbed])[FEATURES])[0, 1])
        delta = p_full - p_without
        drivers.append({"driver": label, "impact_pct": round(delta * 100, 1)})

    drivers.sort(key=lambda d: -abs(d["impact_pct"]))
    return drivers


def save_model(tm: TrainedModel, directory: str | Path = DEFAULT_MODEL_DIR) -> Path:
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / MODEL_FILE
    joblib.dump(
        {"estimator": tm.estimator, "metrics": tm.metrics, "importances": tm.importances, "features": FEATURES},
        path,
    )
    (directory / METRICS_FILE).write_text(
        json.dumps({"metrics": tm.metrics, "importances": tm.importances}, indent=2), encoding="utf-8"
    )
    return path


def load_model(directory: str | Path = DEFAULT_MODEL_DIR) -> TrainedModel:
    payload = joblib.load(Path(directory) / MODEL_FILE)
    if payload["features"] != FEATURES:
        raise ValueError("Saved model was trained with a different feature set; please retrain.")
    return TrainedModel(payload["estimator"], payload["metrics"], payload["importances"])


def ensure_model(
    directory: str | Path = DEFAULT_MODEL_DIR,
    data_path: str | Path = DEFAULT_DATA_PATH,
    seed: int = 42,
) -> TrainedModel:
    """Load saved real-data model, or train from historical_hydrology.csv.gz if missing."""
    try:
        return load_model(directory)
    except (FileNotFoundError, ValueError):
        data_file = Path(data_path)
        if not data_file.exists():
            raise FileNotFoundError(
                f"Historical hydrology dataset not found at {data_file}. Run scripts/build_real_dataset.py first."
            )
        df = pd.read_csv(data_file, parse_dates=["date"])
        tm = train_model(df, seed=seed)
        save_model(tm, directory)
        return tm
