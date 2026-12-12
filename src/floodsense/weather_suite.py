"""Nationwide 64-district + any-location Weather, Winter/Fog, Crop-Spray, Air Quality, and Flood engine."""

from __future__ import annotations

import json
import math
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

import numpy as np
import requests

from .advisories import compute_unified_advisories
from .alerts import to_bangla_digits
from .config import DISTRICTS
from .features import normalize_soil_moisture
from .model import TrainedModel
from .predictor import predict
from .shelters import SHELTERS, _haversine_km

ROOT_DIR = Path(__file__).resolve().parents[2]
ALL_64_PATH = ROOT_DIR / "data" / "all_64_districts.json"

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood"
AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"

_CACHE: dict[str, tuple[float, object]] = {}
TTL_SECONDS = 900


POPULAR_DISTRICT_KEYS = [
    "sunamganj",
    "sylhet",
    "kurigram",
    "sirajganj",
    "feni",
    "dhaka",
    "rajshahi",
    "khulna",
    "chittagong",
    "barisal",
]

DISTRICT_ALIASES: dict[str, list[str]] = {
    "barisal": ["barishal", "বরিশাল"],
    "bogra": ["bogura", "বগুড়া"],
    "brahamanbaria": ["brahmanbaria", "b baria", "b-baria", "ব্রাহ্মণবাড়িয়া"],
    "chittagong": ["chattogram", "ctg", "chattagram", "চট্টগ্রাম"],
    "comilla": ["cumilla", "কুমিল্লা"],
    "coxs_bazar": ["coxs bazar", "cox bazar", "coxbazar", "cox's bazar", "কক্সবাজার"],
    "dhaka": ["dacca", "ঢাকা"],
    "jessore": ["jashore", "যশোর"],
    "jhalokati": ["jhalokathi", "ঝালকাঠি"],
    "khagrachhari": ["khagrachari", "খাগড়াছড়ি"],
    "lakshmipur": ["laxmipur", "লক্ষ্মীপুর"],
    "maulvibazar": ["moulvibazar", "মৌলভীবাজার"],
    "nawabganj": ["chapainawabganj", "chapai nawabganj", "chapai", "চাঁপাইনবাবগঞ্জ"],
    "netrokona": ["netrakona", "নেত্রকোণা"],
    "rangamati": ["rangamoti", "রাঙ্গামাটি"],
    "sylhet": ["sylet", "srihatta", "সিলেট"],
    "sunamganj": ["sunamgonj", "haor", "সুনামগঞ্জ", "হাওর"],
}

