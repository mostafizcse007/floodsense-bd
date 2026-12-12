"""FloodSense BD FastAPI Backend.

Run locally with:
    uvicorn api.main:app --reload --port 8000
"""

from __future__ import annotations

import asyncio
import hmac
import json
import math
import os
import sys
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Literal

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from floodsense.alerts import (
    load_subscribers,
    register_subscriber,
    unregister_subscriber,
)
from floodsense.config import DISTRICTS, REPLAY_EVENTS
from floodsense.ffwc import FFWC_STATIONS, clear_gauge_reading, load_gauge_overrides, set_gauge_reading
from floodsense.model import TrainedModel, ensure_model
from floodsense.open_meteo import fetch_all_live_hydrology
from floodsense.predictor import load_climatology, predict
from floodsense.reports import VALID_STATUSES, add_report, delete_report, list_reports, upvote_report
from floodsense.shelters import SHELTERS, allocate_relief
from floodsense.supabase_store import (
    is_supabase_enabled,
    log_forecast_snapshot,
    sb_list_alert_logs,
    sb_list_forecast_snapshots,
)
from floodsense.telegram_bot import (
    broadcast_alerts,
    get_bot_info,
    get_bot_token,
    handle_telegram_update,
    send_district_bulletin,
    send_self_test_alert,
    telegram_polling_loop,
)
from floodsense.weather_suite import (
    fetch_all_64_map_snapshot,
    fetch_location_full_package,
    load_all_64_districts,
    search_bangladesh_places,
)

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")
DATA_DIR = ROOT_DIR / "data"
GEOJSON_PATH = DATA_DIR / "bd_districts.geojson"
REPLAY_PATH = DATA_DIR / "replay_snapshots.json"
DEM_GRID_PATH = DATA_DIR / "dem_flood_grid.json"
DHAKA = timezone(timedelta(hours=6))


@asynccontextmanager
async def lifespan(_: FastAPI):
    poller = None
    if get_bot_token() and not os.getenv("PYTEST_CURRENT_TEST") and not os.getenv("VERCEL"):
        poller = asyncio.create_task(telegram_polling_loop(model=get_model()))
    try:
        yield
    finally:
        if poller:
            poller.cancel()


