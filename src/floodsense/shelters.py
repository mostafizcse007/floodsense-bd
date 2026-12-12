"""Flood shelters, elevated safe hubs, nearest-shelter routing, and NGO relief allocation."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

from .config import DISTRICTS

SHELTERS_PATH = Path(__file__).resolve().parents[2] / "data" / "shelters.json"


@dataclass(frozen=True)
class Shelter:
    id: str
    district: str
    name_en: str
    name_bn: str
    kind: str  # "flood_shelter" | "cyclone_shelter" | "elevated_school" | "hospital" | "relief_hub"
    lat: float
    lon: float
    elevation_m: float
    capacity_people: int
    has_medical: bool
    has_boat_dock: bool


def _load_shelters() -> list[Shelter]:
    if SHELTERS_PATH.exists():
        rows = json.loads(SHELTERS_PATH.read_text(encoding="utf-8"))
        return [Shelter(**row) for row in rows]
    return [
        Shelter(
            "sh-sun-1",
            "sunamganj",
            "Sunamganj Govt. Jubilee High School Shelter",
            "সুনামগঞ্জ সরকারি জুবিলী উচ্চ বিদ্যালয় আশ্রয়কেন্দ্র",
            "elevated_school",
            25.069,
            91.398,
            12.5,
            1500,
            False,
            True,
        )
    ]


SHELTERS: list[Shelter] = _load_shelters()


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def nearest_shelters(district_key: str, limit: int = 3) -> list[dict]:
    """Return shelters nearest to a district's center, enriched with distance_km."""
    d = DISTRICTS[district_key]
    ranked = sorted(
        SHELTERS,
        key=lambda s: (0 if s.district == district_key else 1, _haversine_km(d.lat, d.lon, s.lat, s.lon)),
    )
    out = []
    for s in ranked[:limit]:
        dist = _haversine_km(d.lat, d.lon, s.lat, s.lon)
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
                "distance_km": round(dist, 1),
            }
        )
    return out


def allocate_relief(
    district_risks: list[dict],
    total_boats: int = 120,
    total_food_packs: int = 15000,
    total_medical_kits: int = 800,
) -> list[dict]:
    """Allocate rescue boats, food packs, and medical kits across districts by priority score.

    Priority weights exposed population, probability, and discharge surge momentum so
    NGOs/DCs can pre-position assets 24-48h before peak inundation.
    """
    scored = []
    for item in district_risks:
        if item["level"] == "Low" and item["probability"] < 0.2:
            weight = 0.0
        else:
            surge_bonus = 1.0 + max(0.0, float(item.get("discharge_trend_24h", 0.0))) * 2.5
            level_mult = 2.2 if item["level"] == "High" else 1.0
            weight = max(0.0, item["exposed_population"] * max(item["probability"], 0.15) * surge_bonus * level_mult)
        scored.append((item, weight))

    total_w = sum(w for _, w in scored)
    if total_w <= 0:
        # Standby pre-positioning across top 3 highest-probability districts
        top3 = sorted(district_risks, key=lambda r: -r["probability"])[:3]
        scored = [(r, 1.0 if r in top3 else 0.0) for r in district_risks]
        total_w = sum(w for _, w in scored)

    allocations = []
    for item, w in scored:
        share = (w / total_w) if total_w > 0 else 0.0
        if share <= 0.01:
            continue
        allocations.append(
            {
                "district": item["district"],
                "name_en": item["name_en"],
                "name_bn": item["name_bn"],
                "level": item["level"],
                "priority_share_pct": round(share * 100, 1),
                "boats": int(round(total_boats * share)),
                "food_packs": int(round(total_food_packs * share, -1)),
                "medical_kits": int(round(total_medical_kits * share)),
                "exposed_population": item["exposed_population"],
            }
        )
    allocations.sort(key=lambda a: -a["priority_share_pct"])
    return allocations