_BASIN_TOKEN_BN: list[tuple[str, str]] = [
    ("Surma-Meghna (Haor)", "সুরমা-মেঘনা (হাওর)"),
    ("Brahmaputra-Jamuna", "ব্রহ্মপুত্র-যমুনা"),
    ("Buriganga-Turag", "বুড়িগঙ্গা-তুরাগ"),
    ("Ganges-Padma", "গঙ্গা-পদ্মা"),
    ("Karnaphuli-Halda", "কর্ণফুলী-হালদা"),
    ("South-Central Estuary", "দক্ষিণ-মধ্যাঞ্চলীয় মোহনা"),
    ("Coastal / Sundarbans", "উপকূলীয় / সুন্দরবন"),
    ("Coastal / Meghna Estuary", "উপকূলীয় / মেঘনা মোহনা"),
    ("Coastal / Tetulia", "উপকূলীয় / তেঁতুলিয়া"),
    ("Eastern Flash (Gumti)", "পূর্বাঞ্চলীয় পাহাড়ি ঢল (গোমতী)"),
    ("Eastern Flash (Muhuri)", "পূর্বাঞ্চলীয় পাহাড়ি ঢল (মুহুরী)"),
    ("Old Brahmaputra Flash", "পুরাতন ব্রহ্মপুত্র ঢল"),
    ("Old Brahmaputra", "পুরাতন ব্রহ্মপুত্র"),
    ("Teesta Basin", "তিস্তা অববাহিকা"),
    ("Teesta-Dharla", "তিস্তা-ধরলা"),
    ("Teesta-Ghaghat", "তিস্তা-ঘাঘট"),
    ("Padma-Jamuna Confluence", "পদ্মা-যমুনা সংগম"),
    ("Padma-Meghna Confluence", "পদ্মা-মেঘনা সংগম"),
    ("Chattogram Hill Tracts", "পার্বত্য চট্টগ্রাম"),
    ("Rupsha-Pasur", "রূপসা-পশুর"),
    ("Lower Meghna Estuary", "নিম্ন মেঘনা মোহনা"),
    ("Lower Meghna", "নিম্ন মেঘনা"),
    ("Lower Padma", "নিম্ন পদ্মা"),
    ("Shitalakshya-Meghna", "শীতলক্ষ্যা-মেঘনা"),
    ("Turag-Shitalakshya", "তুরাগ-শীতলক্ষ্যা"),
    ("Manu-Kushiyara", "মনু-কুশিয়ারা"),
    ("Padma-Jamuna", "পদ্মা-যমুনা"),
    ("Padma-Arial Khan", "পদ্মা-আড়িয়াল খাঁ"),
    ("Arial Khan-Padma", "আড়িয়াল খাঁ-পদ্মা"),
    ("Padma-Dhaleshwari", "পদ্মা-ধলেশ্বরী"),
    ("Meghna-Titas", "মেঘনা-তিতাস"),
    ("Meghna-Arial Khan", "মেঘনা-আড়িয়াল খাঁ"),
    ("Karatoa-Jamuna", "করতোয়া-যমুনা"),
    ("Ganges-Gorai", "গঙ্গা-গড়াই"),
    ("Ganges-Mahananda", "গঙ্গা-মহানন্দা"),
    ("Bhairab-Kobadak", "ভৈরব-কপোতাক্ষ"),
    ("Atrai-Punarbhaba", "আত্রাই-পুনর্ভবা"),
    ("Atrai-Choto Jamuna", "আত্রাই-ছোট যমুনা"),
    ("Baral-Chalan Beel", "বড়াল-চলনবিল"),
    ("Madhumati-Beel", "মধুমতী-বিল"),
    ("Noakhali Coastal", "নোয়াখালী উপকূলীয়"),
    ("Bakkhali-Matamuhuri", "বাঁকখালী-মাতামুহুরী"),
    ("Kaptai-Karnaphuli", "কাপ্তাই-কর্ণফুলী"),
]
_BASIN_BN_MAP = dict(_BASIN_TOKEN_BN)


def _normalize_query(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).strip().lower().split())


def _basin_to_bn(basin: str) -> str:
    return _BASIN_BN_MAP.get(basin, basin)


def _district_terms(d: dict) -> tuple[list[str], list[str]]:
    """Return (primary_terms, secondary_terms) for unified EN/BN district matching."""
    key = _normalize_query(d["key"])
    name_en = _normalize_query(d["name_en"])
    name_bn = _normalize_query(d["name_bn"])
    basin_en = _normalize_query(d["basin"])
    basin_bn = _normalize_query(_basin_to_bn(d["basin"]))
    river = _normalize_query(d.get("river_name", ""))

    primary = [name_en, name_bn, key]
    for alias in DISTRICT_ALIASES.get(d["key"], []):
        primary.append(_normalize_query(alias))
    if "ganj" in name_en:
        primary.append(name_en.replace("ganj", "gonj"))
    if "gonj" in name_en:
        primary.append(name_en.replace("gonj", "ganj"))

    secondary = [basin_en, basin_bn, river]
    return primary, secondary


def _format_district_result(d: dict) -> dict:
    basin_bn = _basin_to_bn(d["basin"])
    return {
        "id": f"dist-{d['key']}",
        "name": d["name_en"],
        "name_bn": d["name_bn"],
        "basin": d["basin"],
        "basin_bn": basin_bn,
        "subtitle": f"{d['basin']} · District",
        "subtitle_bn": f"{basin_bn} · জেলা",
        "lat": d["lat"],
        "lon": d["lon"],
        "district_key": d["key"],
        "source": "district",
    }


def _score_district(q: str, d: dict) -> int | None:
    primary, secondary = _district_terms(d)
    if any(term == q for term in primary if term):
        return 0
    if any(
        term.startswith(q) or any(word.startswith(q) for word in term.split())
        for term in primary
        if term
    ):
        return 1
    if any(q in term for term in primary if term):
        return 2
    if any(
        term.startswith(q) or any(word.startswith(q) for word in term.split())
        for term in secondary
        if term
    ):
        return 3
    if any(q in term for term in secondary if term):
        return 4
    return None


