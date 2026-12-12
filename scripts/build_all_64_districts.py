"""Generate calibrated metadata for all 64 districts of Bangladesh from bd_districts.geojson + DEM + GloFAS."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from floodsense.config import DISTRICTS

# Exact Bangla names matching every shapeName in data/bd_districts.geojson
BN_NAMES_64 = {
    "Bagerhat": ("বাগেরহাট", "Coastal / Sundarbans"),
    "Bandarban": ("বান্দরবান", "Chattogram Hill Tracts"),
    "Barguna": ("বরগুনা", "Coastal / Meghna Estuary"),
    "Barisal": ("বরিশাল", "South-Central Estuary"),
    "Bhola": ("ভোলা", "Lower Meghna Estuary"),
    "Bogra": ("বগুড়া", "Karatoa-Jamuna"),
    "Brahamanbaria": ("ব্রাহ্মণবাড়িয়া", "Meghna-Titas"),
    "Chandpur": ("চাঁদপুর", "Padma-Meghna Confluence"),
    "Chittagong": ("চট্টগ্রাম", "Karnaphuli-Halda"),
    "Chuadanga": ("চুয়াডাঙ্গা", "Southwest / Mathabhanga"),
    "Comilla": ("কুমিল্লা", "Eastern Flash (Gumti)"),
    "Cox's Bazar": ("কক্সবাজার", "Bakkhali-Matamuhuri"),
    "Dhaka": ("ঢাকা", "Buriganga-Turag"),
    "Dinajpur": ("দিনাজপুর", "Atrai-Punarbhaba"),
    "Faridpur": ("ফরিদপুর", "Padma-Arial Khan"),
    "Feni": ("ফেনী", "Eastern Flash (Muhuri)"),
    "Gaibandha": ("গাইবান্ধা", "Brahmaputra-Jamuna"),
    "Gazipur": ("গাজীপুর", "Turag-Shitalakshya"),
    "Gopalganj": ("গোপালগঞ্জ", "Madhumati-Beel"),
    "Habiganj": ("হবিগঞ্জ", "Surma-Meghna (Haor)"),
    "Jamalpur": ("জামালপুর", "Brahmaputra-Jamuna"),
    "Jessore": ("যশোর", "Bhairab-Kobadak"),
    "Jhalokati": ("ঝালকাঠি", "Bishkhali-Sugandha"),
    "Jhenaidah": ("ঝিনাইদহ", "Nabaganga-Kumar"),
    "Joypurhat": ("জয়পুরহাট", "Tulshiganga-Jamuna"),
    "Khagrachhari": ("খাগড়াছড়ি", "Chengi-Feni Hills"),
    "Khulna": ("খুলনা", "Rupsha-Pasur"),
    "Kishoreganj": ("কিশোরগঞ্জ", "Surma-Meghna (Haor)"),
    "Kurigram": ("কুড়িগ্রাম", "Brahmaputra-Jamuna"),
    "Kushtia": ("কুষ্টিয়া", "Ganges-Gorai"),
    "Lakshmipur": ("লক্ষ্মীপুর", "Lower Meghna"),
    "Lalmonirhat": ("লালমনিরহাট", "Teesta-Dharla"),
    "Madaripur": ("মাদারীপুর", "Arial Khan-Padma"),
    "Magura": ("মাগুরা", "Nabaganga-Madhumati"),
    "Manikganj": ("মানিকগঞ্জ", "Padma-Jamuna"),
    "Maulvibazar": ("মৌলভীবাজার", "Manu-Kushiyara"),
    "Meherpur": ("মেহেরপুর", "Bhairab-Southwest"),
    "Munshiganj": ("মুন্সীগঞ্জ", "Padma-Dhaleshwari"),
    "Mymensingh": ("ময়মনসিংহ", "Old Brahmaputra"),
    "Naogaon": ("নওগাঁ", "Atrai-Choto Jamuna"),
    "Narail": ("নড়াইল", "Chitra-Nabaganga"),
    "Narayanganj": ("নারায়ণগঞ্জ", "Shitalakshya-Meghna"),
    "Narsingdi": ("নরসিংদী", "Meghna-Arial Khan"),
    "Natore": ("নাটোর", "Baral-Chalan Beel"),
    "Nawabganj": ("চাঁপাইনবাবগঞ্জ", "Ganges-Mahananda"),
    "Netrakona": ("নেত্রকোণা", "Surma-Meghna (Haor)"),
    "Nilphamari": ("নীলফামারী", "Teesta Basin"),
    "Noakhali": ("নোয়াখালী", "Noakhali Coastal"),
    "Pabna": ("পাবনা", "Padma-Jamuna Confluence"),
    "Panchagarh": ("পঞ্চগড়", "Mahananda-Karatoya"),
    "Patuakhali": ("পটুয়াখালী", "Coastal / Tetulia"),
    "Pirojpur": ("পিরোজপুর", "Baleshwar-Kacha"),
    "Rajbari": ("রাজবাড়ী", "Ganges-Padma"),
    "Rajshahi": ("রাজশাহী", "Ganges-Padma"),
    "Rangamati": ("রাঙ্গামাটি", "Kaptai-Karnaphuli"),
    "Rangpur": ("রংপুর", "Teesta-Ghaghat"),
    "Satkhira": ("সাতক্ষীরা", "Ichamati-Betna"),
    "Shariatpur": ("শরীয়তপুর", "Lower Padma"),
    "Sherpur": ("শেরপুর", "Old Brahmaputra Flash"),
    "Sirajganj": ("সিরাজগঞ্জ", "Brahmaputra-Jamuna"),
    "Sunamganj": ("সুনামগঞ্জ", "Surma-Meghna (Haor)"),
    "Sylhet": ("সিলেট", "Surma-Meghna (Haor)"),
    "Tangail": ("টাঙ্গাইল", "Brahmaputra-Jamuna"),
    "Thakurgaon": ("ঠাকুরগাঁও", "Tangon-Kulik"),
}


def _ring_centroid(ring: list[list[float]]) -> tuple[float, float]:
    arr = np.array(ring, dtype=float)
    return float(arr[:, 1].mean()), float(arr[:, 0].mean())


def _feature_centroid(geometry: dict) -> tuple[float, float]:
    if geometry["type"] == "Polygon":
        return _ring_centroid(geometry["coordinates"][0])
    largest = max(geometry["coordinates"], key=lambda poly: len(poly[0]))
    return _ring_centroid(largest[0])


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    gj = json.loads((root / "data" / "bd_districts.geojson").read_text(encoding="utf-8"))
    clim = json.loads((root / "data" / "district_climatology.json").read_text(encoding="utf-8"))
    by_shape = {d.shape_name.lower(): d for d in DISTRICTS.values()}

    all_entries = []
    extra_coords = []
    extra_indices = []

    for feat in gj["features"]:
        sname = str(feat["properties"]["shapeName"])
        lat, lon = _feature_centroid(feat["geometry"])
        core = by_shape.get(sname.lower())
        bn_name, basin = BN_NAMES_64.get(sname, (sname, "Bangladesh Basin"))

        if core:
            key = core.key
            entry = {
                "key": key,
                "name_en": core.name_en,
                "name_bn": core.name_bn,
                "shape_name": core.shape_name,
                "basin": core.basin,
                "river_name": core.river_name,
                "lat": core.lat,
                "lon": core.lon,
                "gauge_lat": core.gauge_lat,
                "gauge_lon": core.gauge_lon,
                "upstream_name": core.upstream_name,
                "upstream_lat": core.upstream_lat,
                "upstream_lon": core.upstream_lon,
                "elevation_m": core.elevation_m,
                "population": core.population,
                "cropland_ha": core.cropland_ha,
                "lowland_share": core.lowland_share,
                "danger_discharge_m3s": float(clim.get(key, {}).get("danger_threshold_m3s", core.danger_discharge_m3s)),
                "is_primary_basin": True,
            }
        else:
            key = sname.lower().replace("'", "").replace(" ", "_")
            # Upstream proxy ~0.35 deg north-northeast (general Bangladesh gradient)
            entry = {
                "key": key,
                "name_en": sname,
                "name_bn": bn_name,
                "shape_name": sname,
                "basin": basin,
                "river_name": f"{basin.split('/')[0].strip()} Reach",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "gauge_lat": round(lat, 4),
                "gauge_lon": round(lon, 4),
                "upstream_name": f"Upstream {sname}",
                "upstream_lat": round(lat + 0.35, 4),
                "upstream_lon": round(lon + 0.12, 4),
                "elevation_m": 12.0,
                "population": 1_850_000,
                "cropland_ha": 125_000,
                "lowland_share": 0.42,
                "danger_discharge_m3s": 250.0,
                "is_primary_basin": False,
            }
            extra_indices.append(len(all_entries))
            extra_coords.append((round(lat, 4), round(lon, 4)))

        all_entries.append(entry)

    print(f"Fetching DEM elevation & GloFAS thresholds for {len(extra_coords)} additional districts...")
    # Batch Elevation
    elev_resp = requests.get(
        "https://api.open-meteo.com/v1/elevation",
        params={
            "latitude": ",".join(str(c[0]) for c in extra_coords),
            "longitude": ",".join(str(c[1]) for c in extra_coords),
        },
        timeout=20,
    )
    elev_resp.raise_for_status()
    elevs = elev_resp.json()["elevation"]

    # Batch GloFAS 2015-2024 climatology (92nd percentile)
    flood_resp = requests.get(
        "https://flood-api.open-meteo.com/v1/flood",
        params={
            "latitude": ",".join(str(c[0]) for c in extra_coords),
            "longitude": ",".join(str(c[1]) for c in extra_coords),
            "daily": "river_discharge",
            "start_date": "2015-01-01",
            "end_date": "2024-12-31",
        },
        timeout=60,
    )
    flood_resp.raise_for_status()
    floods = flood_resp.json()

    for idx_in_extra, entry_idx in enumerate(extra_indices):
        all_entries[entry_idx]["elevation_m"] = round(max(1.0, float(elevs[idx_in_extra])), 1)
        q_vals = [v for v in floods[idx_in_extra]["daily"]["river_discharge"] if v is not None]
        if q_vals:
            p92 = float(np.percentile(q_vals, 92))
            all_entries[entry_idx]["danger_discharge_m3s"] = round(max(p92, 5.0), 1)

    out_path = root / "data" / "all_64_districts.json"
    out_path.write_text(json.dumps(all_entries, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(all_entries)} districts to {out_path}")


if __name__ == "__main__":
    main()
