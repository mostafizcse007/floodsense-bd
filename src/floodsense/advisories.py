"""Single unified farmer advisory engine (flood + weather + spray + seasonal).

All hero status summaries, spraying windows, seasonal advisories, and action
items are computed from the exact same weather + hydrology inputs so UI cards
never contradict each other.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .alerts import to_bangla_digits

DHAKA = timezone(timedelta(hours=6))

# Explicit agricultural spraying limits
SPRAY_ACTIVE_RAIN_MM = 0.5
SPRAY_AVOID_WIND_KMH = 15.0
SPRAY_AVOID_GUST_KMH = 25.0
SPRAY_AVOID_RAIN_PROB = 50
SPRAY_CAUTION_WIND_KMH = 11.0
SPRAY_CAUTION_GUST_KMH = 18.0
SPRAY_CAUTION_RAIN_PROB = 30


def compute_unified_advisories(
    *,
    temp_c: float,
    temp_min_c: float,
    temp_max_c: float,
    dew_point_c: float,
    humidity: int,
    visibility_km: float,
    precipitation_mm: float,
    wind_kmh: float,
    wind_gusts_kmh: float,
    rain_prob_today: int,
    weather_kind: str,
    rain_24h: float,
    forecast_rain_48h: float,
    flood_level: str,
    flood_probability: float,
    month: int | None = None,
    is_replay: bool = False,
) -> dict:
    """Compute mutually consistent farming_status, spray, seasonal, and action_items."""
    active_month = month if month is not None else datetime.now(DHAKA).month

    # 1. Spraying window evaluation with exact threshold citations
    if precipitation_mm > SPRAY_ACTIVE_RAIN_MM:
        spray_status = "Avoid"
        reason_en = f"active rain {precipitation_mm:.1f} mm > {SPRAY_ACTIVE_RAIN_MM} mm limit"
        reason_bn = f"চলমান বৃষ্টি {to_bangla_digits(round(precipitation_mm, 1))} মি.মি. (> {to_bangla_digits(SPRAY_ACTIVE_RAIN_MM)} মি.মি. সীমা)"
        spray_en = f"Avoid spraying today ({reason_en})."
        spray_bn = f"আজ স্প্রে করবেন না ({reason_bn})।"
    elif wind_gusts_kmh >= SPRAY_AVOID_GUST_KMH:
        spray_status = "Avoid"
        reason_en = f"wind gusts {wind_gusts_kmh:.1f} km/h >= {int(SPRAY_AVOID_GUST_KMH)} km/h limit"
        reason_bn = f"দমকা হাওয়া {to_bangla_digits(round(wind_gusts_kmh, 1))} কি.মি./ঘণ্টা (>= {to_bangla_digits(int(SPRAY_AVOID_GUST_KMH))} কি.মি./ঘণ্টা সীমা)"
        spray_en = f"Avoid spraying fertilizer or pesticides ({reason_en})."
        spray_bn = f"সার বা কীটনাশক স্প্রে করবেন না ({reason_bn})।"
    elif wind_kmh >= SPRAY_AVOID_WIND_KMH:
        spray_status = "Avoid"
        reason_en = f"wind {wind_kmh:.1f} km/h >= {int(SPRAY_AVOID_WIND_KMH)} km/h limit"
        reason_bn = f"বাতাসের গতি {to_bangla_digits(round(wind_kmh, 1))} কি.মি./ঘণ্টা (>= {to_bangla_digits(int(SPRAY_AVOID_WIND_KMH))} কি.মি./ঘণ্টা সীমা)"
        spray_en = f"Avoid spraying today ({reason_en})."
        spray_bn = f"আজ স্প্রে করবেন না ({reason_bn})।"
    elif rain_prob_today >= SPRAY_AVOID_RAIN_PROB:
        spray_status = "Avoid"
        reason_en = f"peak rain chance {rain_prob_today}% >= {SPRAY_AVOID_RAIN_PROB}% limit"
        reason_bn = f"সর্বোচ্চ বৃষ্টির সম্ভাবনা {to_bangla_digits(rain_prob_today)}% (>= {to_bangla_digits(SPRAY_AVOID_RAIN_PROB)}% সীমা)"
        spray_en = f"Hold spraying today ({reason_en}); risk of wash-off."
        spray_bn = f"আজ স্প্রে স্থগিত রাখুন ({reason_bn}); ধুয়ে যাওয়ার ঝুঁকি রয়েছে।"
    elif (
        wind_gusts_kmh >= SPRAY_CAUTION_GUST_KMH
        or wind_kmh >= SPRAY_CAUTION_WIND_KMH
        or rain_prob_today >= SPRAY_CAUTION_RAIN_PROB
    ):
        spray_status = "Caution"
        triggers_en = []
        triggers_bn = []
        if wind_gusts_kmh >= SPRAY_CAUTION_GUST_KMH:
            triggers_en.append(f"gusts {wind_gusts_kmh:.1f} km/h >= {int(SPRAY_CAUTION_GUST_KMH)} km/h")
            triggers_bn.append(f"দমকা হাওয়া {to_bangla_digits(round(wind_gusts_kmh, 1))} কি.মি./ঘণ্টা")
        if wind_kmh >= SPRAY_CAUTION_WIND_KMH:
            triggers_en.append(f"wind {wind_kmh:.1f} km/h >= {int(SPRAY_CAUTION_WIND_KMH)} km/h")
            triggers_bn.append(f"বাতাস {to_bangla_digits(round(wind_kmh, 1))} কি.মি./ঘণ্টা")
        if rain_prob_today >= SPRAY_CAUTION_RAIN_PROB:
            triggers_en.append(f"rain chance {rain_prob_today}% >= {SPRAY_CAUTION_RAIN_PROB}%")
            triggers_bn.append(f"বৃষ্টির সম্ভাবনা {to_bangla_digits(rain_prob_today)}%")
        reason_en = ", ".join(triggers_en)
        reason_bn = " ও ".join(triggers_bn)
        spray_en = f"Spray only in calm early hours ({reason_en})."
        spray_bn = f"সকালে আবহাওয়া শান্ত থাকলে সতর্কতার সাথে স্প্রে করুন ({reason_bn})।"
    else:
        spray_status = "Good"
        reason_en = f"rain chance {rain_prob_today}%, wind {wind_kmh:.1f} km/h, gusts {wind_gusts_kmh:.1f} km/h"
        reason_bn = f"বৃষ্টির সম্ভাবনা {to_bangla_digits(rain_prob_today)}%, বাতাস {to_bangla_digits(round(wind_kmh, 1))} কি.মি./ঘণ্টা"
        spray_en = f"Ideal window for spraying and sun-drying grain ({reason_en})."
        spray_bn = f"স্প্রে করা ও ধান শুকানোর জন্য উপযুক্ত সময় ({reason_bn})।"

    # 2. Data-driven seasonal regime
    if (
        (5 <= active_month <= 10)
        or rain_24h >= 40.0
        or weather_kind == "storm"
        or is_replay
    ):
        regime = "monsoon"
        s_title_en = "Monsoon, flash flood & lightning"
        s_title_bn = "বর্ষা, আকস্মিক বন্যা ও বজ্রপাত"
        s_level = "High" if (flood_level == "High" or rain_24h >= 60.0) else "Medium"
        if is_replay:
            s_en = "Extreme monsoon cloudburst and lightning across the basin (June 2022 archive). Keep field drainage clear and avoid open water."
            s_bn = "অববাহিকায় অতিভারী মৌসুমি বর্ষণ ও বজ্রপাত (জুন ২০২২ নথি)। খেতের পানি নিষ্কাশন খোলা রাখুন এবং খোলা জলাশয় এড়িয়ে চলুন।"
        else:
            s_en = f"Active monsoon / heavy rain regime ({rain_24h:.1f} mm in 24h, {forecast_rain_48h:.1f} mm next 48h). Keep field bunds and drainage clear."
            s_bn = f"সক্রিয় বর্ষা ও ভারী বৃষ্টির পরিস্থিতি (গত ২৪ ঘণ্টায় {to_bangla_digits(round(rain_24h, 1))} মি.মি.)। খেতের আইল ও পানি নিষ্কাশন পথ পরিষ্কার রাখুন।"
    elif (3 <= active_month <= 5) and temp_max_c >= 35.0:
        regime = "heatwave"
        s_title_en = "Heatwave & nor'wester (Kalboishakhi)"
        s_title_bn = "তাপপ্রবাহ ও কালবৈশাখী"
        s_level = "High" if temp_max_c >= 39.0 else "Medium"
        s_en = f"High daytime heat ({temp_max_c:.1f}°C max). Irrigate Boro fields in the evening and watch for sudden afternoon squalls."
        s_bn = f"তীব্র গরমের ঝুঁকি (সর্বোচ্চ {to_bangla_digits(round(temp_max_c, 1))}°সে.)। বিকেলে বোরো খেতে সেচ দিন এবং আকস্মিক কালবৈশাখীর দিকে নজর রাখুন।"
    elif (active_month in (11, 12, 1, 2)) and (
        temp_min_c < 15.0 or visibility_km < 2.0 or (temp_c - dew_point_c <= 2.0 and humidity >= 82)
    ):
        regime = "winter"
        s_title_en = "Winter, cold wave & fog"
        s_title_bn = "শীত, শৈত্যপ্রবাহ ও কুয়াশা"
        if temp_min_c <= 10.0:
            s_level = "High"
            s_en = f"Cold wave alert ({temp_min_c:.1f}°C tonight). Cover Boro seedbeds with polythene at night and irrigate lightly."
            s_bn = f"শৈত্যপ্রবাহ সতর্কতা (রাতে {to_bangla_digits(round(temp_min_c, 1))}°সে.)। বোরো বীজতলা রাতে পলিথিন দিয়ে ঢেকে রাখুন এবং হালকা সেচ দিন।"
        else:
            s_level = "Medium"
            s_en = f"Winter chill & fog ({temp_min_c:.1f}°C low, visibility {visibility_km:.1f} km). Inspect potato & tomato leaves for late blight."
            s_bn = f"শীত ও কুয়াশার সম্ভাবনা (সর্বনিম্ন {to_bangla_digits(round(temp_min_c, 1))}°সে., দৃশ্যমানতা {to_bangla_digits(round(visibility_km, 1))} কি.মি.)। আলু ও টমেটো ক্ষেতে নাবি ধসা রোগ পরীক্ষা করুন।"
    else:
        regime = "cool_mild"
        s_title_en = "Fog, dew & seasonal advisory"
        s_title_bn = "কুয়াশা, শিশির ও মৌসুমি পরামর্শ"
        s_level = "Low"
        s_en = f"Mild temperature ({temp_min_c:.1f}–{temp_max_c:.1f}°C, visibility {visibility_km:.1f} km). Good conditions for seasonal crops and field prep."
        s_bn = f"সহনীয় তাপমাত্রা ({to_bangla_digits(round(temp_min_c, 1))}–{to_bangla_digits(round(temp_max_c, 1))}°সে.)। মৌসুমি ফসল ও খেতের কাজের জন্য অনুকূল আবহাওয়া।"

    # 3. Unified Hero Farming Status (guaranteed consistent with flood + spray above)
    if flood_level == "High":
        farm_en = f"High flood alert ({round(flood_probability * 100)}%) — harvest ripe paddy immediately and move livestock to elevated ground."
        farm_bn = f"উচ্চ বন্যার ঝুঁকি ({to_bangla_digits(round(flood_probability * 100))}%) — পাকা ধান দ্রুত কেটে নিরাপদ উঁচু স্থানে ও গবাদিপশু সরিয়ে নিন।"
    elif flood_level == "Medium":
        farm_en = f"Moderate flood watch ({round(flood_probability * 100)}%) — prepare early harvest in low fields and secure fishpond nets."
        farm_bn = f"মাঝারি বন্যার ঝুঁকি ({to_bangla_digits(round(flood_probability * 100))}%) — নিচু জমির ফসল কাটার প্রস্তুতি নিন ও পুকুরের পাড় সুরক্ষিত রাখুন।"
    elif spray_status == "Avoid":
        farm_en = f"Low flood risk — field work safe, but avoid spraying today ({reason_en})."
        farm_bn = f"বন্যার ঝুঁকি কম — সাধারণ কাজ নিরাপদ, তবে আজ স্প্রে করবেন না ({reason_bn})।"
    elif spray_status == "Caution":
        farm_en = f"Low flood risk — field work safe; spray only during calm morning hours ({reason_en})."
        farm_bn = f"বন্যার ঝুঁকি কম — সাধারণ কাজ নিরাপদ; সকালে শান্ত আবহাওয়ায় সতর্কতার সাথে স্প্রে করুন ({reason_bn})।"
    else:
        farm_en = "Low flood risk & calm weather — safe for spraying, irrigation, and drying grain."
        farm_bn = "বন্যার ঝুঁকি কম ও আবহাওয়া অনুকূল — স্প্রে করা, সেচ ও ধান শুকানোর জন্য নিরাপদ।"

    action_items = [
        {"kind": "farming", "en": farm_en, "bn": farm_bn},
        {"kind": "spray", "en": spray_en, "bn": spray_bn},
        {"kind": "seasonal", "en": s_en, "bn": s_bn},
    ]

    return {
        "farming_status": {"level": flood_level, "en": farm_en, "bn": farm_bn},
        "spray": {
            "status": spray_status,
            "reason_en": reason_en,
            "reason_bn": reason_bn,
            "en": spray_en,
            "bn": spray_bn,
        },
        "seasonal": {
            "regime": regime,
            "level": s_level,
            "title_en": s_title_en,
            "title_bn": s_title_bn,
            "en": s_en,
            "bn": s_bn,
        },
        # Backwards-compatible alias kept synced with seasonal
        "winter": {
            "level": s_level,
            "regime": regime,
            "title_en": s_title_en,
            "title_bn": s_title_bn,
            "en": s_en,
            "bn": s_bn,
        },
        "action_items": action_items,
    }