app = FastAPI(
    title="FloodSense BD API",
    version="2.0.0",
    description="Real-time 64-district Bangladesh weather, winter, flood forecasting, and Telegram alert bot.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_model() -> TrainedModel:
    return ensure_model()


@lru_cache(maxsize=1)
def get_geojson() -> dict:
    if not GEOJSON_PATH.exists():
        raise FileNotFoundError(f"GeoJSON not found at {GEOJSON_PATH}")
    gj = json.loads(GEOJSON_PATH.read_text(encoding="utf-8"))
    all_64 = {d["shape_name"].lower(): d for d in load_all_64_districts()}
    for feat in gj.get("features", []):
        props = feat.setdefault("properties", {})
        sname = str(props.get("shapeName", "")).lower()
        d = all_64.get(sname)
        props["district_key"] = d["key"] if d else None
        props["name_bn"] = d["name_bn"] if d else None
        props["monitored"] = bool(d and d.get("is_primary_basin"))
    return gj


@lru_cache(maxsize=1)
def get_replay_snapshots() -> dict:
    if not REPLAY_PATH.exists():
        return {}
    return json.loads(REPLAY_PATH.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def get_dem_grid() -> dict:
    if not DEM_GRID_PATH.exists():
        return {"summary": {}, "points": []}
    return json.loads(DEM_GRID_PATH.read_text(encoding="utf-8"))


# ---- Pydantic schemas -----------------------------------------------------------------


class SimulateRequest(BaseModel):
    district: str
    rain_24h: float = Field(ge=0, le=1000)
    rain_72h: float = Field(ge=0, le=2000)
    rain_7d: float = Field(ge=0, le=3500)
    upstream_rain_24h: float = Field(default=0.0, ge=0, le=1500)
    upstream_rain_72h: float = Field(default=0.0, ge=0, le=3000)
    forecast_rain_48h: float = Field(ge=0, le=1500)
    river_level_ratio: float | None = Field(default=None, ge=0, le=3.0)
    river_trend_24h: float = Field(default=0.0, ge=-1.0, le=1.5)
    soil_moisture: float = Field(default=0.5, ge=0.0, le=1.0)


class WhatIfSimulateRequest(BaseModel):
    district: str
    shock_mm: float = Field(ge=0, le=300)
    base_rain_24h: float = Field(default=10.0, ge=0, le=1000)
    base_rain_72h: float = Field(default=25.0, ge=0, le=2000)
    base_rain_7d: float = Field(default=45.0, ge=0, le=3500)
    base_upstream_24h: float = Field(default=15.0, ge=0, le=1500)
    base_upstream_72h: float = Field(default=35.0, ge=0, le=3000)
    base_forecast_48h: float = Field(default=20.0, ge=0, le=1500)
    base_discharge_ratio: float = Field(default=0.35, ge=0, le=3.0)
    base_discharge_trend: float = Field(default=0.0, ge=-1.0, le=1.5)
    base_soil_moisture: float = Field(default=0.55, ge=0.0, le=1.0)


class ReportCreateRequest(BaseModel):
    district: str
    location_name: str
    status: Literal[
        "water_rising",
        "road_blocked",
        "embankment_risk",
        "shelter_needed",
        "heavy_rain",
        "dense_fog",
        "crop_stress",
        "safe",
    ]
    water_depth_cm: int = Field(ge=0, le=1000)
    reporter_name: str = "Field Reporter"
    note: str = ""
    lat: float | None = None
    lon: float | None = None


class ReliefAllocateRequest(BaseModel):
    total_boats: int = Field(default=120, ge=1, le=5000)
    total_food_packs: int = Field(default=15000, ge=100, le=500000)
    total_medical_kits: int = Field(default=800, ge=10, le=50000)
    replay_event: str | None = None
    replay_date: str | None = None


class TelegramSubscribeRequest(BaseModel):
    chat_id: str = Field(min_length=2, max_length=64)
    district: str
    role: Literal["household", "farmer", "ngo_responder"] = "farmer"
    name: str | None = None


class TelegramDispatchRequest(BaseModel):
    chat_id: str = Field(min_length=2, max_length=64)
    district: str
    role: Literal["household", "farmer", "ngo_responder"] = "farmer"


class TelegramBroadcastRequest(BaseModel):
    trigger_mode: Literal["alerts_only", "all"] = "alerts_only"


class TelegramTestSelfRequest(BaseModel):
    district: str
    token: str | None = Field(default=None, max_length=256)


class FFWCIngestRequest(BaseModel):
    district: str
    water_level_mpwd: float = Field(ge=-5.0, le=100.0)
    change_24h_m: float = Field(default=0.0, ge=-10.0, le=10.0)
    source: str = "BWDB/FFWC Operator Bulletin"


# ---- Helpers & Security ---------------------------------------------------------------

_RATE_LIMIT_WINDOW_SEC = 60.0
_RATE_LIMIT_MAX_CALLS = 5
_TEST_SELF_HITS: dict[str, deque[float]] = defaultdict(deque)


def require_admin(x_admin_key: str | None = Header(default=None, alias="X-Admin-Key")) -> None:
    """Verify constant-time X-Admin-Key header for privileged Telegram management endpoints."""
    expected = os.getenv("ADMIN_API_KEY", "").strip()
    provided = (x_admin_key or "").strip()
    if not expected or not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Unauthorized: valid X-Admin-Key required")


def _enforce_test_self_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    key = forwarded or client_ip
    now = time.monotonic()
    bucket = _TEST_SELF_HITS[key]
    while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW_SEC:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_CALLS:
        raise HTTPException(status_code=429, detail="Too many test-alert requests; wait a minute.")
    bucket.append(now)


def _build_live_payload(force_refresh: bool = False) -> dict:
    tm = get_model()
    clim = load_climatology()
    live_map = fetch_all_live_hydrology(climatology=clim, force_refresh=force_refresh)
    ffwc_overrides = load_gauge_overrides()

    district_cards = []
    for key, d in DISTRICTS.items():
        h = live_map[key]
        w = h.weather
        danger_m3s = float(clim.get(key, {}).get("danger_threshold_m3s", d.danger_discharge_m3s))
        ffwc = ffwc_overrides.get(key)
        eff_ratio = float(ffwc["gauge_ratio"]) if ffwc else h.discharge_ratio
        eff_trend = float(ffwc["gauge_trend_ratio"]) if ffwc else h.discharge_trend_24h

        pred = predict(
            tm,
            key,
            rain_24h=w.rain_24h,
            rain_72h=w.rain_72h,
            rain_7d=w.rain_7d,
            forecast_rain_48h=w.forecast_rain_48h,
            river_level_ratio=eff_ratio,
            river_trend_24h=eff_trend,
            soil_moisture=w.soil_moisture,
            upstream_rain_24h=w.upstream_rain_24h,
            upstream_rain_72h=w.upstream_rain_72h,
            discharge_accel_72h=h.discharge_accel_72h,
            discharge_m3s=h.discharge_m3s,
            danger_m3s=danger_m3s,
            is_gauge_override=bool(ffwc),
        )
        district_cards.append(
            {
                "district": key,
                "name_en": d.name_en,
                "name_bn": d.name_bn,
                "shape_name": d.shape_name,
                "basin": d.basin,
                "river_name": d.river_name,
                "lat": d.lat,
                "lon": d.lon,
                "upstream_name": d.upstream_name,
                "upstream_lat": d.upstream_lat,
                "upstream_lon": d.upstream_lon,
                "elevation_m": d.elevation_m,
                "population": d.population,
                "cropland_ha": d.cropland_ha,
                "probability": pred.probability,
                "level": pred.level,
                "exposed_population": pred.exposed_population,
                "exposed_cropland_ha": pred.exposed_cropland_ha,
                "ffwc_gauge": ffwc,
                "telemetry": {
                    "rain_24h": w.rain_24h,
                    "rain_72h": w.rain_72h,
                    "rain_7d": w.rain_7d,
                    "upstream_rain_24h": w.upstream_rain_24h,
                    "upstream_rain_72h": w.upstream_rain_72h,
                    "forecast_rain_48h": w.forecast_rain_48h,
                    "discharge_m3s": h.discharge_m3s,
                    "danger_m3s": round(danger_m3s, 1),
                    "discharge_ratio": eff_ratio,
                    "discharge_trend_24h": eff_trend,
                    "soil_moisture": w.soil_moisture,
                },
                "drivers": pred.drivers,
                "role_alerts": pred.role_alerts,
                "alert_bn": pred.alert_bn,
                "alert_en": pred.alert_en,
                "shelters": pred.shelters,
                "hydrograph": h.hydrograph,
            }
        )

    district_cards.sort(key=lambda c: -c["probability"])
    summary = {
        "total_monitored": len(district_cards),
        "high_count": sum(1 for c in district_cards if c["level"] == "High"),
        "medium_count": sum(1 for c in district_cards if c["level"] == "Medium"),
        "low_count": sum(1 for c in district_cards if c["level"] == "Low"),
        "total_exposed_population": sum(c["exposed_population"] for c in district_cards),
        "total_exposed_cropland_ha": sum(c["exposed_cropland_ha"] for c in district_cards),
        "peak_upstream_district": max(
            district_cards, key=lambda c: c["telemetry"]["upstream_rain_24h"]
        )["name_en"],
        "peak_upstream_mm": max(c["telemetry"]["upstream_rain_24h"] for c in district_cards),
    }

    return {
        "mode": "live",
        "generated_at": datetime.now(DHAKA).isoformat(),
        "model_metrics": tm.metrics,
        "feature_importances": tm.importances,
        "summary": summary,
        "districts": district_cards,
    }


def _build_replay_payload(event_id: str, date_str: str | None = None) -> dict:
    snaps = get_replay_snapshots()
    if event_id not in snaps:
        raise HTTPException(status_code=404, detail=f"Replay event '{event_id}' not found")
    snap = snaps[event_id]
    meta = snap["meta"]
    rows = snap["rows"]

    valid_dates = sorted({r["date_str"] for r in rows if r["date_str"] >= meta["start_date"]})
    target_date = date_str or meta["focus_date"]
    if target_date not in valid_dates:
        target_date = valid_dates[-1]

    tm = get_model()
    clim = load_climatology()

    by_district: dict[str, list[dict]] = {}
    for r in rows:
        by_district.setdefault(r["district"], []).append(r)

    district_cards = []
    for key, d in DISTRICTS.items():
        series = sorted(by_district.get(key, []), key=lambda x: x["date_str"])
        idx = next((i for i, x in enumerate(series) if x["date_str"] == target_date), len(series) - 1)
        cur = series[idx]
        danger_m3s = float(clim.get(key, {}).get("danger_threshold_m3s", d.danger_discharge_m3s))

        pred = predict(
            tm,
            key,
            rain_24h=cur["rain_24h"],
            rain_72h=cur["rain_72h"],
            rain_7d=cur["rain_7d"],
            forecast_rain_48h=cur["forecast_rain_48h"],
            river_level_ratio=cur["discharge_ratio"],
            river_trend_24h=cur["discharge_trend_24h"],
            soil_moisture=cur["soil_moisture"],
            upstream_rain_24h=cur["upstream_rain_24h"],
            upstream_rain_72h=cur["upstream_rain_72h"],
            discharge_accel_72h=cur["discharge_accel_72h"],
            discharge_m3s=cur["discharge_m3s"],
            danger_m3s=danger_m3s,
        )

        # Build 11-day window around target_date (6 days before .. 4 days after)
        w_start = max(0, idx - 6)
        w_end = min(len(series), idx + 5)
        hydrograph = [
            {
                "date": item["date_str"],
                "is_forecast": item["date_str"] > target_date,
                "discharge_m3s": round(item["discharge_m3s"], 1),
                "discharge_mean_m3s": round(item["discharge_m3s"], 1),
                "discharge_max_m3s": round(item["discharge_m3s"] * 1.06, 1),
                "danger_threshold_m3s": round(danger_m3s, 1),
                "rain_mm": round(item["rain_24h"], 1),
                "upstream_rain_mm": round(item["upstream_rain_24h"], 1),
            }
            for item in series[w_start:w_end]
        ]

        district_cards.append(
            {
                "district": key,
                "name_en": d.name_en,
                "name_bn": d.name_bn,
                "shape_name": d.shape_name,
                "basin": d.basin,
                "river_name": d.river_name,
                "lat": d.lat,
                "lon": d.lon,
                "upstream_name": d.upstream_name,
                "upstream_lat": d.upstream_lat,
                "upstream_lon": d.upstream_lon,
                "elevation_m": d.elevation_m,
                "population": d.population,
                "cropland_ha": d.cropland_ha,
                "probability": pred.probability,
                "level": pred.level,
                "exposed_population": pred.exposed_population,
                "exposed_cropland_ha": pred.exposed_cropland_ha,
                "telemetry": {
                    "rain_24h": round(cur["rain_24h"], 1),
                    "rain_72h": round(cur["rain_72h"], 1),
                    "rain_7d": round(cur["rain_7d"], 1),
                    "upstream_rain_24h": round(cur["upstream_rain_24h"], 1),
                    "upstream_rain_72h": round(cur["upstream_rain_72h"], 1),
                    "forecast_rain_48h": round(cur["forecast_rain_48h"], 1),
                    "discharge_m3s": round(cur["discharge_m3s"], 1),
                    "danger_m3s": round(danger_m3s, 1),
                    "discharge_ratio": round(cur["discharge_ratio"], 3),
                    "discharge_trend_24h": round(cur["discharge_trend_24h"], 3),
                    "soil_moisture": round(cur["soil_moisture"], 3),
                },
                "drivers": pred.drivers,
                "role_alerts": pred.role_alerts,
                "alert_bn": pred.alert_bn,
                "alert_en": pred.alert_en,
                "shelters": pred.shelters,
                "hydrograph": hydrograph,
            }
        )

    district_cards.sort(key=lambda c: -c["probability"])
    summary = {
        "total_monitored": len(district_cards),
        "high_count": sum(1 for c in district_cards if c["level"] == "High"),
        "medium_count": sum(1 for c in district_cards if c["level"] == "Medium"),
        "low_count": sum(1 for c in district_cards if c["level"] == "Low"),
        "total_exposed_population": sum(c["exposed_population"] for c in district_cards),
        "total_exposed_cropland_ha": sum(c["exposed_cropland_ha"] for c in district_cards),
        "peak_upstream_district": max(
            district_cards, key=lambda c: c["telemetry"]["upstream_rain_24h"]
        )["name_en"],
        "peak_upstream_mm": max(c["telemetry"]["upstream_rain_24h"] for c in district_cards),
    }

    return {
        "mode": "replay",
        "event": meta,
        "active_date": target_date,
        "dates": valid_dates,
        "model_metrics": tm.metrics,
        "feature_importances": tm.importances,
        "summary": summary,
        "districts": district_cards,
    }


# ---- Routes ---------------------------------------------------------------------------


@app.get("/api/health")
def health():
    tm = get_model()
    return {
        "status": "ok",
        "service": "FloodSense BD API",
        "storage": "supabase" if is_supabase_enabled() else "local_json",
        "monitored_districts": len(DISTRICTS),
        "model_metrics": tm.metrics,
    }


@app.get("/api/geojson")
def bangladesh_geojson(response: Response):
    response.headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=604800"
    return get_geojson()


@app.get("/api/districts")
def list_districts():
    clim = load_climatology()
    return [
        {
            "key": d.key,
            "name_en": d.name_en,
            "name_bn": d.name_bn,
            "shape_name": d.shape_name,
            "basin": d.basin,
            "river_name": d.river_name,
            "lat": d.lat,
            "lon": d.lon,
            "upstream_name": d.upstream_name,
            "upstream_lat": d.upstream_lat,
            "upstream_lon": d.upstream_lon,
            "elevation_m": d.elevation_m,
            "population": d.population,
            "cropland_ha": d.cropland_ha,
            "climatology": clim.get(d.key, {}),
        }
        for d in DISTRICTS.values()
    ]


@app.get("/api/forecast/live")
def live_forecast(force_refresh: bool = Query(default=False)):
    try:
        return _build_live_payload(force_refresh=force_refresh)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Live hydrology fetch failed: {exc}") from exc


@app.post("/api/forecast/simulate")
def simulate_district(req: SimulateRequest):
    if req.district not in DISTRICTS:
        raise HTTPException(status_code=404, detail=f"Unknown district '{req.district}'")
    tm = get_model()
    try:
        pred = predict(
            tm,
            req.district,
            rain_24h=req.rain_24h,
            rain_72h=req.rain_72h,
            rain_7d=req.rain_7d,
            forecast_rain_48h=req.forecast_rain_48h,
            river_level_ratio=req.river_level_ratio,
            river_trend_24h=req.river_trend_24h,
            soil_moisture=req.soil_moisture,
            upstream_rain_24h=req.upstream_rain_24h,
            upstream_rain_72h=req.upstream_rain_72h,
            is_gauge_override=req.river_level_ratio is not None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "district": pred.district,
        "probability": pred.probability,
        "level": pred.level,
        "exposed_population": pred.exposed_population,
        "exposed_cropland_ha": pred.exposed_cropland_ha,
        "drivers": pred.drivers,
        "role_alerts": pred.role_alerts,
        "alert_bn": pred.alert_bn,
        "alert_en": pred.alert_en,
        "shelters": pred.shelters,
    }


@app.post("/api/simulate")
def simulate_what_if(req: WhatIfSimulateRequest):
    """Fast What-If upstream rainfall shock simulation across all 64 districts."""
    shock = float(req.shock_mm)
    up_24 = round(req.base_upstream_24h + shock * 0.55, 1)
    up_72 = round(req.base_upstream_72h + shock, 1)
    fc_48 = round(req.base_forecast_48h + shock * 0.45, 1)
    r_24 = round(req.base_rain_24h + shock * 0.18, 1)
    r_72 = round(req.base_rain_72h + shock * 0.40, 1)
    r_7d = round(req.base_rain_7d + shock * 0.55, 1)
    ratio = round(min(1.85, req.base_discharge_ratio + shock / 310.0), 3)
    trend = round(min(0.85, req.base_discharge_trend + shock / 380.0), 3)
    soil = round(min(0.95, req.base_soil_moisture + shock / 600.0), 3)

    if req.district in DISTRICTS:
        tm = get_model()
        pred = predict(
            tm,
            req.district,
            rain_24h=r_24,
            rain_72h=r_72,
            rain_7d=r_7d,
            forecast_rain_48h=fc_48,
            river_level_ratio=ratio,
            river_trend_24h=trend,
            soil_moisture=soil,
            upstream_rain_24h=up_24,
            upstream_rain_72h=up_72,
            is_gauge_override=True,
        )
        return {
            "district": pred.district,
            "shock_mm": shock,
            "probability": pred.probability,
            "level": pred.level,
            "discharge_ratio": ratio,
            "upstream_rain_24h": up_24,
            "forecast_rain_48h": fc_48,
            "advisory_en": pred.role_alerts["farmer"]["en"],
            "advisory_bn": pred.role_alerts["farmer"]["bn"],
            "drivers": pred.drivers,
        }

    all_64 = {d["key"]: d for d in load_all_64_districts()}
    if req.district not in all_64:
        raise HTTPException(status_code=404, detail=f"Unknown district '{req.district}'")

    d_info = all_64[req.district]
    prob = round(1.0 / (1.0 + math.exp(-(4.5 * (ratio - 0.88) + 0.012 * fc_48 - 1.2))), 3)
    level = "High" if ratio >= 1.0 or prob >= 0.55 else ("Medium" if prob >= 0.25 else "Low")
    pct = round(prob * 100)
    name_en = d_info["name_en"]
    name_bn = d_info["name_bn"]

    if level == "High":
        adv_en = f"Simulated +{int(shock)} mm upstream surge pushes {name_en} to high flood risk ({pct}%) — harvest ripe paddy and move livestock to high ground."
        adv_bn = f"সিমুলেশন (+{int(shock)} মি.মি. উজান বৃষ্টি): {name_bn}-এ বন্যার ঝুঁকি উচ্চ ({pct}%) — পাকা ধান কেটে নিরাপদ উঁচু স্থানে নিন।"
    elif level == "Medium":
        adv_en = f"Simulated +{int(shock)} mm upstream rain raises {name_en} to medium flood watch ({pct}%) — prepare drainage and shelter routes."
        adv_bn = f"সিমুলেশন (+{int(shock)} মি.মি. উজান বৃষ্টি): {name_bn}-এ মাঝারি ঝুঁকি ({pct}%) — মাঠের নালা ও আশ্রয়কেন্দ্রের পথ প্রস্তুত রাখুন।"
    else:
        adv_en = f"Simulated +{int(shock)} mm upstream rain keeps {name_en} at low flood risk ({pct}%)."
        adv_bn = f"সিমুলেশন (+{int(shock)} মি.মি. উজান বৃষ্টি): {name_bn}-এ ঝুঁকি এখনো কম ({pct}%)।"

    return {
        "district": req.district,
        "shock_mm": shock,
        "probability": prob,
        "level": level,
        "discharge_ratio": ratio,
        "upstream_rain_24h": up_24,
        "forecast_rain_48h": fc_48,
        "advisory_en": adv_en,
        "advisory_bn": adv_bn,
        "drivers": [],
    }


@app.get("/api/replay")
def list_replay_events():
    return list(REPLAY_EVENTS.values())


@app.get("/api/replay/{event_id}")
def get_replay_event(event_id: str, date: str | None = Query(default=None)):
    return _build_replay_payload(event_id, date_str=date)


@app.get("/api/shelters")
def get_shelters(response: Response, district: str | None = Query(default=None)):
    response.headers["Cache-Control"] = "public, max-age=3600, stale-while-revalidate=86400"
    items = [s for s in SHELTERS if district is None or s.district == district]
    return [
        {
            "id": s.id,
            "district": s.district,
            "name_en": s.name_en,
            "name_bn": s.name_bn,
            "kind": s.kind,
            "lat": s.lat,
            "lon": s.lon,
            "elevation_m": s.elevation_m,
            "capacity_people": s.capacity_people,
            "has_medical": s.has_medical,
            "has_boat_dock": s.has_boat_dock,
        }
        for s in items
    ]


@app.post("/api/relief/allocate")
def optimize_relief(req: ReliefAllocateRequest):
    if req.replay_event:
        payload = _build_replay_payload(req.replay_event, date_str=req.replay_date)
    else:
        payload = _build_live_payload(force_refresh=False)

    risks = [
        {
            "district": c["district"],
            "name_en": c["name_en"],
            "name_bn": c["name_bn"],
            "level": c["level"],
            "probability": c["probability"],
            "exposed_population": c["exposed_population"],
            "discharge_trend_24h": c["telemetry"]["discharge_trend_24h"],
        }
        for c in payload["districts"]
    ]
    allocations = allocate_relief(
        risks,
        total_boats=req.total_boats,
        total_food_packs=req.total_food_packs,
        total_medical_kits=req.total_medical_kits,
    )
    return {
        "source_mode": payload["mode"],
        "totals": {
            "boats": req.total_boats,
            "food_packs": req.total_food_packs,
            "medical_kits": req.total_medical_kits,
        },
        "allocations": allocations,
    }


@app.get("/api/reports")
def get_reports(district: str | None = Query(default=None)):
    return {"statuses": VALID_STATUSES, "reports": list_reports(district=district)}


@app.post("/api/reports")
def create_report(req: ReportCreateRequest):
    try:
        return add_report(
            district=req.district,
            location_name=req.location_name,
            status=req.status,
            water_depth_cm=req.water_depth_cm,
            reporter_name=req.reporter_name,
            note=req.note,
            lat=req.lat,
            lon=req.lon,
        )
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/reports/{report_id}/upvote")
def verify_or_upvote_report(report_id: str):
    try:
        return upvote_report(report_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.delete("/api/reports/{report_id}")
def remove_report(report_id: str):
    try:
        delete_report(report_id)
        return {"deleted": report_id}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/telegram/status")
def get_telegram_status():
    info = get_bot_info()
    subs = load_subscribers()
    return {
        **info,
        "storage": "supabase" if is_supabase_enabled() else "local_json",
        "subscriber_count": len(subs),
    }


@app.get("/api/telegram/subscribers")
def get_telegram_subscribers_count():
    """Public aggregate count only; never returns subscriber names or chat IDs."""
    return {"subscriber_count": len(load_subscribers())}


@app.get("/api/telegram/admin/subscribers", dependencies=[Depends(require_admin)])
def get_telegram_subscribers_admin():
    return {"subscribers": load_subscribers()}


@app.post("/api/telegram/subscribe", dependencies=[Depends(require_admin)])
def subscribe_telegram(req: TelegramSubscribeRequest):
    all_64 = {d["key"] for d in load_all_64_districts()}
    if req.district not in all_64:
        raise HTTPException(status_code=404, detail=f"Unknown district '{req.district}'")
    return register_subscriber(req.chat_id, req.district, req.role, name=req.name)


@app.delete("/api/telegram/subscribers/{subscriber_id}", dependencies=[Depends(require_admin)])
@app.delete("/api/telegram/subscribe/{subscriber_id}", dependencies=[Depends(require_admin)])
def unsubscribe_telegram(subscriber_id: str):
    removed = unregister_subscriber(subscriber_id)
    if not removed:
        raise HTTPException(status_code=404, detail=f"Subscriber '{subscriber_id}' not found")
    return {"unsubscribed": subscriber_id}


@app.post("/api/telegram/dispatch", dependencies=[Depends(require_admin)])
async def send_telegram(req: TelegramDispatchRequest):
    all_64 = {d["key"] for d in load_all_64_districts()}
    if req.district not in all_64:
        raise HTTPException(status_code=404, detail=f"Unknown district '{req.district}'")
    return await send_district_bulletin(
        req.chat_id,
        req.district,
        model=get_model(),
    )


@app.post("/api/telegram/test-self")
async def test_self_telegram(req: TelegramTestSelfRequest, request: Request):
    """Rate-limited public self-test endpoint sending only to a verified link token owner or returning a preview."""
    _enforce_test_self_rate_limit(request)
    try:
        return await send_self_test_alert(
            district_key=req.district,
            model=get_model(),
            token=req.token,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/telegram/broadcast", dependencies=[Depends(require_admin)])
async def run_telegram_broadcast(req: TelegramBroadcastRequest):
    return await broadcast_alerts(
        model=get_model(),
        trigger_mode=req.trigger_mode,
    )


@app.post("/api/telegram/send-daily", dependencies=[Depends(require_admin)])
async def send_daily_telegram_broadcast():
    return await broadcast_alerts(
        model=get_model(),
        trigger_mode="all",
    )


@app.post("/api/telegram/webhook")
async def telegram_webhook(update: dict):
    return await handle_telegram_update(update, model=get_model())


@app.get("/api/dem-grid")
def dem_flood_grid(response: Response):
    response.headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=604800"
    return get_dem_grid()


@app.get("/api/ffwc/stations")
def ffwc_stations():
    overrides = load_gauge_overrides()
    return [
        {
            "station_id": s.station_id,
            "district": s.district,
            "station_name": s.station_name,
            "river": s.river,
            "danger_level_mpwd": s.danger_level_mpwd,
            "lat": s.lat,
            "lon": s.lon,
            "active_reading": overrides.get(s.district),
        }
        for s in FFWC_STATIONS.values()
    ]


@app.post("/api/ffwc/ingest")
def ffwc_ingest(req: FFWCIngestRequest):
    try:
        return set_gauge_reading(
            district=req.district,
            water_level_mpwd=req.water_level_mpwd,
            change_24h_m=req.change_24h_m,
            source=req.source,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.delete("/api/ffwc/ingest/{district}")
def ffwc_clear(district: str):
    clear_gauge_reading(district)
    return {"cleared": district}


@app.get("/api/bd/districts")
def bd_all_64_districts():
    return load_all_64_districts()


@app.get("/api/bd/snapshot")
def bd_all_64_snapshot(force_refresh: bool = Query(default=False)):
    try:
        return {"districts": list(fetch_all_64_map_snapshot(force_refresh=force_refresh).values())}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"64-district snapshot failed: {exc}") from exc


@app.get("/api/bd/search")
def bd_search_places(q: str = Query(default=""), limit: int = Query(default=10, ge=1, le=20)):
    return {"results": search_bangladesh_places(q, limit=limit)}


@app.get("/api/bd/location")
def bd_location_package(
    lat: float = Query(ge=20.0, le=27.5),
    lon: float = Query(ge=87.5, le=93.5),
    name_en: str | None = Query(default=None),
    name_bn: str | None = Query(default=None),
):
    try:
        pkg = fetch_location_full_package(
            lat=lat,
            lon=lon,
            name_en=name_en,
            name_bn=name_bn,
            model=get_model(),
        )
        log_forecast_snapshot(
            district=pkg["location"]["nearest_district"],
            flood_probability=pkg["flood"]["probability"],
            flood_level=pkg["flood"]["level"],
            discharge_m3s=pkg["flood"]["discharge_m3s"],
            rain_24h_mm=pkg["flood"]["rain_24h"],
            temp_c=pkg["current"]["temp_c"],
            source="location_api",
        )
        return pkg
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Location weather/flood fetch failed: {exc}") from exc


@app.get("/api/analytics/history")
def analytics_history(district: str | None = Query(default=None), limit: int = Query(default=50, ge=1, le=200)):
    return {
        "storage": "supabase" if is_supabase_enabled() else "local_json",
        "alert_logs": sb_list_alert_logs(limit=limit),
        "forecast_snapshots": sb_list_forecast_snapshots(district=district, limit=limit),
    }
