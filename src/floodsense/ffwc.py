"""Official BWDB / FFWC River Gauge Station Registry & Operator Gauge Override Store."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

DHAKA = timezone(timedelta(hours=6))
_BASE_DATA = Path("/tmp/floodsense_data") if os.getenv("VERCEL") else Path(__file__).resolve().parents[2] / "data"
OVERRIDES_PATH = _BASE_DATA / "ffwc_gauge_readings.json"


@dataclass(frozen=True)
class FFWCStation:
    station_id: str
    district: str
    station_name: str
    river: str
    danger_level_mpwd: float
    lat: float
    lon: float


# Official BWDB / FFWC reference station metadata (mPWD danger levels)
FFWC_STATIONS: dict[str, FFWCStation] = {
    s.district: s
    for s in [
        FFWCStation("SW-269", "sunamganj", "Sunamganj", "Surma", 7.80, 25.07, 91.40),
        FFWCStation("SW-267", "sylhet", "Sylhet", "Surma", 10.80, 24.89, 91.87),
        FFWCStation("SW-175.5", "habiganj", "Ballah / Sherpur", "Khowai-Kushiyara", 21.40, 24.62, 91.67),
        FFWCStation("SW-273", "kishoreganj", "Bhairab Bazar", "Upper Meghna", 6.25, 24.05, 90.99),
        FFWCStation("SW-156", "netrokona", "Durgapur", "Someswari", 12.55, 25.12, 90.67),
        FFWCStation("SW-22", "sherpur", "Nakuagaon", "Bhogai", 22.40, 25.19, 90.22),
        FFWCStation("SW-46.5", "kurigram", "Chilmari", "Brahmaputra", 23.70, 25.55, 89.68),
        FFWCStation("SW-291.5", "lalmonirhat", "Dalia (Teesta Barrage)", "Teesta", 52.15, 26.17, 89.05),
        FFWCStation("SW-46.9", "gaibandha", "Fulchhari", "Brahmaputra", 19.35, 25.20, 89.62),
        FFWCStation("SW-46.9L", "jamalpur", "Bahadurabad", "Jamuna", 19.05, 25.15, 89.70),
        FFWCStation("SW-49", "sirajganj", "Sirajganj", "Jamuna", 12.90, 24.46, 89.72),
        FFWCStation("SW-50.1", "tangail", "Elasin / Aricha", "Dhaleshwari-Jamuna", 11.40, 24.14, 89.84),
        FFWCStation("SW-204", "feni", "Parshuram", "Muhuri", 12.55, 23.21, 91.44),
        FFWCStation("SW-110", "comilla", "Comilla", "Gumti", 11.30, 23.47, 91.18),
    ]
}


def load_gauge_overrides(path: Path = OVERRIDES_PATH) -> dict[str, dict]:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def set_gauge_reading(
    district: str,
    water_level_mpwd: float,
    change_24h_m: float = 0.0,
    source: str = "BWDB/FFWC Operator Bulletin",
    path: Path = OVERRIDES_PATH,
) -> dict:
    if district not in FFWC_STATIONS:
        raise KeyError(f"No FFWC station registered for district '{district}'")
    st = FFWC_STATIONS[district]
    ratio = round(water_level_mpwd / st.danger_level_mpwd, 3)
    trend_ratio = round(change_24h_m / st.danger_level_mpwd, 3)
    data = load_gauge_overrides(path)
    entry = {
        "station_id": st.station_id,
        "station_name": st.station_name,
        "river": st.river,
        "district": district,
        "water_level_mpwd": round(float(water_level_mpwd), 2),
        "danger_level_mpwd": st.danger_level_mpwd,
        "change_24h_m": round(float(change_24h_m), 2),
        "gauge_ratio": ratio,
        "gauge_trend_ratio": trend_ratio,
        "source": source,
        "updated_at": datetime.now(DHAKA).isoformat(),
    }
    data[district] = entry
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return entry


def clear_gauge_reading(district: str, path: Path = OVERRIDES_PATH) -> None:
    data = load_gauge_overrides(path)
    if district in data:
        del data[district]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=2), encoding="utf-8")
