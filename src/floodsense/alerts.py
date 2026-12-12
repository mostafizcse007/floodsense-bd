"""Community-friendly early-warning messages (Bangla/English), Bangla TTS voice alerts, and Telegram dispatch."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
from pathlib import Path

import edge_tts
import requests

from .config import DISTRICTS

_BN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")

DISCLAIMER_BN = (
    "এটি একটি সিদ্ধান্ত-সহায়ক পূর্বাভাস। সরকারি বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্রের (FFWC) "
    "সতর্কবার্তা অনুসরণ করুন। জরুরি সহায়তার জন্য ৯৯৯ নম্বরে ফোন করুন।"
)
DISCLAIMER_EN = (
    "This is a decision-support forecast. Follow official FFWC warnings. "
    "For emergency help, call 999."
)

_BASE_DATA = Path("/tmp/floodsense_data") if os.getenv("VERCEL") else Path(__file__).resolve().parents[2] / "data"
AUDIO_CACHE_DIR = _BASE_DATA / "audio_cache"
SUBSCRIBERS_PATH = _BASE_DATA / "telegram_subscribers.json"


def to_bangla_digits(value: int | float | str) -> str:
    return str(value).translate(_BN_DIGITS)


def build_alert_bn(district_key: str, level: str, horizon_hours: int = 48) -> str:
    name = DISTRICTS[district_key].name_bn
    h = to_bangla_digits(horizon_hours)
    if level == "High":
        body = (
            f"{name}: সতর্কতা! আগামী {h} ঘণ্টায় বন্যার ঝুঁকি বেশি। গবাদিপশু, শুকনো খাবার, "
            "বিশুদ্ধ পানি, ওষুধ ও জরুরি কাগজপত্র নিরাপদ উঁচু স্থানে সরিয়ে নিন। "
            "স্থানীয় প্রশাসনের নির্দেশনা মেনে চলুন।"
        )
    elif level == "Medium":
        body = (
            f"{name}: আগামী {h} ঘণ্টায় বন্যার ঝুঁকি মাঝারি। নদীর পানির স্তরের দিকে নজর রাখুন "
            "এবং জরুরি জিনিসপত্র প্রস্তুত রাখুন।"
        )
    elif level == "Low":
        body = f"{name}: আগামী {h} ঘণ্টায় বন্যার ঝুঁকি কম। তবে আবহাওয়ার খবর নিয়মিত শুনুন।"
    else:
        raise ValueError(f"Unknown risk level: {level}")
    return f"{body}\n{DISCLAIMER_BN}"


def build_alert_en(district_key: str, level: str, horizon_hours: int = 48) -> str:
    name = DISTRICTS[district_key].name_en
    if level == "High":
        body = (
            f"{name}: WARNING. High flood risk in the next {horizon_hours} hours. Move livestock, "
            "dry food, clean water, medicine and documents to safe high ground and follow local authorities."
        )
    elif level == "Medium":
        body = (
            f"{name}: Moderate flood risk in the next {horizon_hours} hours. Watch river levels "
            "and keep emergency supplies ready."
        )
    elif level == "Low":
        body = f"{name}: Low flood risk in the next {horizon_hours} hours. Keep following weather updates."
    else:
        raise ValueError(f"Unknown risk level: {level}")
    return f"{body}\n{DISCLAIMER_EN}"


def build_role_alerts(
    district_key: str,
    level: str,
    probability: float,
    discharge_m3s: float,
    danger_m3s: float,
    upstream_rain_24h: float,
    shelter_name_bn: str | None = None,
    shelter_name_en: str | None = None,
    shelter_dist_km: float | None = None,
) -> dict[str, dict[str, str]]:
    """Build telemetry-rich Bangla and English action alerts tailored to household, farmer, and responder."""
    d = DISTRICTS[district_key]
    pct_bn = to_bangla_digits(round(probability * 100))
    pct_en = f"{round(probability * 100)}%"
    up_bn = to_bangla_digits(round(upstream_rain_24h))
    up_en = f"{round(upstream_rain_24h)} mm"
    q_bn = to_bangla_digits(round(discharge_m3s))
    q_en = f"{round(discharge_m3s):,} m³/s"

    shelter_line_bn = (
        f" নিকটস্থ নিরাপদ আশ্রয়কেন্দ্র: {shelter_name_bn} ({to_bangla_digits(shelter_dist_km)} কি.মি.)।"
        if shelter_name_bn and shelter_dist_km is not None
        else ""
    )
    shelter_line_en = (
        f" Nearest safe shelter: {shelter_name_en} ({shelter_dist_km} km away)."
        if shelter_name_en and shelter_dist_km is not None
        else ""
    )

    if level == "High":
        return {
            "household": {
                "bn": (
                    f"জরুরি সতর্কতা — {d.name_bn}! আগামী ৪৮ ঘণ্টায় {d.river_name}-এ বন্যার ঝুঁকি {pct_bn}%। "
                    f"উজানে ({d.upstream_name}) {up_bn} মি.মি. বৃষ্টি ও নদী প্রবাহ {q_bn} ঘনমি./সে. পৌঁছেছে। "
                    f"পরিবারের বয়স্ক, শিশু, বিশুদ্ধ পানি, শুকনো খাবার ও জরুরি কাগজপত্র নিয়ে দ্রুত উঁচু স্থানে যান।{shelter_line_bn}"
                ),
                "en": (
                    f"URGENT WARNING — {d.name_en}: {pct_en} flood probability over the next 48h. "
                    f"Upstream ({d.upstream_name}) received {up_en} in 24h; {d.river_name} flow is {q_en}. "
                    f"Move children, elderly, clean water, dry food, and documents to high ground immediately.{shelter_line_en}"
                ),
            },
            "farmer": {
                "bn": (
                    f"কৃষক সতর্কতা — {d.name_bn}: বন্যার ঝুঁকি {pct_bn}%। পাকা বা আধা-পাকা ধান দ্রুত কেটে উঁচু মাচায় তুলুন। "
                    f"গবাদিপশু ও হাঁস-মুরগি উঁচু বাঁধে সরিয়ে নিন এবং বীজতলা ও সার নিরাপদ স্থানে রাখুন।{shelter_line_bn}"
                ),
                "en": (
                    f"FARMER ADVISORY — {d.name_en}: {pct_en} flood risk. Harvest ripe paddy immediately, "
                    f"relocate cattle and poultry to elevated embankments, and secure seeds and fertilizer above flood line."
                ),
            },
            "ngo_responder": {
                "bn": (
                    f"জরুরি সাড়া নির্দেশিকা — {d.name_bn}: ঝুঁকি {pct_bn}%, নদী প্রবাহ {q_bn} ঘনমি./সে.। "
                    f"উদ্ধার নৌকা, পানি বিশুদ্ধকরণ ট্যাবলেট ও শুকনো খাবারের প্যাকেট আগাম মোতায়েন করুন।{shelter_line_bn}"
                ),
                "en": (
                    f"RESPONDER BRIEF — {d.name_en}: {pct_en} risk ({q_en}, danger threshold {round(danger_m3s):,} m³/s). "
                    f"Pre-position rescue boats, water purification tablets, and dry ration packs now.{shelter_line_en}"
                ),
            },
        }
    if level == "Medium":
        return {
            "household": {
                "bn": (
                    f"সতর্ক বার্তা — {d.name_bn}: আগামী ৪৮ ঘণ্টায় বন্যার ঝুঁকি মাঝারি ({pct_bn}%)। "
                    f"উজানে {up_bn} মি.মি. বৃষ্টি হয়েছে। টর্চলাইট, শুকনো খাবার, স্যালাইন ও মোবাইল চার্জ প্রস্তুত রাখুন।{shelter_line_bn}"
                ),
                "en": (
                    f"WATCH ADVISORY — {d.name_en}: Moderate flood risk ({pct_en}) in next 48h with {up_en} upstream rain. "
                    f"Keep emergency kit, drinking water, oral saline, and power banks ready.{shelter_line_en}"
                ),
            },
            "farmer": {
                "bn": (
                    f"কৃষি পরামর্শ — {d.name_bn}: ঝুঁকি {pct_bn}%। নিচু জমির ফসল কাটার প্রস্তুতি নিন এবং পুকুরের পাড় জাল দিয়ে সুরক্ষিত করুন।"
                ),
                "en": (
                    f"FARMER WATCH — {d.name_en}: {pct_en} risk. Prepare early harvest for low-lying fields and secure fishpond embankments with nets."
                ),
            },
            "ngo_responder": {
                "bn": (
                    f"প্রস্তুতি বার্তা — {d.name_bn}: মাঝারি ঝুঁকি ({pct_bn}%)। স্থানীয় স্বেচ্ছাসেবক দল ও আশ্রয়কেন্দ্রের চাবি প্রস্তুত রাখুন।"
                ),
                "en": (
                    f"RESPONDER WATCH — {d.name_en}: Moderate risk ({pct_en}). Put union volunteers and shelter caretakers on standby."
                ),
            },
        }
    return {
        "household": {
            "bn": f"স্বাভাবিক অবস্থা — {d.name_bn}: আগামী ৪৮ ঘণ্টায় বন্যার ঝুঁকি কম ({pct_bn}%)। তবে নিয়মিত আবহাওয়ার খবর শুনুন।",
            "en": f"NORMAL STATUS — {d.name_en}: Low flood risk ({pct_en}) over the next 48h. Continue monitoring daily bulletins.",
        },
        "farmer": {
            "bn": f"কৃষি বার্তা — {d.name_bn}: বন্যার ঝুঁকি কম ({pct_bn}%)। স্বাভাবিক কৃষি কাজ চালিয়ে যান।",
            "en": f"FARMER STATUS — {d.name_en}: Low flood risk ({pct_en}). Normal field operations safe.",
        },
        "ngo_responder": {
            "bn": f"পর্যবেক্ষণ — {d.name_bn}: ঝুঁকি কম ({pct_bn}%)। নিয়মিত নদী প্রবাহ পর্যবেক্ষণ চলছে।",
            "en": f"RESPONDER STATUS — {d.name_en}: Low risk ({pct_en}). Routine hydrological monitoring active.",
        },
    }


async def synthesize_bangla_voice(text_bn: str, voice: str = "bn-BD-NabanitaNeural") -> Path:
    """Synthesize a crisp Bangla MP3 voice alert via edge-tts, cached by content hash."""
    AUDIO_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(f"{voice}:{text_bn}".encode("utf-8")).hexdigest()[:16]
    out_path = AUDIO_CACHE_DIR / f"alert_{digest}.mp3"
    if out_path.exists() and out_path.stat().st_size > 1000:
        return out_path
    comm = edge_tts.Communicate(text_bn, voice=voice, rate="-4%")
    await comm.save(str(out_path))
    return out_path


def synthesize_bangla_voice_sync(text_bn: str, voice: str = "bn-BD-NabanitaNeural") -> Path:
    return asyncio.run(synthesize_bangla_voice(text_bn, voice=voice))


def load_subscribers(path: Path | None = None) -> list[dict]:
    target = path or SUBSCRIBERS_PATH
    if not target.exists():
        return []
    return json.loads(target.read_text(encoding="utf-8"))


def register_subscriber(
    chat_id: str,
    district: str,
    role: str = "farmer",
    name: str | None = None,
    path: Path | None = None,
) -> dict:
    target = path or SUBSCRIBERS_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    subs = load_subscribers(target)
    subs = [s for s in subs if str(s["chat_id"]) != str(chat_id)]
    entry = {
        "chat_id": str(chat_id),
        "district": district,
        "role": role,
        "name": name or str(chat_id),
    }
    subs.append(entry)
    target.write_text(json.dumps(subs, indent=2, ensure_ascii=False), encoding="utf-8")
    return entry


def unregister_subscriber(chat_id: str, path: Path | None = None) -> bool:
    target = path or SUBSCRIBERS_PATH
    subs = load_subscribers(target)
    kept = [s for s in subs if str(s["chat_id"]) != str(chat_id)]
    if len(kept) == len(subs):
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(kept, indent=2, ensure_ascii=False), encoding="utf-8")
    return True


def dispatch_telegram_alert(chat_id: str, text_bn: str, audio_path: Path | None = None) -> dict:
    """Send a Bangla alert + optional voice MP3 via Telegram Bot API if TELEGRAM_BOT_TOKEN is configured."""
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return {
            "delivered": False,
            "mode": "preview",
            "reason": "TELEGRAM_BOT_TOKEN not set; returning formatted payload preview.",
            "chat_id": chat_id,
            "message": text_bn,
        }
    base = f"https://api.telegram.org/bot{token}"
    msg_resp = requests.post(
        f"{base}/sendMessage",
        json={"chat_id": chat_id, "text": text_bn},
        timeout=15,
    )
    msg_resp.raise_for_status()
    voice_sent = False
    if audio_path and audio_path.exists():
        with open(audio_path, "rb") as f:
            v_resp = requests.post(
                f"{base}/sendAudio",
                data={"chat_id": chat_id, "title": "FloodSense BD Warning"},
                files={"audio": f},
                timeout=20,
            )
            voice_sent = v_resp.ok
    return {"delivered": True, "mode": "live", "chat_id": chat_id, "voice_sent": voice_sent}
