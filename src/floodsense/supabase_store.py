"""Lightweight Supabase PostgREST persistence adapter for FloodSense BD.

Handles persistent storage for Telegram subscribers, crowdsourced field reports,
alert dispatch audit logs, and forecast telemetry snapshots without bloating
serverless bundle size.
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Any

import requests

DHAKA = timezone(timedelta(hours=6))


def _supabase_url() -> str:
    return os.getenv("SUPABASE_URL", "").strip().rstrip("/")


def _supabase_key() -> str:
    return (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_KEY", "").strip()
    )


def _backend_secret() -> str:
    return os.getenv("FLOODSENSE_DB_SECRET", "").strip()


def is_supabase_enabled() -> bool:
    """Enable Supabase whenever configured outside isolated pytest runs."""
    if os.getenv("PYTEST_CURRENT_TEST") and os.getenv("FLOODSENSE_FORCE_SUPABASE") != "1":
        return False
    return bool(_supabase_url() and _supabase_key())


def _headers(prefer: str | None = None) -> dict[str, str]:
    key = _supabase_key()
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    secret = _backend_secret()
    if secret:
        headers["x-floodsense-secret"] = secret
    if prefer:
        headers["Prefer"] = prefer
    return headers


def _rest_url(table: str) -> str:
    return f"{_supabase_url()}/rest/v1/{table}"


def _request(
    method: str,
    table: str,
    *,
    params: dict[str, Any] | None = None,
    payload: Any = None,
    prefer: str | None = None,
    timeout: float = 10.0,
) -> Any:
    resp = requests.request(
        method,
        _rest_url(table),
        headers=_headers(prefer=prefer),
        params=params,
        json=payload,
        timeout=timeout,
    )
    resp.raise_for_status()
    return resp.json() if resp.text.strip() else []


# ---- Telegram Subscribers -------------------------------------------------------------


def sb_list_subscribers() -> list[dict]:
    rows = _request(
        "GET",
        "telegram_subscribers",
        params={
            "select": "chat_id,district,role,name,language,active,last_alert_at,created_at,updated_at",
            "active": "eq.true",
            "order": "created_at.desc",
        },
    )
    return [
        {
            "chat_id": str(r["chat_id"]),
            "district": r["district"],
            "role": r.get("role", "farmer"),
            "name": r.get("name") or str(r["chat_id"]),
            "language": r.get("language", "bn"),
            "created_at": r.get("created_at"),
        }
        for r in rows
    ]


def sb_upsert_subscriber(
    chat_id: str,
    district: str,
    role: str = "farmer",
    name: str | None = None,
) -> dict:
    now_iso = datetime.now(DHAKA).isoformat()
    payload = {
        "chat_id": str(chat_id),
        "district": district,
        "role": role,
        "name": name or str(chat_id),
        "active": True,
        "updated_at": now_iso,
    }
    rows = _request(
        "POST",
        "telegram_subscribers",
        params={"on_conflict": "chat_id"},
        payload=payload,
        prefer="resolution=merge-duplicates,return=representation",
    )
    row = rows[0] if rows else payload
    return {
        "chat_id": str(row["chat_id"]),
        "district": row["district"],
        "role": row.get("role", role),
        "name": row.get("name") or str(row["chat_id"]),
    }


def sb_delete_subscriber(chat_id: str) -> bool:
    rows = _request(
        "DELETE",
        "telegram_subscribers",
        params={"chat_id": f"eq.{chat_id}"},
        prefer="return=representation",
    )
    return len(rows) > 0


# ---- Community Reports ----------------------------------------------------------------


def sb_list_reports(district: str | None = None) -> list[dict]:
    params: dict[str, Any] = {
        "select": "id,district,location_name,lat,lon,status,water_depth_cm,reporter_name,note,verified,upvotes,created_at",
        "order": "created_at.desc",
        "limit": "200",
    }
    if district:
        params["district"] = f"eq.{district}"
    return _request("GET", "community_reports", params=params)


def sb_insert_report(report: dict) -> dict:
    rows = _request(
        "POST",
        "community_reports",
        payload=report,
        prefer="return=representation",
    )
    return rows[0] if rows else report


def sb_upvote_report(report_id: str) -> dict:
    existing = _request(
        "GET",
        "community_reports",
        params={"select": "id,upvotes,verified", "id": f"eq.{report_id}", "limit": "1"},
    )
    if not existing:
        raise KeyError(f"Report '{report_id}' not found")
    cur = existing[0]
    new_votes = int(cur.get("upvotes", 0)) + 1
    rows = _request(
        "PATCH",
        "community_reports",
        params={"id": f"eq.{report_id}"},
        payload={"upvotes": new_votes, "verified": new_votes >= 3},
        prefer="return=representation",
    )
    if not rows:
        raise KeyError(f"Report '{report_id}' not found")
    return rows[0]


def sb_delete_report(report_id: str) -> None:
    rows = _request(
        "DELETE",
        "community_reports",
        params={"id": f"eq.{report_id}"},
        prefer="return=representation",
    )
    if not rows:
        raise KeyError(f"Report '{report_id}' not found")


# ---- Alert Audit Logs & Forecast Snapshots (Future Analytics & Retraining) ------------


def log_alert_event(
    *,
    chat_id: str | None,
    district: str,
    trigger_type: str,
    flood_level: str | None = None,
    winter_level: str | None = None,
    delivered: bool = False,
    message_preview: str | None = None,
) -> None:
    """Best-effort audit record for dispatched alerts; never raises on telemetry failure."""
    if not is_supabase_enabled():
        return
    try:
        _request(
            "POST",
            "alert_logs",
            payload={
                "chat_id": str(chat_id) if chat_id is not None else None,
                "district": district,
                "trigger_type": trigger_type,
                "flood_level": flood_level,
                "winter_level": winter_level,
                "delivered": bool(delivered),
                "message_preview": (message_preview or "")[:500] or None,
            },
            prefer="return=minimal",
            timeout=5.0,
        )
        if delivered and chat_id is not None:
            _request(
                "PATCH",
                "telegram_subscribers",
                params={"chat_id": f"eq.{chat_id}"},
                payload={"last_alert_at": datetime.now(DHAKA).isoformat()},
                prefer="return=minimal",
                timeout=5.0,
            )
    except Exception:
        pass


def log_forecast_snapshot(
    *,
    district: str,
    flood_probability: float | None,
    flood_level: str | None,
    discharge_m3s: float | None,
    rain_24h_mm: float | None,
    temp_c: float | None,
    source: str = "location_api",
) -> None:
    """Best-effort telemetry snapshot for future forecast accuracy verification."""
    if not is_supabase_enabled():
        return
    try:
        _request(
            "POST",
            "forecast_snapshots",
            payload={
                "district": district,
                "flood_probability": flood_probability,
                "flood_level": flood_level,
                "discharge_m3s": discharge_m3s,
                "rain_24h_mm": rain_24h_mm,
                "temp_c": temp_c,
                "source": source,
            },
            prefer="return=minimal",
            timeout=5.0,
        )
    except Exception:
        pass


def sb_list_alert_logs(limit: int = 50) -> list[dict]:
    if not is_supabase_enabled():
        return []
    return _request(
        "GET",
        "alert_logs",
        params={
            "select": "id,chat_id,district,trigger_type,flood_level,winter_level,delivered,created_at",
            "order": "created_at.desc",
            "limit": str(max(1, min(limit, 200))),
        },
    )


def sb_list_forecast_snapshots(district: str | None = None, limit: int = 50) -> list[dict]:
    if not is_supabase_enabled():
        return []
    params: dict[str, Any] = {
        "select": "id,district,flood_probability,flood_level,discharge_m3s,rain_24h_mm,temp_c,source,recorded_at",
        "order": "recorded_at.desc",
        "limit": str(max(1, min(limit, 200))),
    }
    if district:
        params["district"] = f"eq.{district}"
    return _request("GET", "forecast_snapshots", params=params)
