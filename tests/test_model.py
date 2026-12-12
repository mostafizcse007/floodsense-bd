import pandas as pd
import pytest

from floodsense.model import DEFAULT_DATA_PATH, ensure_model, load_model, save_model, time_split, train_model
from floodsense.predictor import predict


@pytest.fixture(scope="module")
def trained():
    df = pd.read_csv(DEFAULT_DATA_PATH, parse_dates=["date"])
    return df, ensure_model()


def test_time_split_has_no_leakage(trained):
    df, _ = trained
    train_df, test_df = time_split(df)
    assert train_df["date"].max() < test_df["date"].min()


def test_metrics_are_sensible(trained):
    _, tm = trained
    assert tm.metrics["roc_auc"] > 0.90
    assert tm.metrics["recall"] > 0.85
    assert tm.metrics["pre_crossing_recall"] > 0.50
    assert set(tm.importances) and abs(sum(tm.importances.values()) - 1.0) < 1e-2


def test_save_and_load_roundtrip(trained, tmp_path):
    _, tm = trained
    save_model(tm, tmp_path)
    loaded = load_model(tmp_path)
    assert loaded.metrics == tm.metrics


def test_heavy_rain_and_surge_scores_higher_than_dry(trained):
    _, tm = trained
    dry = predict(
        tm, "sunamganj", 0, 2, 10, 3,
        river_level_ratio=0.4, soil_moisture=0.25, upstream_rain_24h=0, upstream_rain_72h=2,
    )
    wet = predict(
        tm, "sunamganj", 80, 200, 350, 140,
        river_level_ratio=1.18, river_trend_24h=0.12, soil_moisture=0.95,
        upstream_rain_24h=150, upstream_rain_72h=340, is_gauge_override=True,
    )
    assert wet.probability > dry.probability
    assert wet.level == "High"
    assert dry.level == "Low"
    assert len(wet.drivers) > 0
    assert len(wet.shelters) > 0
    assert "farmer" in wet.role_alerts


def test_unknown_district_raises(trained):
    _, tm = trained
    with pytest.raises(KeyError):
        predict(tm, "atlantis", 1, 1, 1, 1)


@pytest.mark.parametrize("rain", [(-1, 2, 3, 0), (200, 10, 5, 0), (1, 20, 10, 0), (float("nan"), 2, 3, 0)])
def test_impossible_rainfall_raises(trained, rain):
    _, tm = trained
    with pytest.raises(ValueError):
        predict(tm, "sylhet", *rain)
