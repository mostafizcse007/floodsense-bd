from fastapi.testclient import TestClient

from api.main import app
from floodsense.reports import add_report, list_reports, upvote_report
from floodsense.shelters import allocate_relief, nearest_shelters


client = TestClient(app)


def test_health_and_districts_and_geojson():
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["monitored_districts"] == 14
    assert body["model_metrics"]["roc_auc"] > 0.9

    d = client.get("/api/districts")
    assert d.status_code == 200
    assert len(d.json()) == 14

    g = client.get("/api/geojson")
    assert g.status_code == 200
    feats = g.json()["features"]
    assert len(feats) == 64
    monitored = [f for f in feats if f["properties"].get("monitored")]
    assert len(monitored) == 14


def test_replay_2022_sylhet_triggers_high_risk():
    r = client.get("/api/replay/2022_sylhet?date=2022-06-17")
    assert r.status_code == 200
    data = r.json()
    assert data["active_date"] == "2022-06-17"
    sunamganj = next(d for d in data["districts"] if d["district"] == "sunamganj")
    assert sunamganj["level"] == "High"
    assert sunamganj["probability"] >= 0.7
    assert len(sunamganj["hydrograph"]) >= 5


def test_simulate_endpoint():
    r = client.post(
        "/api/forecast/simulate",
        json={
            "district": "feni",
            "rain_24h": 95,
            "rain_72h": 220,
            "rain_7d": 320,
            "upstream_rain_24h": 140,
            "upstream_rain_72h": 280,
            "forecast_rain_48h": 130,
            "river_level_ratio": 1.15,
            "river_trend_24h": 0.14,
            "soil_moisture": 0.92,
        },
    )
    assert r.status_code == 200
    assert r.json()["level"] == "High"


def test_relief_allocation_and_shelters():
    sh = nearest_shelters("sunamganj", limit=2)
    assert len(sh) == 2
    r = client.post(
        "/api/relief/allocate",
        json={"total_boats": 100, "total_food_packs": 10000, "total_medical_kits": 500, "replay_event": "2022_sylhet"},
    )
    assert r.status_code == 200
    allocs = r.json()["allocations"]
    assert len(allocs) > 0
    assert sum(a["boats"] for a in allocs) <= 102


def test_reports_store_roundtrip(tmp_path):
    store = tmp_path / "reports.json"
    initial = list_reports(path=store)
    assert initial == []
    created = add_report(
        "rajshahi", "Godagari Field", "dense_fog", 0, "Farmer Rahim", "Dense morning fog over potato plots", path=store
    )
    assert created["district"] == "rajshahi"
    assert created["verified"] is False
    upvote_report(created["id"], path=store)
    upvote_report(created["id"], path=store)
    updated = next(x for x in list_reports(path=store) if x["id"] == created["id"])
    assert updated["upvotes"] == 3
    assert updated["verified"] is True


def test_dem_grid_and_ffwc_endpoints(tmp_path, monkeypatch):
    import floodsense.ffwc as ffwc_mod

    monkeypatch.setattr(ffwc_mod, "OVERRIDES_PATH", tmp_path / "ffwc.json")

    dem = client.get("/api/dem-grid")
    assert dem.status_code == 200
    assert len(dem.json()["points"]) > 200

    st = client.get("/api/ffwc/stations")
    assert st.status_code == 200
    assert len(st.json()) == 14

    ing = client.post(
        "/api/ffwc/ingest",
        json={"district": "sunamganj", "water_level_mpwd": 8.15, "change_24h_m": 0.35},
    )
    assert ing.status_code == 200
    assert ing.json()["gauge_ratio"] > 1.0

    clr = client.delete("/api/ffwc/ingest/sunamganj")
    assert clr.status_code == 200


