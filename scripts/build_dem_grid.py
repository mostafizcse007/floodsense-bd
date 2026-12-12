"""Sample real SRTM/Copernicus DEM elevations inside each monitored district polygon via Open-Meteo Elevation API."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from floodsense.config import DISTRICTS

ELEV_URL = "https://api.open-meteo.com/v1/elevation"


def _point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def _point_in_feature(lon: float, lat: float, geometry: dict) -> bool:
    gtype = geometry["type"]
    coords = geometry["coordinates"]
    if gtype == "Polygon":
        return _point_in_ring(lon, lat, coords[0])
    if gtype == "MultiPolygon":
        return any(_point_in_ring(lon, lat, poly[0]) for poly in coords)
    return False


def _bbox(geometry: dict) -> tuple[float, float, float, float]:
    pts = []
    if geometry["type"] == "Polygon":
        pts = geometry["coordinates"][0]
    else:
        for poly in geometry["coordinates"]:
            pts.extend(poly[0])
    lons = [p[0] for p in pts]
    lats = [p[1] for p in pts]
    return min(lons), max(lons), min(lats), max(lats)


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    gj = json.loads((root / "data" / "bd_districts.geojson").read_text(encoding="utf-8"))
    by_shape = {d.shape_name.lower(): d for d in DISTRICTS.values()}

    candidates: list[dict] = []
    for feat in gj["features"]:
        sname = str(feat["properties"].get("shapeName", "")).lower()
        d = by_shape.get(sname)
        if not d:
            continue
        min_lon, max_lon, min_lat, max_lat = _bbox(feat["geometry"])
        # Sample a regular grid inside bbox and keep points inside polygon
        lons = np.linspace(min_lon + 0.02, max_lon - 0.02, 7)
        lats = np.linspace(min_lat + 0.02, max_lat - 0.02, 7)
        pts_in = []
        for la in lats:
            for lo in lons:
                if _point_in_feature(float(lo), float(la), feat["geometry"]):
                    pts_in.append((round(float(la), 4), round(float(lo), 4)))
        if not pts_in:
            pts_in.append((d.lat, d.lon))
        for la, lo in pts_in[:28]:
            candidates.append({"district": d.key, "lat": la, "lon": lo})

    print(f"Sampling real DEM elevation for {len(candidates)} points across 14 districts...")
    # Query in chunks of 90 coordinates (Open-Meteo Elevation API accepts up to 100 per request)
    elevations: list[float] = []
    for i in range(0, len(candidates), 90):
        chunk = candidates[i : i + 90]
        resp = requests.get(
            ELEV_URL,
            params={
                "latitude": ",".join(str(p["lat"]) for p in chunk),
                "longitude": ",".join(str(p["lon"]) for p in chunk),
            },
            timeout=20,
        )
        resp.raise_for_status()
        elevations.extend(resp.json()["elevation"])
        time.sleep(0.4)

    for p, el in zip(candidates, elevations):
        p["elevation_m"] = round(float(el), 1)

    # Compute district elevation percentiles so inundation threshold is physically grounded per district
    by_dist: dict[str, list[dict]] = {}
    for p in candidates:
        by_dist.setdefault(p["district"], []).append(p)

    summary = {}
    for k, pts in by_dist.items():
        vals = sorted(pt["elevation_m"] for pt in pts)
        p25 = float(np.percentile(vals, 25))
        p50 = float(np.percentile(vals, 50))
        p75 = float(np.percentile(vals, 75))
        for pt in pts:
            # Normalized low-lying vulnerability (1.0 = lowest point in district, 0.0 = high ground)
            span = max(p75 - vals[0], 2.0)
            pt["vulnerability"] = round(float(np.clip((p75 - pt["elevation_m"]) / span, 0.0, 1.0)), 2)
        summary[k] = {
            "count": len(pts),
            "min_m": vals[0],
            "p25_m": round(p25, 1),
            "median_m": round(p50, 1),
            "p75_m": round(p75, 1),
        }

    out = {"summary": summary, "points": candidates}
    out_path = root / "data" / "dem_flood_grid.json"
    out_path.write_text(json.dumps(out), encoding="utf-8")
    print(f"Saved {len(candidates)} DEM points to {out_path}")


if __name__ == "__main__":
    main()
