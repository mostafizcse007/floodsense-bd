"""Configuration for monitored flood-prone districts, basins, thresholds, and replay events.

All 14 districts span Bangladesh's major flood regimes:
- Haor / Surma-Meghna flash-flood basin (Sunamganj, Sylhet, Habiganj, Kishoreganj, Netrokona, Sherpur)
- Brahmaputra-Jamuna riverine basin (Kurigram, Gaibandha, Jamalpur, Sirajganj, Tangail)
- Teesta basin (Lalmonirhat)
- Eastern Gumti / Muhuri flash-flood basin (Feni, Comilla)
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class District:
    key: str
    name_en: str
    name_bn: str
    shape_name: str  # Exact property["shapeName"] in data/bd_districts.geojson
    basin: str
    river_name: str
    lat: float
    lon: float
    gauge_lat: float  # Snapped to main GloFAS river channel cell
    gauge_lon: float
    upstream_name: str
    upstream_lat: float
    upstream_lon: float
    elevation_m: float
    river_dist_km: float
    population: int
    cropland_ha: int
    lowland_share: float  # Share of district in flood-prone lowlands/haors/chars (0-1)
    danger_discharge_m3s: float  # Calibrated from 2000-2025 GloFAS high-flow climatology


DISTRICTS: dict[str, District] = {
    d.key: d
    for d in [
        District(
            "sunamganj", "Sunamganj", "সুনামগঞ্জ", "Sunamganj",
            "Surma-Meghna (Haor)", "Surma River",
            25.07, 91.40, 25.07, 91.40, "Cherrapunji / Meghalaya", 25.27, 91.73,
            8.0, 2.5, 2_695_000, 205_000, 0.78, 1408.0,
        ),
        District(
            "sylhet", "Sylhet", "সিলেট", "Sylhet",
            "Surma-Meghna (Haor)", "Surma-Kushiyara (Amalshid)",
            24.90, 91.87, 24.86, 92.05, "Barak / East Meghalaya", 25.18, 92.12,
            24.0, 3.0, 3_857_000, 155_000, 0.48, 1180.0,
        ),
        District(
            "habiganj", "Habiganj", "হবিগঞ্জ", "Habiganj",
            "Surma-Meghna (Haor)", "Kushiyara (Sherpur Reach)",
            24.38, 91.41, 24.62, 91.67, "North Tripura Catchment", 24.12, 91.75,
            14.0, 3.5, 2_358_000, 165_000, 0.56, 1300.0,
        ),
        District(
            "kishoreganj", "Kishoreganj", "কিশোরগঞ্জ", "Kishoreganj",
            "Surma-Meghna (Haor)", "Meghna-Dhanu",
            24.44, 90.78, 24.30, 91.10, "Sunamganj Haor Outflow", 24.85, 91.20,
            10.0, 3.0, 3_267_000, 195_000, 0.65, 1950.0,
        ),
        District(
            "netrokona", "Netrokona", "নেত্রকোণা", "Netrakona",
            "Surma-Meghna (Haor)", "Kangsha-Someswari",
            24.88, 90.73, 24.88, 90.73, "West Garo Hills (Meghalaya)", 25.32, 90.65,
            12.0, 4.0, 2_324_000, 185_000, 0.62, 133.0,
        ),
        District(
            "sherpur", "Sherpur", "শেরপুর", "Sherpur",
            "Old Brahmaputra Flash", "Bhogai-Kangsha",
            25.02, 90.02, 25.02, 90.02, "Tura / Garo Hills", 25.51, 90.22,
            19.0, 4.0, 1_501_000, 115_000, 0.44, 6.5,
        ),
        District(
            "kurigram", "Kurigram", "কুড়িগ্রাম", "Kurigram",
            "Brahmaputra-Jamuna", "Brahmaputra-Dharla",
            25.81, 89.64, 25.75, 89.72, "Dhubri / Lower Assam", 26.02, 89.98,
            28.0, 2.0, 2_329_000, 172_000, 0.64, 7200.0,
        ),
        District(
            "lalmonirhat", "Lalmonirhat", "লালমনিরহাট", "Lalmonirhat",
            "Teesta-Dharla", "Teesta River (Kaunia)",
            25.92, 89.45, 25.77, 89.43, "Jalpaiguri / Teesta Basin", 26.53, 88.72,
            34.0, 2.0, 1_428_000, 118_000, 0.52, 2200.0,
        ),
        District(
            "gaibandha", "Gaibandha", "গাইবান্ধা", "Gaibandha",
            "Brahmaputra-Jamuna", "Brahmaputra (Fulchhari)",
            25.33, 89.53, 25.40, 89.65, "Kurigram Brahmaputra Gauge", 25.75, 89.68,
            24.0, 2.5, 2_562_000, 175_000, 0.58, 50000.0,
        ),
        District(
            "jamalpur", "Jamalpur", "জামালপুর", "Jamalpur",
            "Brahmaputra-Jamuna", "Jamuna (Bahadurabad)",
            24.92, 89.95, 25.15, 89.70, "Bahadurabad Upstream", 25.35, 89.72,
            19.0, 2.5, 2_499_000, 168_000, 0.55, 51000.0,
        ),
        District(
            "sirajganj", "Sirajganj", "সিরাজগঞ্জ", "Sirajganj",
            "Brahmaputra-Jamuna", "Jamuna River",
            24.45, 89.70, 24.45, 89.70, "Jamalpur / Kazipur Reach", 24.82, 89.70,
            14.0, 1.5, 3_357_000, 192_000, 0.68, 52000.0,
        ),
        District(
            "tangail", "Tangail", "টাঙ্গাইল", "Tangail",
            "Brahmaputra-Jamuna", "Jamuna (Aricha Reach)",
            24.25, 89.92, 24.42, 89.72, "Sirajganj Jamuna Outflow", 24.50, 89.72,
            13.0, 3.0, 4_037_000, 210_000, 0.50, 52000.0,
        ),
        District(
            "feni", "Feni", "ফেনী", "Feni",
            "Eastern Flash (Muhuri)", "Muhuri River (Fulgazi)",
            23.02, 91.40, 23.12, 91.45, "South Tripura Hills", 23.28, 91.58,
            10.0, 3.0, 1_648_000, 85_000, 0.54, 15.0,
        ),
        District(
            "comilla", "Cumilla", "কুমিল্লা", "Comilla",
            "Eastern Flash (Gumti)", "Gumti River",
            23.46, 91.18, 23.46, 91.18, "Agartala / West Tripura", 23.83, 91.35,
            11.0, 3.0, 6_212_000, 235_000, 0.45, 121.0,
        ),
    ]
}

# Forecast horizon the model is trained for.
HORIZON_HOURS = 48

# Probability -> risk level thresholds.
LOW_MAX = 0.25
MEDIUM_MAX = 0.55

# Operating threshold used for binary evaluation (low on purpose: missing a flood is worse
# than a false alarm, so recall is prioritised).
ALERT_THRESHOLD = 0.35

LEVELS = ("Low", "Medium", "High")

# Real historical Bangladesh flood replay scenarios (powered by 2000-2025 Open-Meteo + GloFAS archive).
REPLAY_EVENTS = {
    "2022_sylhet": {
        "id": "2022_sylhet",
        "title": "June 2022 Sylhet–Sunamganj Mega-Flood",
        "title_bn": "জুন ২০২২ সিলেট-সুনামগঞ্জ মহাপ্লাবন",
        "subtitle": "Extreme Cherrapunji cloudburst (~2,400 mm in 5 days) triggered historic Surma-Meghna flash floods.",
        "start_date": "2022-06-10",
        "end_date": "2022-06-22",
        "focus_date": "2022-06-17",
        "focus_district": "sunamganj",
    },
    "2024_feni": {
        "id": "2024_feni",
        "title": "August 2024 Eastern Flash Flood (Feni–Cumilla)",
        "title_bn": "আগস্ট ২০২৪ ফেনী-কুমিল্লা আকস্মিক বন্যা",
        "subtitle": "Intense Tripura-border rainfall + Muhuri & Gumti surge inundated eastern districts within 24 hours.",
        "start_date": "2024-08-15",
        "end_date": "2024-08-26",
        "focus_date": "2024-08-21",
        "focus_district": "feni",
    },
    "2020_jamuna": {
        "id": "2020_jamuna",
        "title": "July 2020 Brahmaputra–Jamuna Monsoon Flood",
        "title_bn": "জুলাই ২০২০ ব্রহ্মপুত্র-যমুনা মৌসুমি বন্যা",
        "subtitle": "Sustained upstream Assam inflow pushed Kurigram, Jamalpur & Sirajganj above danger levels for weeks.",
        "start_date": "2020-07-08",
        "end_date": "2020-07-22",
        "focus_date": "2020-07-15",
        "focus_district": "sirajganj",
    },
}

# Example inputs kept for backwards-compatible CLI/unit testing.
SCENARIOS = {
    "dry spell": dict(
        rain_24h=0, rain_72h=2, rain_7d=10, upstream_rain_24h=0, upstream_rain_72h=3,
        forecast_rain_48h=3, river_level_ratio=0.45, river_trend_24h=0.0, soil_moisture=0.25,
    ),
    "normal monsoon": dict(
        rain_24h=18, rain_72h=52, rain_7d=130, upstream_rain_24h=25, upstream_rain_72h=75,
        forecast_rain_48h=45, river_level_ratio=0.78, river_trend_24h=0.02, soil_moisture=0.62,
    ),
    "heavy rain": dict(
        rain_24h=75, rain_72h=190, rain_7d=340, upstream_rain_24h=130, upstream_rain_72h=310,
        forecast_rain_48h=140, river_level_ratio=1.12, river_trend_24h=0.10, soil_moisture=0.92,
    ),
}
