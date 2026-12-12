"""High-level inference API combining real hydrological ML, explainability, shelters, and role alerts."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from .alerts import build_alert_bn, build_alert_en, build_role_alerts
from .config import DISTRICTS, HORIZON_HOURS
from .features import FEATURES, estimate_river_ratio
from .model import TrainedModel, explain_prediction
from .risk import Impact, impact_assessment, risk_level
from .shelters import nearest_shelters

CLIMATOLOGY_PATH = Path(__file__).resolve().parents[2] / "data" / "district_climatology.json"


def load_climatology() -> dict[str, dict]:
    if CLIMATOLOGY_PATH.exists():
        return json.loads(CLIMATOLOGY_PATH.read_text(encoding="utf-8"))
    return {}


def validate_inputs(
    rain_24h: float,
    rain_72h: float,
    rain_7d: float,
    forecast_rain_48h: float,
    river_level_ratio: float | None = None,
    river_trend_24h: float = 0.0,
    soil_moisture: float = 0.5,
    upstream_rain_24h: float = 0.0,
    upstream_rain_72h: float = 0.0,
) -> None:
    """Raise ValueError for impossible inputs."""
    values = [
        rain_24h, rain_72h, rain_7d, forecast_rain_48h,
        river_trend_24h, soil_moisture, upstream_rain_24h, upstream_rain_72h,
    ]
    if river_level_ratio is not None:
        values.append(river_level_ratio)
    if not all(math.isfinite(v) for v in values):
        raise ValueError("All inputs must be finite numbers")
    if min(rain_24h, rain_72h, rain_7d, forecast_rain_48h, upstream_rain_24h, upstream_rain_72h) < 0:
        raise ValueError("Rainfall cannot be negative")
    tol = 1e-6
    if rain_24h > rain_72h + tol or rain_72h > rain_7d + tol:
        raise ValueError("Rainfall totals must satisfy: 24 h <= 72 h <= 7 days")
    if not 0.0 <= soil_moisture <= 1.0:
        raise ValueError("soil_moisture must be between 0 and 1")
    if river_level_ratio is not None and river_level_ratio < 0:
        raise ValueError("river_level_ratio cannot be negative")


@dataclass(frozen=True)
class Prediction:
    district: str
    probability: float
    level: str
    exposed_population: int
    exposed_cropland_ha: int
    alert_bn: str
    alert_en: str
    drivers: list[dict]
    role_alerts: dict[str, dict[str, str]]
    shelters: list[dict]


def predict(
    model: TrainedModel,
    district_key: str,
    rain_24h: float,
    rain_72h: float,
    rain_7d: float,
    forecast_rain_48h: float,
    river_level_ratio: float | None = None,
    river_trend_24h: float = 0.0,
    soil_moisture: float = 0.5,
    upstream_rain_24h: float = 0.0,
    upstream_rain_72h: float = 0.0,
    discharge_accel_72h: float | None = None,
    discharge_m3s: float | None = None,
    danger_m3s: float | None = None,
    is_gauge_override: bool = False,
) -> Prediction:
    if district_key not in DISTRICTS:
        raise KeyError(f"Unknown district '{district_key}'. Choose from: {', '.join(DISTRICTS)}")
    validate_inputs(
        rain_24h, rain_72h, rain_7d, forecast_rain_48h,
        river_level_ratio, river_trend_24h, soil_moisture,
        upstream_rain_24h, upstream_rain_72h,
    )
    d = DISTRICTS[district_key]
    clim = load_climatology().get(district_key, {})
    danger_ref = float(danger_m3s or clim.get("danger_threshold_m3s") or d.danger_discharge_m3s)

    # Safety rule: an explicit gauge or GloFAS discharge already at/above danger level forces High.
    explicit_reading = river_level_ratio is not None
    at_danger_level = explicit_reading and river_level_ratio >= 1.0 and (is_gauge_override or discharge_m3s is not None)
    if river_level_ratio is None:
        river_level_ratio = estimate_river_ratio(rain_7d)

    q_m3s = float(discharge_m3s) if discharge_m3s is not None else round(river_level_ratio * danger_ref, 1)
    accel = float(discharge_accel_72h) if discharge_accel_72h is not None else round(river_trend_24h * 1.8, 3)

    row_dict = {
        "rain_24h": float(rain_24h),
        "rain_72h": float(rain_72h),
        "rain_7d": float(rain_7d),
        "upstream_rain_24h": float(upstream_rain_24h),
        "upstream_rain_72h": float(upstream_rain_72h),
        "forecast_rain_48h": float(forecast_rain_48h),
        "discharge_ratio": float(river_level_ratio),
        "discharge_trend_24h": float(river_trend_24h),
        "discharge_accel_72h": float(accel),
        "soil_moisture": float(soil_moisture),
        "elevation_m": float(d.elevation_m),
    }
    row_df = pd.DataFrame([row_dict])[FEATURES]
    prob = float(model.estimator.predict_proba(row_df)[0, 1])
    level = "High" if at_danger_level else risk_level(prob)
    if at_danger_level:
        prob = max(prob, 0.78)

    impact = Impact(0, 0) if level == "Low" else impact_assessment(district_key, prob)
    drivers = explain_prediction(model, row_dict)
    sh_list = nearest_shelters(district_key, limit=3)
    top_sh = sh_list[0] if sh_list else None
    role_alerts = build_role_alerts(
        district_key=district_key,
        level=level,
        probability=prob,
        discharge_m3s=q_m3s,
        danger_m3s=danger_ref,
        upstream_rain_24h=upstream_rain_24h,
        shelter_name_bn=top_sh["name_bn"] if top_sh else None,
        shelter_name_en=top_sh["name_en"] if top_sh else None,
        shelter_dist_km=top_sh["distance_km"] if top_sh else None,
    )

    return Prediction(
        district=district_key,
        probability=round(prob, 4),
        level=level,
        exposed_population=impact.exposed_population,
        exposed_cropland_ha=impact.exposed_cropland_ha,
        alert_bn=build_alert_bn(district_key, level, HORIZON_HOURS),
        alert_en=build_alert_en(district_key, level, HORIZON_HOURS),
        drivers=drivers,
        role_alerts=role_alerts,
        shelters=sh_list,
    )
