from floodsense.advisories import compute_unified_advisories
from floodsense.shelters import SHELTERS, _haversine_km
from floodsense.weather_suite import load_all_64_districts


def test_advisory_consistency_avoid_spray_updates_hero_status():
    adv = compute_unified_advisories(
        temp_c=23.0,
        temp_min_c=18.0,
        temp_max_c=26.0,
        dew_point_c=16.0,
        humidity=68,
        visibility_km=7.0,
        precipitation_mm=0.0,
        wind_kmh=9.0,
        wind_gusts_kmh=26.0,
        rain_prob_today=15,
        weather_kind="clear",
        rain_24h=0.0,
        forecast_rain_48h=0.0,
        flood_level="Low",
        flood_probability=0.02,
        month=12,
    )
    assert adv["spray"]["status"] == "Avoid"
    assert "26.0 km/h" in adv["spray"]["en"]
    assert "avoid spraying" in adv["farming_status"]["en"].lower()
    assert adv["seasonal"]["regime"] == "cool_mild"


def test_advisory_calm_weather_consistent_good():
    adv = compute_unified_advisories(
        temp_c=24.0,
        temp_min_c=17.0,
        temp_max_c=27.0,
        dew_point_c=14.0,
        humidity=60,
        visibility_km=9.0,
        precipitation_mm=0.0,
        wind_kmh=6.0,
        wind_gusts_kmh=11.0,
        rain_prob_today=10,
        weather_kind="clear",
        rain_24h=0.0,
        forecast_rain_48h=0.0,
        flood_level="Low",
        flood_probability=0.01,
        month=12,
    )
    assert adv["spray"]["status"] == "Good"
    assert "safe for spraying" in adv["farming_status"]["en"].lower()


def test_local_shelters_within_10km_for_major_districts():
    by_key = {d["key"]: d for d in load_all_64_districts()}
    targets = [
        ("dhaka_city", 23.8103, 90.4125),
        *[
            (k, by_key[k]["lat"], by_key[k]["lon"])
            for k in [
                "dhaka",
                "chittagong",
                "sylhet",
                "sunamganj",
                "noakhali",
                "kurigram",
                "sirajganj",
                "bogra",
                "jamalpur",
            ]
        ],
    ]
    for label, lat, lon in targets:
        near = sorted(SHELTERS, key=lambda s: _haversine_km(lat, lon, s.lat, s.lon))[:3]
        assert len(near) == 3
        assert _haversine_km(lat, lon, near[0].lat, near[0].lon) < 10.0, f"{label} nearest shelter too far"
