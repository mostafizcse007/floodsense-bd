"""Live & replay weather, upstream cross-border catchment rain, and GloFAS river discharge."""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import numpy as np
import requests

from .config import DISTRICTS
from .features import estimate_soil_moisture, normalize_soil_moisture

FORECAST_API_URL = "https://api.open-meteo.com/v1/forecast"
FLOOD_API_URL = "https://flood-api.open-meteo.com/v1/flood"
DHAKA = timezone(timedelta(hours=6))

# Simple in-memory TTL cache so rapid UI refreshes do not hammer Open-Meteo.
_LIVE_CACHE: dict[str, tuple[float, object]] = {}
CACHE_TTL_SECONDS = 900  # 15 minutes


@dataclass(frozen=True)
class WeatherInputs:
    rain_24h: float
    rain_72h: float
    rain_7d: float
    forecast_rain_48h: float
    soil_moisture: float
    upstream_rain_24h: float = 0.0
    upstream_rain_72h: float = 0.0


@dataclass(frozen=True)
class LiveDistrictHydrology:
    district: str
    weather: WeatherInputs
    discharge_m3s: float
    discharge_ratio: float
    discharge_trend_24h: float
    discharge_accel_72h: float
    hydrograph: list[dict]  # Daily observed + forecast time series (date, discharge, mean, max, rain_mm, upstream_rain_mm)


def summarize_hourly(
    precip: list[float | None],
    now_index: int,
    soil_hourly: list[float | None] | None = None,
    upstream_precip: list[float | None] | None = None,
) -> WeatherInputs:
    """Aggregate hourly district + upstream precipitation (mm) and soil moisture around now_index."""
    p = np.array([0.0 if v is None else float(v) for v in precip])
    past = p[: now_index + 1]
    future = p[now_index + 1 : now_index + 49]

    def last(series: np.ndarray, hours: int) -> float:
        return float(series[-hours:].sum())

    if upstream_precip is not None:
        up = np.array([0.0 if v is None else float(v) for v in upstream_precip])
        up_past = up[: now_index + 1]
        up_future = up[now_index + 1 : now_index + 49]
        up_24 = last(up_past, 24)
        up_72 = last(up_past, 72)
        up_f48 = float(up_future.sum())
    else:
        up_24, up_72, up_f48 = 0.0, 0.0, 0.0

    if soil_hourly is not None and len(soil_hourly) > now_index and soil_hourly[now_index] is not None:
        soil = float(normalize_soil_moisture(float(soil_hourly[now_index])))
    else:
        n_days = len(past) // 24
        daily = past[len(past) - n_days * 24 :].reshape(n_days, 24).sum(axis=1) if n_days else np.array([])
        soil = estimate_soil_moisture(daily.tolist())

    return WeatherInputs(
        rain_24h=round(last(past, 24), 1),
        rain_72h=round(last(past, 72), 1),
        rain_7d=round(last(past, 168), 1),
        forecast_rain_48h=round(float(future.sum()) + 0.5 * up_f48, 1),
        soil_moisture=round(soil, 3),
        upstream_rain_24h=round(up_24, 1),
        upstream_rain_72h=round(up_72, 1),
    )


def fetch_weather(district_key: str, timeout: float = 10.0, now: datetime | None = None) -> WeatherInputs:
    """Fetch 7 past days + 3 forecast days of hourly rain for one district (single-district helper)."""
    d = DISTRICTS[district_key]
    resp = requests.get(
        FORECAST_API_URL,
        params={
            "latitude": f"{d.lat},{d.upstream_lat}",
            "longitude": f"{d.lon},{d.upstream_lon}",
            "hourly": "precipitation,soil_moisture_0_to_7cm",
            "past_days": 7,
            "forecast_days": 3,
            "timezone": "Asia/Dhaka",
        },
        timeout=timeout,
    )
    resp.raise_for_status()
    payload = resp.json()
    if isinstance(payload, list):
        dist_p, up_p = payload[0], payload[1]
    else:
        dist_p, up_p = payload, None

    times = dist_p["hourly"]["time"]
    precip = dist_p["hourly"]["precipitation"]
    soil = dist_p["hourly"].get("soil_moisture_0_to_7cm")
    up_precip = up_p["hourly"]["precipitation"] if up_p else None

    now = now.astimezone(DHAKA) if now else datetime.now(DHAKA)
    stamp = now.strftime("%Y-%m-%dT%H:00")
    past_count = sum(t <= stamp for t in times)
    if past_count == 0 or len(times) - past_count < 48:
        raise ValueError("Weather data does not cover the current time and the next 48 hours")
    return summarize_hourly(precip, past_count - 1, soil_hourly=soil, upstream_precip=up_precip)


