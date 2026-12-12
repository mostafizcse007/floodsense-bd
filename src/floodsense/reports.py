"""Persistent user-submitted community field reports (no hardcoded fake entries)."""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .config import DISTRICTS
from .supabase_store import (
    is_supabase_enabled,
    sb_delete_report,
    sb_insert_report,
    sb_list_reports,
    sb_upvote_report,
)
from .weather_suite import load_all_64_districts

DHAKA = timezone(timedelta(hours=6))
_BASE_DATA = Path("/tmp/floodsense_data") if os.getenv("VERCEL") else Path(__file__).resolve().parents[2] / "data"
DEFAULT_REPORTS_PATH = _BASE_DATA / "community_reports.json"

VALID_STATUSES = {
    "water_rising": "Water Rising",
    "road_blocked": "Road Submerged",
    "embankment_risk": "Embankment Risk",
    "shelter_needed": "Boat Evacuation Needed",
    "heavy_rain": "Heavy Rain",
    "dense_fog": "Dense Fog",
    "crop_stress": "Crop / Cold Stress",
    "safe": "Normal / Passable",
}


def _ensure_store(path: Path | None = None) -> list[dict]:
    target = path or DEFAULT_REPORTS_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        target.write_text("[]", encoding="utf-8")
        return []
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def list_reports(district: str | None = None, path: Path | None = None) -> list[dict]:
    if path is None and is_supabase_enabled():
        return sb_list_reports(district=district)
    items = _ensure_store(path)
    if district:
        items = [r for r in items if r["district"] == district]
    return sorted(items, key=lambda r: r["created_at"], reverse=True)


def add_report(
    district: str,
    location_name: str,
    status: str,
    water_depth_cm: int,
    reporter_name: str,
    note: str,
    lat: float | None = None,
    lon: float | None = None,
    path: Path | None = None,
) -> dict:
    all_64 = {d["key"]: d for d in load_all_64_districts()}
    if district not in DISTRICTS and district not in all_64:
        raise KeyError(f"Unknown district '{district}'")
    if status not in VALID_STATUSES:
        raise ValueError(f"Invalid status '{status}'. Choose from: {', '.join(VALID_STATUSES)}")
    if not 0 <= water_depth_cm <= 1000:
        raise ValueError("water_depth_cm must be between 0 and 1000")

    d_info = all_64.get(district)
    d_name = d_info["name_en"] if d_info else DISTRICTS[district].name_en
    d_lat = d_info["lat"] if d_info else DISTRICTS[district].lat
    d_lon = d_info["lon"] if d_info else DISTRICTS[district].lon

    report = {
        "id": f"rep-{uuid.uuid4().hex[:6]}",
        "district": district,
        "location_name": location_name.strip() or f"{d_name} Field Point",
        "lat": float(lat if lat is not None else d_lat),
        "lon": float(lon if lon is not None else d_lon),
        "status": status,
        "water_depth_cm": int(water_depth_cm),
        "reporter_name": reporter_name.strip() or "Field Reporter",
        "note": note.strip(),
        "verified": False,
        "upvotes": 1,
        "created_at": datetime.now(DHAKA).isoformat(),
    }
    if path is None and is_supabase_enabled():
        return sb_insert_report(report)

    target = path or DEFAULT_REPORTS_PATH
    items = _ensure_store(target)
    items.insert(0, report)
    target.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
    return report


def upvote_report(report_id: str, path: Path | None = None) -> dict:
    if path is None and is_supabase_enabled():
        return sb_upvote_report(report_id)
    target = path or DEFAULT_REPORTS_PATH
    items = _ensure_store(target)
    for item in items:
        if item["id"] == report_id:
            item["upvotes"] = int(item.get("upvotes", 0)) + 1
            if item["upvotes"] >= 3:
                item["verified"] = True
            target.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
            return item
    raise KeyError(f"Report '{report_id}' not found")


def delete_report(report_id: str, path: Path | None = None) -> None:
    if path is None and is_supabase_enabled():
        sb_delete_report(report_id)
        return
    target = path or DEFAULT_REPORTS_PATH
    items = _ensure_store(target)
    filtered = [item for item in items if item["id"] != report_id]
    if len(filtered) == len(items):
        raise KeyError(f"Report '{report_id}' not found")
    target.write_text(json.dumps(filtered, indent=2, ensure_ascii=False), encoding="utf-8")