def test_nationwide_64_districts_and_search_and_location():
    d64 = client.get("/api/bd/districts")
    assert d64.status_code == 200
    assert len(d64.json()) == 64

    s = client.get("/api/bd/search?q=Rajshahi")
    assert s.status_code == 200
    results = s.json()["results"]
    assert any("Rajshahi" in r["name"] for r in results)

    for q, expected_key in [
        ("syl", "sylhet"),
        ("Sylhet", "sylhet"),
        ("সিলেট", "sylhet"),
        ("sunam", "sunamganj"),
        ("haor", "sunamganj"),
        ("Chattogram", "chittagong"),
        ("Barishal", "barisal"),
        ("Bogura", "bogra"),
        ("Jashore", "jessore"),
    ]:
        sr = client.get("/api/bd/search", params={"q": q})
        assert sr.status_code == 200
        keys = [item["district_key"] for item in sr.json()["results"]]
        assert expected_key in keys, f"Query {q!r} missed {expected_key}: {keys}"

    loc = client.get("/api/bd/location?lat=24.3745&lon=88.6042&name_en=Rajshahi")
    assert loc.status_code == 200
    body = loc.json()
    assert "current" in body
    assert "winter" in body["advisories"]
    assert "spray" in body["advisories"]
    assert len(body["hourly_strip"]) == 12
    assert len(body["daily_forecast"]) == 7


def test_telegram_status_subscribe_broadcast_and_webhook(tmp_path, monkeypatch):
    import api.main as main_mod
    import floodsense.alerts as alerts_mod

    monkeypatch.setattr(alerts_mod, "SUBSCRIBERS_PATH", tmp_path / "subs.json")
    monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
    monkeypatch.setenv("ADMIN_API_KEY", "test-secret-admin-key-1234")
    main_mod._TEST_SELF_HITS.clear()

    # Unauthenticated protected calls must return 401
    assert client.get("/api/telegram/admin/subscribers").status_code == 401
    assert client.post("/api/telegram/broadcast", json={"trigger_mode": "all"}).status_code == 401
    assert client.post("/api/telegram/send-daily").status_code == 401
    assert client.delete("/api/telegram/subscribers/999888").status_code == 401
    assert client.post("/api/telegram/broadcast", headers={"X-Admin-Key": "wrong"}, json={"trigger_mode": "all"}).status_code == 401

    headers = {"X-Admin-Key": "test-secret-admin-key-1234"}

    sub = client.post(
        "/api/telegram/subscribe",
        headers=headers,
        json={"chat_id": "999888", "district": "rajshahi", "role": "farmer", "name": "Karim Secret"},
    )
    assert sub.status_code == 200
    assert sub.json()["district"] == "rajshahi"

    # Public endpoints must never leak subscriber names or chat IDs
    st = client.get("/api/telegram/status")
    assert st.status_code == 200
    assert st.json()["configured"] is False
    assert st.json()["subscriber_count"] == 1
    assert "Karim" not in st.text
    assert "999888" not in st.text

    pub_subs = client.get("/api/telegram/subscribers")
    assert pub_subs.status_code == 200
    assert pub_subs.json() == {"subscriber_count": 1}

    bc = client.post(
        "/api/telegram/broadcast",
        headers=headers,
        json={"trigger_mode": "all"},
    )
    assert bc.status_code == 200
    assert bc.json()["total_subscribers"] == 1
    assert bc.json()["dispatched"] == 1

    daily = client.post("/api/telegram/send-daily", headers=headers)
    assert daily.status_code == 200
    assert daily.json()["dispatched"] == 1

    # Webhook handles both /start district_<slug> and /start <slug>
    wh = client.post(
        "/api/telegram/webhook",
        json={"message": {"chat": {"id": 777666, "first_name": "Rahim"}, "text": "/start district_sunamganj"}},
    )
    assert wh.status_code == 200
    assert wh.json()["district"] == "sunamganj"
    token = wh.json()["self_test_token"]

    # Verified test-self succeeds, tampered token fails 400, preview works, rate limit trips 429
    ts_ok = client.post("/api/telegram/test-self", json={"district": "sylhet", "token": token})
    assert ts_ok.status_code == 200
    assert ts_ok.json()["district"] == "sylhet"

    ts_bad = client.post("/api/telegram/test-self", json={"district": "sylhet", "token": "fs_tampered.bad"})
    assert ts_bad.status_code == 400

    for _ in range(3):
        assert client.post("/api/telegram/test-self", json={"district": "dhaka"}).status_code == 200
    assert client.post("/api/telegram/test-self", json={"district": "dhaka"}).status_code == 429

    unsub = client.delete("/api/telegram/subscribers/999888", headers=headers)
    assert unsub.status_code == 200