@lru_cache(maxsize=1)
def load_all_64_districts() -> list[dict]:
    if ALL_64_PATH.exists():
        return json.loads(ALL_64_PATH.read_text(encoding="utf-8"))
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
            "gauge_lat": d.gauge_lat,
            "gauge_lon": d.gauge_lon,
            "upstream_name": d.upstream_name,
            "upstream_lat": d.upstream_lat,
            "upstream_lon": d.upstream_lon,
            "elevation_m": d.elevation_m,
            "population": d.population,
            "cropland_ha": d.cropland_ha,
            "lowland_share": d.lowland_share,
            "danger_discharge_m3s": d.danger_discharge_m3s,
            "is_primary_basin": True,
        }
        for d in DISTRICTS.values()
    ]


def find_nearest_district(lat: float, lon: float, prefer_name: str | None = None) -> dict:
    all_d = load_all_64_districts()
    if prefer_name:
        low = prefer_name.strip().lower()
        for d in all_d:
            if d["name_en"].lower() == low or d["name_bn"] == prefer_name:
                return d
    return min(all_d, key=lambda d: _haversine_km(lat, lon, d["lat"], d["lon"]))


def search_bangladesh_places(query: str, limit: int = 10) -> list[dict]:
    q = _normalize_query(query)
    all_d = load_all_64_districts()
    by_key = {d["key"]: d for d in all_d}
    if not q:
        ordered: list[dict] = []
        seen_keys: set[str] = set()
        for k in POPULAR_DISTRICT_KEYS:
            if k in by_key:
                ordered.append(by_key[k])
                seen_keys.add(k)
        for d in all_d:
            if d["key"] not in seen_keys:
                ordered.append(d)
        return [_format_district_result(d) for d in ordered[:limit]]

    scored: list[tuple[int, int, str, dict]] = []
    for d in all_d:
        rank = _score_district(q, d)
        if rank is not None:
            scored.append((rank, 0 if d.get("is_primary_basin") else 1, d["name_en"], d))
    scored.sort(key=lambda item: (item[0], item[1], item[2]))
    matches = [_format_district_result(item[3]) for item in scored]

    # Query Open-Meteo Geocoding for any upazila, town, or village in Bangladesh if needed
    if len(matches) < limit:
        try:
            resp = requests.get(
                GEOCODE_URL,
                params={"name": query.strip(), "count": 8, "countryCode": "BD", "language": "en"},
                timeout=3,
            )
            if resp.ok:
                for item in resp.json().get("results", []):
                    nearest = find_nearest_district(item["latitude"], item["longitude"])
                    admin = ", ".join(p for p in [item.get("admin2"), item.get("admin1")] if p)
                    matches.append(
                        {
                            "id": f"geo-{item['id']}",
                            "name": item["name"],
                            "name_bn": item["name"],
                            "basin": nearest["basin"],
                            "basin_bn": _basin_to_bn(nearest["basin"]),
                            "subtitle": admin or f"Near {nearest['name_en']}",
                            "subtitle_bn": admin or f"{nearest['name_bn']}-এর নিকটবর্তী",
                            "lat": round(float(item["latitude"]), 4),
                            "lon": round(float(item["longitude"]), 4),
                            "district_key": nearest["key"],
                            "source": "geocoder",
                        }
                    )
        except Exception:
            pass

    # Deduplicate by close coordinates / name
    seen = set()
    unique = []
    for m in matches:
        sig = (m["name"].lower(), round(m["lat"], 2), round(m["lon"], 2))
        if sig in seen:
            continue
        seen.add(sig)
        unique.append(m)
    return unique[:limit]


