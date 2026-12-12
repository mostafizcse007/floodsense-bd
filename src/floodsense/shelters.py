"""Flood shelters, elevated safe hubs, nearest-shelter routing, and NGO relief allocation."""

from __future__ import annotations

import math
from dataclasses import dataclass

from .config import DISTRICTS


@dataclass(frozen=True)
class Shelter:
    id: str
    district: str
    name_en: str
    name_bn: str
    kind: str  # "flood_shelter" | "elevated_school" | "hospital" | "relief_hub"
    lat: float
    lon: float
    elevation_m: float
    capacity_people: int
    has_medical: bool
    has_boat_dock: bool


SHELTERS: list[Shelter] = [
    # Sunamganj
    Shelter("sh-sun-1", "sunamganj", "Sunamganj Govt. Jubilee High School Shelter", "সুনামগঞ্জ সরকারি জুবিলী উচ্চ বিদ্যালয় আশ্রয়কেন্দ্র", "elevated_school", 25.069, 91.398, 12.5, 1200, False, True),
    Shelter("sh-sun-2", "sunamganj", "Tahirpur Haor Flood Shelter & Boat Hub", "তাহিরপুর হাওর আশ্রয়কেন্দ্র ও নৌকা ঘাট", "flood_shelter", 25.095, 91.175, 11.2, 850, True, True),
    Shelter("sh-sun-3", "sunamganj", "Sunamganj Sadar 250-Bed District Hospital", "সুনামগঞ্জ সদর ২৫০ শয্যা হাসপাতাল", "hospital", 25.062, 91.409, 13.0, 600, True, False),
    # Sylhet
    Shelter("sh-syl-1", "sylhet", "MC College High-Ground Relief Center", "এমসি কলেজ উঁচু ত্রাণ কেন্দ্র", "elevated_school", 24.911, 91.898, 31.0, 2200, True, False),
    Shelter("sh-syl-2", "sylhet", "Companiganj Flood Shelter & Rescue Base", "কোম্পানীগঞ্জ বন্যা আশ্রয়কেন্দ্র ও উদ্ধার ঘাঁটি", "flood_shelter", 25.077, 91.756, 22.0, 1400, True, True),
    Shelter("sh-syl-3", "sylhet", "Sylhet MAG Osmani Medical Relief Hub", "সিলেট ওসমানী মেডিকেল ত্রাণ কেন্দ্র", "hospital", 24.901, 91.853, 29.5, 1100, True, False),
    # Habiganj
    Shelter("sh-hab-1", "habiganj", "Ajmiriganj Haor Ashrayan Shelter", "আজমিরীগঞ্জ হাওর আশ্রয়ণ কেন্দ্র", "flood_shelter", 24.552, 91.246, 15.0, 950, False, True),
    Shelter("sh-hab-2", "habiganj", "Habiganj Sadar Modern Hospital Hub", "হবিগঞ্জ সদর আধুনিক হাসপাতাল কেন্দ্র", "hospital", 24.377, 91.415, 18.0, 750, True, False),
    # Kishoreganj
    Shelter("sh-kis-1", "kishoreganj", "Itna Haor Elevated Flood Center", "ইটনা হাওর উঁচু বন্যা আশ্রয়কেন্দ্র", "flood_shelter", 24.535, 91.093, 13.5, 1100, False, True),
    Shelter("sh-kis-2", "kishoreganj", "Mithamain Submersible-Road Rescue Hub", "মিঠামইন উদ্ধার ও ত্রাণ ঘাঁটি", "relief_hub", 24.426, 91.152, 13.8, 900, True, True),
    # Netrokona
    Shelter("sh-net-1", "netrokona", "Khaliajuri Haor Cyclone/Flood Shelter", "খালিয়াজুরী হাওর আশ্রয়কেন্দ্র", "flood_shelter", 24.702, 91.115, 14.0, 1000, True, True),
    Shelter("sh-net-2", "netrokona", "Netrokona Govt. College Relief Camp", "নেত্রকোণা সরকারি কলেজ ত্রাণ ক্যাম্প", "elevated_school", 24.883, 90.731, 16.5, 1500, False, False),
    # Sherpur
    Shelter("sh-she-1", "sherpur", "Jhenaigati Foothill Safe Shelter", "ঝিনাইগাতী পাহাড়ি পাদদেশ আশ্রয়কেন্দ্র", "flood_shelter", 25.184, 90.068, 24.0, 800, True, False),
    Shelter("sh-she-2", "sherpur", "Nalitabari High School Relief Hub", "নালিতাবাড়ী উচ্চ বিদ্যালয় ত্রাণ কেন্দ্র", "elevated_school", 25.088, 90.194, 22.5, 1050, False, True),
    # Kurigram
    Shelter("sh-kur-1", "kurigram", "Chilmari River-Port Boat & Relief Hub", "চিলমারী নদীবন্দর নৌকা ও ত্রাণ ঘাঁটি", "relief_hub", 25.552, 89.671, 29.0, 1300, True, True),
    Shelter("sh-kur-2", "kurigram", "Kurigram Govt. High School Flood Camp", "কুড়িগ্রাম সরকারি উচ্চ বিদ্যালয় আশ্রয়কেন্দ্র", "elevated_school", 25.806, 89.644, 31.5, 1600, True, False),
    # Lalmonirhat
    Shelter("sh-lal-1", "lalmonirhat", "Hatibandha Teesta Barrage Safe Center", "হাতীবান্ধা তিস্তা ব্যারাজ নিরাপদ কেন্দ্র", "flood_shelter", 26.135, 89.146, 37.0, 1150, True, True),
    Shelter("sh-lal-2", "lalmonirhat", "Lalmonirhat Sadar Hospital Hub", "লালমনিরহাট সদর হাসপাতাল ত্রাণ কেন্দ্র", "hospital", 25.917, 89.448, 36.0, 700, True, False),
    # Gaibandha
    Shelter("sh-gai-1", "gaibandha", "Fulchhari Char Flood Shelter", "ফুলছড়ি চর বন্যা আশ্রয়কেন্দ্র", "flood_shelter", 25.197, 89.619, 25.5, 1100, False, True),
    Shelter("sh-gai-2", "gaibandha", "Gaibandha Islamia High School Shelter", "গাইবান্ধা ইসলামিয়া উচ্চ বিদ্যালয় কেন্দ্র", "elevated_school", 25.329, 89.541, 27.5, 1400, True, False),
    # Jamalpur
    Shelter("sh-jam-1", "jamalpur", "Dewanganj Bahadurabad Relief Hub", "দেওয়ানগঞ্জ বাহাদুরাবাদ ত্রাণ কেন্দ্র", "relief_hub", 25.146, 89.754, 23.0, 1250, True, True),
    Shelter("sh-jam-2", "jamalpur", "Islampur Flood Shelter & Medical Camp", "ইসলামপুর আশ্রয়কেন্দ্র ও মেডিকেল ক্যাম্প", "flood_shelter", 25.083, 89.793, 22.0, 950, True, True),
    # Sirajganj
    Shelter("sh-sir-1", "sirajganj", "Sirajganj Hard Point Rescue Center", "সিরাজগঞ্জ হার্ড পয়েন্ট উদ্ধার কেন্দ্র", "relief_hub", 24.462, 89.718, 17.5, 1800, True, True),
    Shelter("sh-sir-2", "sirajganj", "Kazipur Char Elevated Shelter", "কাজীপুর চর উঁচু আশ্রয়কেন্দ্র", "flood_shelter", 24.642, 89.649, 18.0, 1200, False, True),
    # Tangail
    Shelter("sh-tan-1", "tangail", "Bhuapur Jamuna Embankment Shelter", "ভূঞাপুর যমুনা বাঁধ আশ্রয়কেন্দ্র", "flood_shelter", 24.458, 89.866, 17.0, 1100, True, True),
    Shelter("sh-tan-2", "tangail", "Tangail Kumudini Medical & Relief Hub", "টাঙ্গাইল কুমুদিনী মেডিকেল ও ত্রাণ কেন্দ্র", "hospital", 24.252, 89.918, 16.5, 1500, True, False),
    # Feni
    Shelter("sh-fen-1", "feni", "Fulgazi Muhuri High-Ground Shelter", "ফুলগাজী মুহুরী উঁচু আশ্রয়কেন্দ্র", "flood_shelter", 23.144, 91.435, 14.0, 1300, True, True),
    Shelter("sh-fen-2", "feni", "Feni Govt. College Emergency Camp", "ফেনী সরকারি কলেজ জরুরি ক্যাম্প", "elevated_school", 23.016, 91.397, 15.0, 2100, True, False),
    # Comilla
    Shelter("sh-com-1", "comilla", "Burichang Gumti Safe Relief Shelter", "বুড়িচং গোমতী নিরাপদ আশ্রয়কেন্দ্র", "flood_shelter", 23.549, 91.125, 14.5, 1400, True, True),
    Shelter("sh-com-2", "comilla", "Cumilla Victoria College Relief Hub", "কুমিল্লা ভিক্টোরিয়া কলেজ ত্রাণ কেন্দ্র", "elevated_school", 23.462, 91.182, 15.5, 2500, True, False),
]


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