def fetch_all_live_hydrology(
    climatology: dict[str, dict] | None = None,
    timeout: float = 20.0,
    force_refresh: bool = False,
) -> dict[str, LiveDistrictHydrology]:
    """Batch-fetch live weather, upstream rain, soil moisture, and GloFAS river discharge for all 14 districts."""
    cache_key = "all_live_hydrology"
    if not force_refresh and cache_key in _LIVE_CACHE:
        ts, cached = _LIVE_CACHE[cache_key]
        if time.time() - ts < CACHE_TTL_SECONDS:
            return cached  # type: ignore[return-value]

    districts = list(DISTRICTS.values())
    n = len(districts)
    all_lats = ",".join(
        [f"{d.lat:.4f}" for d in districts] + [f"{d.upstream_lat:.4f}" for d in districts]
    )
    all_lons = ",".join(
        [f"{d.lon:.4f}" for d in districts] + [f"{d.upstream_lon:.4f}" for d in districts]
    )

    weather_resp = requests.get(
        FORECAST_API_URL,
        params={
            "latitude": all_lats,
            "longitude": all_lons,
            "hourly": "precipitation,soil_moisture_0_to_7cm",
            "past_days": 7,
            "forecast_days": 4,
            "timezone": "Asia/Dhaka",
        },
        timeout=timeout,
    )
    weather_resp.raise_for_status()
    w_list = weather_resp.json()

    flood_lats = ",".join(f"{d.gauge_lat:.4f}" for d in districts)
    flood_lons = ",".join(f"{d.gauge_lon:.4f}" for d in districts)
    flood_resp = requests.get(
        FLOOD_API_URL,
        params={
            "latitude": flood_lats,
            "longitude": flood_lons,
            "daily": "river_discharge,river_discharge_mean,river_discharge_max",
            "past_days": 7,
            "forecast_days": 4,
        },
        timeout=timeout,
    )
    flood_resp.raise_for_status()
    f_list = flood_resp.json()

    now = datetime.now(DHAKA)
    stamp = now.strftime("%Y-%m-%dT%H:00")
    today_str = now.strftime("%Y-%m-%d")

    results: dict[str, LiveDistrictHydrology] = {}
    for i, d in enumerate(districts):
        dw = w_list[i]["hourly"]
        uw = w_list[n + i]["hourly"]
        fl = f_list[i]["daily"]

        times = dw["time"]
        past_count = sum(t <= stamp for t in times)
        now_idx = max(0, min(len(times) - 49, past_count - 1))

        weather = summarize_hourly(
            dw["precipitation"],
            now_idx,
            soil_hourly=dw.get("soil_moisture_0_to_7cm"),
            upstream_precip=uw["precipitation"],
        )

        # Build aligned daily hydrograph (past 7d + next 4d)
        daily_rain_map: dict[str, float] = {}
        daily_up_map: dict[str, float] = {}
        for t_str, dp, up in zip(times, dw["precipitation"], uw["precipitation"]):
            day = t_str[:10]
            daily_rain_map[day] = daily_rain_map.get(day, 0.0) + (0.0 if dp is None else float(dp))
            daily_up_map[day] = daily_up_map.get(day, 0.0) + (0.0 if up is None else float(up))

        f_dates = fl["time"]
        q_vals = [0.0 if v is None else float(v) for v in fl["river_discharge"]]
        q_mean = [0.0 if v is None else float(v) for v in fl.get("river_discharge_mean", q_vals)]
        q_max = [0.0 if v is None else float(v) for v in fl.get("river_discharge_max", q_vals)]

        danger = (
            float(climatology[d.key]["danger_threshold_m3s"])
            if climatology and d.key in climatology
            else d.danger_discharge_m3s
        )
        danger = max(danger, 1.0)

        # Find today's index in flood daily series
        today_idx = next((idx for idx, dt in enumerate(f_dates) if dt >= today_str), len(f_dates) - 4)
        today_idx = max(3, min(len(q_vals) - 1, today_idx))

        q_today = q_vals[today_idx]
        q_yest = q_vals[max(0, today_idx - 1)]
        q_3d = q_vals[max(0, today_idx - 3)]

        ratio = q_today / danger
        trend_24h = (q_today - q_yest) / danger
        accel_72h = (q_today - q_3d) / danger

        hydrograph = []
        for idx, dt in enumerate(f_dates):
            hydrograph.append(
                {
                    "date": dt,
                    "is_forecast": dt > today_str,
                    "discharge_m3s": round(q_vals[idx], 1),
                    "discharge_mean_m3s": round(q_mean[idx], 1),
                    "discharge_max_m3s": round(q_max[idx], 1),
                    "danger_threshold_m3s": round(danger, 1),
                    "rain_mm": round(daily_rain_map.get(dt, 0.0), 1),
                    "upstream_rain_mm": round(daily_up_map.get(dt, 0.0), 1),
                }
            )

        results[d.key] = LiveDistrictHydrology(
            district=d.key,
            weather=weather,
            discharge_m3s=round(q_today, 1),
            discharge_ratio=round(ratio, 3),
            discharge_trend_24h=round(trend_24h, 3),
            discharge_accel_72h=round(accel_72h, 3),
            hydrograph=hydrograph,
        )

    _LIVE_CACHE[cache_key] = (time.time(), results)
    return results