def _weather_label(code: int) -> tuple[str, str, str]:
    """Map WMO weather code -> (kind, English, Bangla)."""
    if code in (0, 1):
        return ("clear", "Clear sky", "পরিষ্কার আকাশ")
    if code in (2, 3):
        return ("cloudy", "Partly cloudy", "আংশিক মেঘলা")
    if code in (45, 48):
        return ("fog", "Dense fog", "ঘন কুয়াশা")
    if code in (51, 53, 55, 61, 63, 65, 80, 81, 82):
        return ("rain", "Rain / showers", "বৃষ্টিপাত")
    if code in (95, 96, 99):
        return ("storm", "Thunderstorm", "বজ্রবৃষ্টি")
    return ("cloudy", "Overcast", "মেঘলা আবহাওয়া")


def _nearest_shelters_coords(lat: float, lon: float, limit: int = 3) -> list[dict]:
    ranked = sorted(SHELTERS, key=lambda s: _haversine_km(lat, lon, s.lat, s.lon))
    out = []
    for s in ranked[:limit]:
        out.append(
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
                "distance_km": round(_haversine_km(lat, lon, s.lat, s.lon), 1),
            }
        )
    return out


def fetch_all_64_map_snapshot(force_refresh: bool = False) -> dict[str, dict]:
    """Batch-fetch live weather + GloFAS river ratio across ALL 64 districts in 3 fast calls."""
    cache_key = "all_64_snapshot"
    if not force_refresh and cache_key in _CACHE:
        ts, val = _CACHE[cache_key]
        if time.time() - ts < TTL_SECONDS:
            return val  # type: ignore[return-value]

    all_d = load_all_64_districts()
    w_results: list[dict] = []
    # Split 64 coords into 2 clean batches of 32 for weather
    for start in (0, 32):
        chunk = all_d[start : start + 32]
        r = requests.get(
            FORECAST_URL,
            params={
                "latitude": ",".join(f"{d['lat']:.4f}" for d in chunk),
                "longitude": ",".join(f"{d['lon']:.4f}" for d in chunk),
                "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
                "daily": "temperature_2m_min,temperature_2m_max,precipitation_sum",
                "past_days": 2,
                "forecast_days": 3,
                "timezone": "Asia/Dhaka",
            },
            timeout=20,
        )
        r.raise_for_status()
        data = r.json()
        w_results.extend(data if isinstance(data, list) else [data])

    f_results: list[dict] = []
    for start in (0, 32):
        chunk = all_d[start : start + 32]
        r = requests.get(
            FLOOD_URL,
            params={
                "latitude": ",".join(f"{d['gauge_lat']:.4f}" for d in chunk),
                "longitude": ",".join(f"{d['gauge_lon']:.4f}" for d in chunk),
                "daily": "river_discharge",
                "past_days": 2,
                "forecast_days": 3,
            },
            timeout=20,
        )
        r.raise_for_status()
        data = r.json()
        f_results.extend(data if isinstance(data, list) else [data])

    snapshot: dict[str, dict] = {}
    for i, d in enumerate(all_d):
        cur = w_results[i].get("current", {})
        daily = w_results[i].get("daily", {})
        fl = f_results[i].get("daily", {})
        q_vals = [0.0 if v is None else float(v) for v in fl.get("river_discharge", [0.0])]
        q_now = q_vals[min(2, len(q_vals) - 1)]
        q_max_48 = max(q_vals[min(2, len(q_vals) - 1) :])
        danger = max(float(d["danger_discharge_m3s"]), 1.0)
        ratio = max(q_now, q_max_48 * 0.92) / danger

        precip_next48 = sum(
            0.0 if v is None else float(v) for v in daily.get("precipitation_sum", [0.0])[2:4]
        )
        # Lightweight screening risk across all 64 districts
        raw_prob = 1.0 / (1.0 + math.exp(-(4.5 * (ratio - 0.88) + 0.012 * precip_next48 - 1.2)))
        level = "High" if ratio >= 1.0 or raw_prob >= 0.55 else ("Medium" if raw_prob >= 0.25 else "Low")

        tmin = daily.get("temperature_2m_min", [None])[min(2, len(daily.get("temperature_2m_min", [])) - 1)]
        tmax = daily.get("temperature_2m_max", [None])[min(2, len(daily.get("temperature_2m_max", [])) - 1)]
        w_code = int(cur.get("weather_code", 1))
        w_kind, w_en, w_bn = _weather_label(w_code)

        snapshot[d["key"]] = {
            "district": d["key"],
            "name_en": d["name_en"],
            "name_bn": d["name_bn"],
            "shape_name": d["shape_name"],
            "basin": d["basin"],
            "river_name": d["river_name"],
            "lat": d["lat"],
            "lon": d["lon"],
            "is_primary_basin": d["is_primary_basin"],
            "probability": round(raw_prob, 3),
            "level": level,
            "discharge_m3s": round(q_now, 1),
            "discharge_ratio": round(ratio, 2),
            "temp_c": round(float(cur.get("temperature_2m", 20.0)), 1),
            "temp_min_c": round(float(tmin), 1) if tmin is not None else None,
            "temp_max_c": round(float(tmax), 1) if tmax is not None else None,
            "humidity": int(cur.get("relative_humidity_2m", 70)),
            "wind_kmh": round(float(cur.get("wind_speed_10m", 5.0)), 1),
            "precip_48h_mm": round(precip_next48, 1),
            "weather_kind": w_kind,
            "weather_en": w_en,
            "weather_bn": w_bn,
        }

    _CACHE[cache_key] = (time.time(), snapshot)
    return snapshot


