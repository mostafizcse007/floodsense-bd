"""Feature definitions shared by 26-year historical training, live inference, and replay."""

from __future__ import annotations

from typing import Sequence

import numpy as np
import pandas as pd

FEATURES = [
    "rain_24h",             # mm, district rainfall in last 24 h
    "rain_72h",             # mm, district rainfall in last 72 h
    "rain_7d",              # mm, district rainfall in last 7 days
    "upstream_rain_24h",    # mm, cross-border / upstream catchment rainfall in last 24 h
    "upstream_rain_72h",    # mm, cross-border / upstream catchment rainfall in last 72 h
    "forecast_rain_48h",    # mm, NWP forecast rainfall over next 48 h (local + upstream weighted)
    "discharge_ratio",      # river discharge / district danger threshold (1.0 = danger level)
    "discharge_trend_24h",  # 24 h change in discharge_ratio
    "discharge_accel_72h",  # 72 h change in discharge_ratio
    "soil_moisture",        # 0-1 normalized saturation from ERA5 / Open-Meteo volumetric soil moisture
    "elevation_m",          # static: district mean elevation (m)
]

FEATURE_LABELS = {
    "rain_24h": "Local Rain (24h)",
    "rain_72h": "Local Rain (72h)",
    "rain_7d": "7-Day Soil Priming Rain",
    "upstream_rain_24h": "Upstream Basin Rain (24h)",
    "upstream_rain_72h": "Upstream Basin Rain (72h)",
    "forecast_rain_48h": "48h Forecast Rain",
    "discharge_ratio": "River Discharge Level",
    "discharge_trend_24h": "24h Surge Momentum",
    "discharge_accel_72h": "72h Surge Acceleration",
    "soil_moisture": "Soil Saturation",
    "elevation_m": "Lowland Elevation",
}

TARGET = "flood_next_48h"


def normalize_soil_moisture(volumetric_sm: float | Sequence[float]) -> float | np.ndarray:
    """Convert volumetric soil moisture (m3/m3, typically 0.10-0.45) into 0-1 saturation."""
    arr = np.asarray(volumetric_sm, dtype=float)
    scaled = np.clip((arr - 0.10) / 0.35, 0.05, 1.0)
    return float(scaled) if np.ndim(arr) == 0 else scaled


def estimate_soil_moisture(daily_rain: Sequence[float]) -> float:
    """Fallback soil wetness proxy (0-1) from daily rainfall history if volumetric SM is unavailable."""
    series = pd.Series(list(daily_rain), dtype=float)
    if series.empty:
        return 0.3
    smoothed = float(series.ewm(span=10).mean().iloc[-1])
    return float(np.clip(0.2 + 0.05 * smoothed, 0.1, 1.0))


def estimate_river_ratio(rain_7d: float) -> float:
    """Fallback ratio when neither GloFAS nor FFWC gauge is available."""
    return float(np.clip(0.45 + 0.0025 * rain_7d, 0.1, 1.6))


def validate_frame(df: pd.DataFrame, with_target: bool = False) -> None:
    """Raise ValueError if required columns are missing."""
    required = list(FEATURES) + ([TARGET] if with_target else [])
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")
