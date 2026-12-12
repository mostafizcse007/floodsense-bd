"""Two-way Telegram Bot engine: deep-link subscribe, GPS/text lookup, and alert broadcast."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import os
from functools import lru_cache

import requests

from .alerts import (
    dispatch_telegram_alert,
    load_subscribers,
    register_subscriber,
    to_bangla_digits,
    unregister_subscriber,
)
from .model import TrainedModel
from .supabase_store import log_alert_event
from .weather_suite import (
    fetch_location_full_package,
    find_nearest_district,
    load_all_64_districts,
    search_bangladesh_places,
)

LEVEL_BN_MAP = {"High": "উচ্চ", "Medium": "মাঝারি", "Low": "কম"}


def get_bot_token() -> str:
    return os.getenv("TELEGRAM_BOT_TOKEN", "").strip()


def _link_signing_secret() -> bytes:
    secret = (
        os.getenv("ADMIN_API_KEY", "").strip()
        or get_bot_token()
        or "floodsense-bd-local-signing-key"
    )
    return secret.encode("utf-8")


def make_self_test_token(chat_id: str) -> str:
    """Create an HMAC-signed token bound to a Telegram chat_id for safe self-testing."""
    payload = base64.urlsafe_b64encode(str(chat_id).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(_link_signing_secret(), payload.encode("ascii"), hashlib.sha256).hexdigest()[:16]
    return f"fs_{payload}.{sig}"


def verify_self_test_token(token: str) -> str | None:
    """Verify an HMAC-signed self-test token and return its bound chat_id, or None."""
    raw = (token or "").strip()
    if not raw.startswith("fs_") or "." not in raw:
        return None
    body, sig = raw[3:].split(".", 1)
    expected = hmac.new(_link_signing_secret(), body.encode("ascii"), hashlib.sha256).hexdigest()[:16]
    if not hmac.compare_digest(sig, expected):
        return None
    padded = body + "=" * (-len(body) % 4)
    try:
        return base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
    except Exception:
        return None


@lru_cache(maxsize=1)
def get_bot_info() -> dict:
    token = get_bot_token()
    env_user = os.getenv("TELEGRAM_BOT_USERNAME", "").strip().lstrip("@")
    if not token:
        return {"configured": False, "username": env_user or None, "first_name": "FloodSense BD"}
    try:
        r = requests.get(f"https://api.telegram.org/bot{token}/getMe", timeout=6)
        if r.ok and r.json().get("ok"):
            res = r.json()["result"]
            return {
                "configured": True,
                "username": res.get("username") or env_user,
                "first_name": res.get("first_name", "FloodSense BD"),
            }
    except Exception:
        pass
    return {"configured": True, "username": env_user or None, "first_name": "FloodSense BD"}


def format_telegram_bulletin_bn(pkg: dict) -> str:
    loc = pkg["location"]
    cur = pkg["current"]
    fl = pkg["flood"]
    adv = pkg["advisories"]
    sh = pkg["shelters"][0] if pkg.get("shelters") else None

    lvl_bn = LEVEL_BN_MAP.get(fl["level"], fl["level"])
    prob_bn = to_bangla_digits(round(fl["probability"] * 100))
    temp_bn = to_bangla_digits(round(cur["temp_c"]))
    tmin_bn = to_bangla_digits(round(cur["temp_min_c"]))
    tmax_bn = to_bangla_digits(round(cur["temp_max_c"]))

    lines = [
        f"FloodSense BD — {loc['name_bn']} ({loc['district_name_bn']})",
        f"আবহাওয়া: {cur['weather_bn']} · {temp_bn}°সে. (সর্বোচ্চ {tmax_bn}° / সর্বনিম্ন {tmin_bn}°)",
        f"বন্যার ঝুঁকি (৪৮ ঘণ্টা): {lvl_bn} ({prob_bn}%)",
        f"শীত ও কুয়াশা: {adv['winter']['bn']}",
        f"স্প্রে ও ফসল: {adv['spray']['bn']}",
    ]
    if sh:
        lines.append(
            f"নিকটস্থ আশ্রয়কেন্দ্র: {sh['name_bn']} ({to_bangla_digits(sh['distance_km'])} কি.মি.)"
        )
    lines.append("জরুরি প্রয়োজনে ৯৯৯ নম্বরে কল করুন।")
    return "\n".join(lines)


def _resolve_district(query: str | None) -> dict:
    all_64 = load_all_64_districts()
    if query:
        q = query.strip().lower()
        for d in all_64:
            if d["key"] == q or d["name_en"].lower() == q or d["name_bn"] == query.strip():
                return d
        hits = search_bangladesh_places(query, limit=1)
        if hits:
            hit = hits[0]
            return find_nearest_district(hit["lat"], hit["lon"], prefer_name=hit["name"])
    return next((d for d in all_64 if d["key"] == "dhaka"), all_64[0])


async def send_district_bulletin(
    chat_id: str,
    district_key: str,
    model: TrainedModel | None = None,
    trigger_type: str = "dispatch",
) -> dict:
    all_64 = {d["key"]: d for d in load_all_64_districts()}
    if district_key not in all_64:
        raise KeyError(f"Unknown district '{district_key}'")
    d = all_64[district_key]
    pkg = fetch_location_full_package(
        lat=d["lat"],
        lon=d["lon"],
        name_en=d["name_en"],
        name_bn=d["name_bn"],
        model=model,
    )
    text_bn = format_telegram_bulletin_bn(pkg)
    res = dispatch_telegram_alert(chat_id, text_bn)
    res["district"] = district_key
    res["flood_level"] = pkg["flood"]["level"]
    res["winter_level"] = pkg["advisories"]["winter"]["level"]
    log_alert_event(
        chat_id=chat_id,
        district=district_key,
        trigger_type=trigger_type,
        flood_level=res["flood_level"],
        winter_level=res["winter_level"],
        delivered=bool(res.get("delivered")),
        message_preview=text_bn,
    )
    return res


async def send_self_test_alert(
    district_key: str,
    model: TrainedModel | None = None,
    token: str | None = None,
) -> dict:
    """Send a single test alert only to a verified self-test token holder, or return a safe preview."""
    all_64 = {d["key"]: d for d in load_all_64_districts()}
    if district_key not in all_64:
        raise KeyError(f"Unknown district '{district_key}'")
    d = all_64[district_key]
    pkg = fetch_location_full_package(
        lat=d["lat"],
        lon=d["lon"],
        name_en=d["name_en"],
        name_bn=d["name_bn"],
        model=model,
    )
    text_bn = format_telegram_bulletin_bn(pkg)
    cleaned_token = (token or "").strip()
    if not cleaned_token:
        return {
            "delivered": False,
            "mode": "preview",
            "requires_token": True,
            "district": district_key,
            "message": text_bn,
        }
    chat_id = verify_self_test_token(cleaned_token)
    if not chat_id:
        raise ValueError("Invalid or unverified Telegram link token. Send /token to @TellFloodBot to get yours.")
    disp = dispatch_telegram_alert(chat_id, text_bn)
    log_alert_event(
        chat_id=chat_id,
        district=district_key,
        trigger_type="test_self",
        flood_level=pkg["flood"]["level"],
        winter_level=pkg["advisories"]["winter"]["level"],
        delivered=bool(disp.get("delivered")),
        message_preview=text_bn,
    )
    return {
        "delivered": bool(disp.get("delivered")),
        "mode": disp.get("mode", "preview"),
        "requires_token": False,
        "district": district_key,
        "message": text_bn,
    }


async def broadcast_alerts(
    model: TrainedModel | None = None,
    trigger_mode: str = "alerts_only",
) -> dict:
    """Evaluate all subscribed farmers and send alerts when Flood/Winter/Spray warning triggers (or all)."""
    subs = load_subscribers()
    all_64 = {d["key"]: d for d in load_all_64_districts()}
    results = []
    sent_count = 0
    skipped_count = 0

    pkg_cache: dict[str, dict] = {}
    for sub in subs:
        d_key = sub.get("district", "dhaka")
        d = all_64.get(d_key) or next(iter(all_64.values()))
        if d["key"] not in pkg_cache:
            pkg_cache[d["key"]] = fetch_location_full_package(
                lat=d["lat"], lon=d["lon"], name_en=d["name_en"], name_bn=d["name_bn"], model=model
            )
        pkg = pkg_cache[d["key"]]
        should_notify = (
            trigger_mode == "all"
            or pkg["flood"]["level"] != "Low"
            or pkg["advisories"]["winter"]["level"] != "Low"
            or pkg["advisories"]["spray"]["status"] == "Avoid"
        )
        if not should_notify:
            skipped_count += 1
            results.append({"chat_id": sub["chat_id"], "district": d["key"], "status": "skipped_normal"})
            continue

        text_bn = format_telegram_bulletin_bn(pkg)
        disp = dispatch_telegram_alert(sub["chat_id"], text_bn)
        log_alert_event(
            chat_id=sub["chat_id"],
            district=d["key"],
            trigger_type="broadcast",
            flood_level=pkg["flood"]["level"],
            winter_level=pkg["advisories"]["winter"]["level"],
            delivered=bool(disp.get("delivered")),
            message_preview=text_bn,
        )
        sent_count += 1
        results.append(
            {
                "chat_id": sub["chat_id"],
                "district": d["key"],
                "status": "sent" if disp.get("delivered") else "preview",
                "message": text_bn,
            }
        )

    return {
        "total_subscribers": len(subs),
        "dispatched": sent_count,
        "skipped_normal": skipped_count,
        "bot_configured": bool(get_bot_token()),
        "results": results,
    }


def _dispatch_place_lookup(
    chat_id: str,
    query: str,
    model: TrainedModel | None,
    trigger_type: str,
) -> dict | None:
    hits = search_bangladesh_places(query, limit=1)
    if not hits:
        return None
    h = hits[0]
    pkg = fetch_location_full_package(
        h["lat"], h["lon"], name_en=h["name"], name_bn=h["name_bn"], model=model
    )
    text_bn = format_telegram_bulletin_bn(pkg)
    disp = dispatch_telegram_alert(chat_id, text_bn)
    log_alert_event(
        chat_id=chat_id,
        district=pkg["location"]["nearest_district"],
        trigger_type=trigger_type,
        flood_level=pkg["flood"]["level"],
        winter_level=pkg["advisories"]["winter"]["level"],
        delivered=bool(disp.get("delivered")),
        message_preview=text_bn,
    )
    return disp


async def handle_telegram_update(update: dict, model: TrainedModel | None = None) -> dict:
    """Process an incoming Telegram Bot update (/start, /weather, /set, /stop, or GPS location)."""
    msg = update.get("message") or update.get("edited_message")
    if not msg:
        return {"ok": True, "ignored": True}

    chat_id = str(msg["chat"]["id"])
    sender_name = msg["chat"].get("first_name") or msg["chat"].get("username") or chat_id
    loc = msg.get("location")

    if loc:
        lat, lon = float(loc["latitude"]), float(loc["longitude"])
        nearest = find_nearest_district(lat, lon)
        register_subscriber(chat_id, nearest["key"], role="farmer", name=sender_name)
        pkg = fetch_location_full_package(lat, lon, model=model)
        text_bn = format_telegram_bulletin_bn(pkg)
        disp = dispatch_telegram_alert(chat_id, text_bn)
        log_alert_event(
            chat_id=chat_id,
            district=nearest["key"],
            trigger_type="gps",
            flood_level=pkg["flood"]["level"],
            winter_level=pkg["advisories"]["winter"]["level"],
            delivered=bool(disp.get("delivered")),
            message_preview=text_bn,
        )
        return disp

    text = (msg.get("text") or "").strip()
    if text.startswith("/start"):
        arg = text[6:].strip()
        if arg.startswith("district_"):
            arg = arg[len("district_") :]
        d = _resolve_district(arg or "dhaka")
        register_subscriber(chat_id, d["key"], role="farmer", name=sender_name)
        res = await send_district_bulletin(chat_id, d["key"], model=model, trigger_type="start")
        res["self_test_token"] = make_self_test_token(chat_id)
        return res

    if text.startswith("/token"):
        tok = make_self_test_token(chat_id)
        return dispatch_telegram_alert(
            chat_id,
            f"আপনার ব্যক্তিগত FloodSense BD টেস্ট টোকেন:\n{tok}\nওয়েবসাইটে 'Send test alert' বক্সে এটি ব্যবহার করতে পারেন।",
        )

    if text.startswith("/set"):
        arg = text[4:].strip()
        d = _resolve_district(arg)
        register_subscriber(chat_id, d["key"], role="farmer", name=sender_name)
        return await send_district_bulletin(chat_id, d["key"], model=model, trigger_type="set")

    if text.startswith("/weather") or text.startswith("/abohawa"):
        arg = text.split(" ", 1)[1].strip() if " " in text else "dhaka"
        disp = _dispatch_place_lookup(chat_id, arg, model, trigger_type="weather_cmd")
        if disp is not None:
            return disp

    if text.startswith("/stop"):
        unregister_subscriber(chat_id)
        return dispatch_telegram_alert(
            chat_id,
            "FloodSense BD সতর্কতা বন্ধ করা হয়েছে। পুনরায় চালু করতে /start লিখুন।",
        )

    # Plain district name lookup
    if text and not text.startswith("/"):
        disp = _dispatch_place_lookup(chat_id, text, model, trigger_type="text_lookup")
        if disp is not None:
            return disp

    help_bn = (
        "FloodSense BD বট কমান্ড:\n"
        "/start sunamganj — জেলার সতর্কতায় নিবন্ধন করুন\n"
        "/weather rajshahi — যেকোনো জেলার আবহাওয়া ও বন্যা দেখুন\n"
        "/stop — সতর্কতা বন্ধ করুন"
    )
    return dispatch_telegram_alert(chat_id, help_bn)


async def telegram_polling_loop(model: TrainedModel | None = None) -> None:
    """Background long-polling loop when TELEGRAM_BOT_TOKEN is set locally."""
    token = get_bot_token()
    if not token:
        return
    try:
        await asyncio.to_thread(
            requests.post,
            f"https://api.telegram.org/bot{token}/deleteWebhook",
            timeout=10,
        )
    except Exception:
        pass
    offset = 0
    while True:
        try:
            resp = await asyncio.to_thread(
                requests.get,
                f"https://api.telegram.org/bot{token}/getUpdates",
                params={"offset": offset, "timeout": 20},
                timeout=25,
            )
            if resp.ok:
                data = resp.json()
                for upd in data.get("result", []):
                    offset = upd["update_id"] + 1
                    await handle_telegram_update(upd, model=model)
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(5)
        await asyncio.sleep(0.5)