def fetch_location_full_package(
    lat: float,
    lon: float,
    name_en: str | None = None,
    name_bn: str | None = None,
    model: TrainedModel | None = None,
) -> dict:
    """Fetch complete Flood + Rain + Winter/Fog + Crop Spray + AQI package for ANY coordinate in Bangladesh."""
    nearest = find_nearest_district(lat, lon, prefer_name=name_en or name_bn)
    loc_en = name_en or nearest["name_en"]
    loc_bn = name_bn or (nearest["name_bn"] if loc_en == nearest["name_en"] else loc_en)

    cache_key = f"loc:{lat:.3f},{lon:.3f}:{loc_en}"
    if cache_key in _CACHE:
        ts, cached = _CACHE[cache_key]
        if time.time() - ts < TTL_SECONDS:
            return cached  # type: ignore[return-value]

    up_lat = float(nearest.get("upstream_lat", lat + 0.35))
    up_lon = float(nearest.get("upstream_lon", lon + 0.12))

    # 1. Batch weather for target point + upstream point
    w_resp = requests.get(
        FORECAST_URL,
        params={
            "latitude": f"{lat:.4f},{up_lat:.4f}",
            "longitude": f"{lon:.4f},{up_lon:.4f}",
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,dew_point_2m,visibility",
            "hourly": "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,visibility,dew_point_2m,soil_moisture_0_to_7cm,relative_humidity_2m",
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration_sum,uv_index_max,sunrise,sunset",
            "past_days": 7,
            "forecast_days": 7,
            "timezone": "Asia/Dhaka",
        },
        timeout=15,
    )
    w_resp.raise_for_status()
    w_pair = w_resp.json()
    loc_w, up_w = w_pair[0], w_pair[1]

    # 2. GloFAS Flood discharge (use snapped gauge if close to primary district, else exact coord)
    g_lat = nearest["gauge_lat"] if _haversine_km(lat, lon, nearest["lat"], nearest["lon"]) < 25 else lat
    g_lon = nearest["gauge_lon"] if _haversine_km(lat, lon, nearest["lat"], nearest["lon"]) < 25 else lon
    f_resp = requests.get(
        FLOOD_URL,
        params={
            "latitude": f"{g_lat:.4f}",
            "longitude": f"{g_lon:.4f}",
            "daily": "river_discharge,river_discharge_mean,river_discharge_max",
            "past_days": 7,
            "forecast_days": 4,
        },
        timeout=15,
    )
    f_resp.raise_for_status()
    fl = f_resp.json()["daily"]

    # 3. Air quality (CAMS)
    aqi_val, pm25_val = None, None
    try:
        aq_resp = requests.get(
            AQI_URL,
            params={"latitude": f"{lat:.4f}", "longitude": f"{lon:.4f}", "current": "us_aqi,pm2_5"},
            timeout=8,
        )
        if aq_resp.ok:
            aq_cur = aq_resp.json().get("current", {})
            aqi_val = aq_cur.get("us_aqi")
            pm25_val = aq_cur.get("pm2_5")
    except Exception:
        pass

    cur = loc_w["current"]
    hr = loc_w["hourly"]
    up_hr = up_w["hourly"]
    dy = loc_w["daily"]

    cur_time = cur["time"][:13] + ":00"
    times = hr["time"]
    now_idx = max(0, min(len(times) - 49, sum(t <= cur_time for t in times) - 1))

    def slice_sum(arr: list, start: int, end: int) -> float:
        return float(sum(0.0 if v is None else float(v) for v in arr[max(0, start) : max(0, end)]))

    rain_24h = slice_sum(hr["precipitation"], now_idx - 23, now_idx + 1)
    rain_72h = slice_sum(hr["precipitation"], now_idx - 71, now_idx + 1)
    rain_7d = slice_sum(hr["precipitation"], 0, now_idx + 1)
    up_24h = slice_sum(up_hr["precipitation"], now_idx - 23, now_idx + 1)
    up_72h = slice_sum(up_hr["precipitation"], now_idx - 71, now_idx + 1)
    f48_loc = slice_sum(hr["precipitation"], now_idx + 1, now_idx + 49)
    f48_up = slice_sum(up_hr["precipitation"], now_idx + 1, now_idx + 49)
    forecast_48h = round(f48_loc + 0.5 * f48_up, 1)

    sm_raw = hr.get("soil_moisture_0_to_7cm", [0.25])[now_idx]
    soil_sat = float(normalize_soil_moisture(0.25 if sm_raw is None else float(sm_raw)))

    # River discharge + probability (respecting GloFAS 5km urban/coastal limits)
    q_vals = [0.0 if v is None else float(v) for v in fl["river_discharge"]]
    q_mean = [0.0 if v is None else float(v) for v in fl.get("river_discharge_mean", q_vals)]
    q_max = [0.0 if v is None else float(v) for v in fl.get("river_discharge_max", q_vals)]
    danger = max(float(nearest["danger_discharge_m3s"]), 1.0)
    hydrology_mode = nearest.get("hydrology_mode") or (
        "drainage_index" if danger < 50.0 else "river_gauge"
    )
    today_idx = min(len(q_vals) - 1, 7)
    q_now = q_vals[today_idx]
    q_yest = q_vals[max(0, today_idx - 1)]
    q_3d = q_vals[max(0, today_idx - 3)]
    d_ratio = q_now / danger
    d_trend = (q_now - q_yest) / danger
    d_accel = (q_now - q_3d) / danger

    if model is not None and nearest["key"] in DISTRICTS:
        pred = predict(
            model,
            nearest["key"],
            rain_24h=round(rain_24h, 1),
            rain_72h=round(max(rain_24h, rain_72h), 1),
            rain_7d=round(max(rain_72h, rain_7d), 1),
            forecast_rain_48h=forecast_48h,
            river_level_ratio=d_ratio,
            river_trend_24h=d_trend,
            soil_moisture=soil_sat,
            upstream_rain_24h=round(up_24h, 1),
            upstream_rain_72h=round(up_72h, 1),
            discharge_accel_72h=d_accel,
            discharge_m3s=q_now,
            danger_m3s=danger,
        )
        flood_prob = pred.probability
        flood_level = pred.level
    elif hydrology_mode == "drainage_index":
        # Urban/coastal reach: weight local rainfall + drainage load heavily (GloFAS 5km grid is coarse)
        rain_load = (rain_24h + 0.6 * forecast_48h) / 90.0
        effective_ratio = 0.65 * rain_load + 0.35 * min(d_ratio, 1.5)
        flood_prob = round(1.0 / (1.0 + math.exp(-(4.2 * (effective_ratio - 0.85) + 0.6 * soil_sat - 1.1))), 3)
        flood_level = (
            "High"
            if (rain_24h >= 85.0 or forecast_48h >= 120.0 or flood_prob >= 0.55)
            else ("Medium" if (rain_24h >= 40.0 or flood_prob >= 0.28) else "Low")
        )
    else:
        flood_prob = round(1.0 / (1.0 + math.exp(-(4.5 * (d_ratio - 0.88) + 0.012 * forecast_48h - 1.2))), 3)
        flood_level = "High" if d_ratio >= 1.0 or flood_prob >= 0.55 else ("Medium" if flood_prob >= 0.25 else "Low")

    # Next 24h hourly strip (every 2 hours = 12 crisp points)
    hourly_strip = []
    for offset in range(0, 24, 2):
        idx = min(len(times) - 1, now_idx + offset)
        w_code = int(hr["weather_code"][idx] or 1)
        w_kind, _, _ = _weather_label(w_code)
        hourly_strip.append(
            {
                "time": times[idx][11:16],
                "temp_c": round(float(hr["temperature_2m"][idx] or 0.0), 1),
                "precip_prob": int(hr["precipitation_probability"][idx] or 0),
                "precip_mm": round(float(hr["precipitation"][idx] or 0.0), 1),
                "wind_kmh": round(float(hr["wind_speed_10m"][idx] or 0.0), 1),
                "visibility_km": round(float(hr["visibility"][idx] or 10000.0) / 1000.0, 1),
                "weather_kind": w_kind,
            }
        )

    # 7-day daily weather strip (starting from today = index 7 in past_days=7 + forecast_days=7)
    d_times = dy["time"]
    today_d_idx = min(len(d_times) - 1, 7)
    daily_forecast = []
    for idx in range(today_d_idx, min(len(d_times), today_d_idx + 7)):
        w_code = int(dy["weather_code"][idx] or 1)
        w_kind, w_en, w_bn = _weather_label(w_code)
        daily_forecast.append(
            {
                "date": d_times[idx],
                "weather_kind": w_kind,
                "weather_en": w_en,
                "weather_bn": w_bn,
                "temp_max_c": round(float(dy["temperature_2m_max"][idx] or 0.0), 1),
                "temp_min_c": round(float(dy["temperature_2m_min"][idx] or 0.0), 1),
                "precip_sum_mm": round(float(dy["precipitation_sum"][idx] or 0.0), 1),
                "precip_prob_max": int(dy["precipitation_probability_max"][idx] or 0),
                "wind_max_kmh": round(float(dy["wind_speed_10m_max"][idx] or 0.0), 1),
                "et0_mm": round(float(dy["et0_fao_evapotranspiration_sum"][idx] or 0.0), 1),
                "uv_max": round(float(dy["uv_index_max"][idx] or 0.0), 1),
            }
        )

    # 11-day river hydrograph / local drainage rainfall bars
    daily_rain_map = {
        dt: round(float(dy["precipitation_sum"][i] or 0.0), 1)
        for i, dt in enumerate(dy.get("time", []))
        if i < len(dy.get("precipitation_sum", []))
    }
    up_daily_rain: dict[str, float] = {}
    up_times = up_hr.get("time", [])
    up_prec = up_hr.get("precipitation", [])
    for ti, ts in enumerate(up_times):
        day_str = ts[:10]
        up_daily_rain[day_str] = round(up_daily_rain.get(day_str, 0.0) + float(up_prec[ti] or 0.0), 1)

    hydrograph = [
        {
            "date": dt,
            "is_forecast": idx > today_idx,
            "discharge_m3s": round(q_vals[idx], 1),
            "discharge_mean_m3s": round(q_mean[idx], 1),
            "discharge_max_m3s": round(q_max[idx], 1),
            "danger_threshold_m3s": round(danger, 1),
            "rain_mm": daily_rain_map.get(dt, 0.0),
            "upstream_rain_mm": up_daily_rain.get(dt, 0.0),
        }
        for idx, dt in enumerate(fl["time"])
    ]

    # Single Unified Farmer Advisory Engine
    cur_temp = round(float(cur.get("temperature_2m", 20.0)), 1)
    cur_dew = round(float(cur.get("dew_point_2m", 15.0)), 1)
    cur_vis_km = round(float(cur.get("visibility", 10000.0)) / 1000.0, 1)
    cur_hum = int(cur.get("relative_humidity_2m", 70))
    cur_wind = round(float(cur.get("wind_speed_10m", 5.0)), 1)
    cur_wind_gusts = round(float(cur.get("wind_gusts_10m", cur_wind)), 1)
    cur_precip = round(float(cur.get("precipitation", 0.0)), 1)
    cur_code = int(cur.get("weather_code", 1))
    cur_kind, cur_w_en, cur_w_bn = _weather_label(cur_code)

    min_tonight = daily_forecast[0]["temp_min_c"] if daily_forecast else cur_temp
    max_today = daily_forecast[0]["temp_max_c"] if daily_forecast else cur_temp
    et0_today = daily_forecast[0]["et0_mm"] if daily_forecast else 2.5
    uv_today = daily_forecast[0]["uv_max"] if daily_forecast else 4.0
    rain_prob_today = daily_forecast[0]["precip_prob_max"] if daily_forecast else 0

    active_month = int(daily_forecast[0]["date"].split("-")[1]) if daily_forecast else None
    advisories = compute_unified_advisories(
        temp_c=cur_temp,
        temp_min_c=min_tonight,
        temp_max_c=max_today,
        dew_point_c=cur_dew,
        humidity=cur_hum,
        visibility_km=cur_vis_km,
        precipitation_mm=cur_precip,
        wind_kmh=cur_wind,
        wind_gusts_kmh=cur_wind_gusts,
        rain_prob_today=rain_prob_today,
        weather_kind=cur_kind,
        rain_24h=round(rain_24h, 1),
        forecast_rain_48h=forecast_48h,
        flood_level=flood_level,
        flood_probability=flood_prob,
        month=active_month,
        is_replay=False,
    )

    shelters = _nearest_shelters_coords(lat, lon, limit=3)

    cal_badge_en = (
        "Local Rainfall & Drainage Index (GloFAS 5km grid resolution limit)"
        if hydrology_mode == "drainage_index"
        else "GloFAS p95 historical river gauge calibration"
    )
    cal_badge_bn = (
        "স্থানীয় বৃষ্টি ও নিষ্কাশন সূচক (GloFAS ৫ কি.মি. গ্রিড সীমা)"
        if hydrology_mode == "drainage_index"
        else "GloFAS ঐতিহাসিক ৯৫তম পারসেন্টাইল নদী গেজ মানদণ্ড"
    )

    payload = {
        "location": {
            "name_en": loc_en,
            "name_bn": loc_bn,
            "lat": round(lat, 4),
            "lon": round(lon, 4),
            "nearest_district": nearest["key"],
            "district_name_en": nearest["name_en"],
            "district_name_bn": nearest["name_bn"],
            "basin": nearest["basin"],
            "river_name": nearest["river_name"],
            "upstream_name": nearest["upstream_name"],
            "elevation_m": nearest["elevation_m"],
        },
        "current": {
            "temp_c": cur_temp,
            "feels_like_c": round(float(cur.get("apparent_temperature", cur_temp)), 1),
            "temp_min_c": min_tonight,
            "temp_max_c": max_today,
            "humidity": cur_hum,
            "dew_point_c": cur_dew,
            "visibility_km": cur_vis_km,
            "wind_kmh": cur_wind,
            "wind_gusts_kmh": cur_wind_gusts,
            "precipitation_mm": cur_precip,
            "weather_kind": cur_kind,
            "weather_en": cur_w_en,
            "weather_bn": cur_w_bn,
            "us_aqi": aqi_val,
            "pm2_5": round(float(pm25_val), 1) if pm25_val is not None else None,
            "et0_mm": et0_today,
            "uv_max": uv_today,
            "soil_moisture": round(soil_sat, 3),
        },
        "flood": {
            "probability": flood_prob,
            "level": flood_level,
            "discharge_m3s": round(q_now, 1),
            "danger_m3s": round(danger, 1),
            "discharge_ratio": round(d_ratio, 3),
            "rain_24h": round(rain_24h, 1),
            "upstream_rain_24h": round(up_24h, 1),
            "forecast_rain_48h": forecast_48h,
            "hydrology_mode": hydrology_mode,
            "calibration_badge_en": cal_badge_en,
            "calibration_badge_bn": cal_badge_bn,
        },
        "advisories": advisories,
        "hourly_strip": hourly_strip,
        "daily_forecast": daily_forecast,
        "hydrograph": hydrograph,
        "shelters": shelters,
        "sources": [
            "Open-Meteo ECMWF/GFS Forecast",
            "GloFAS River Flood API",
            "Copernicus CAMS Air Quality",
            "Copernicus DEM Elevation",
        ],
    }
    _CACHE[cache_key] = (time.time(), payload)
    return payload
