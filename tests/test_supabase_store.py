from unittest.mock import patch

import floodsense.supabase_store as sb


def test_supabase_store_subscriber_and_report_roundtrip(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", "sb_publishable_test")
    monkeypatch.setenv("FLOODSENSE_DB_SECRET", "topsecret")
    monkeypatch.setenv("FLOODSENSE_FORCE_SUPABASE", "1")

    assert sb.is_supabase_enabled() is True

    calls = []

    class FakeResp:
        def __init__(self, data):
            self._data = data
            self.text = "[]"

        def raise_for_status(self):
            return None

        def json(self):
            return self._data

    def fake_request(method, url, headers=None, params=None, json=None, timeout=10.0):
        calls.append((method, url, headers, params, json))
        if method == "POST" and url.endswith("/telegram_subscribers"):
            return FakeResp([json])
        if method == "GET" and url.endswith("/telegram_subscribers"):
            return FakeResp([{"chat_id": "12345", "district": "sylhet", "role": "farmer", "name": "Rahim"}])
        if method == "DELETE" and url.endswith("/telegram_subscribers"):
            return FakeResp([{"chat_id": "12345"}])
        if method == "POST" and url.endswith("/community_reports"):
            return FakeResp([json])
        if method == "GET" and url.endswith("/community_reports"):
            return FakeResp([{"id": "rep-1", "upvotes": 2, "verified": False}])
        if method == "PATCH" and url.endswith("/community_reports"):
            return FakeResp([{"id": "rep-1", "upvotes": 3, "verified": True}])
        return FakeResp([])

    with patch("floodsense.supabase_store.requests.request", side_effect=fake_request):
        sub = sb.sb_upsert_subscriber("12345", "sylhet", "farmer", "Rahim")
        assert sub["district"] == "sylhet"
        subs = sb.sb_list_subscribers()
        assert len(subs) == 1
        assert sb.sb_delete_subscriber("12345") is True

        rep = sb.sb_insert_report({"id": "rep-1", "district": "sylhet"})
        assert rep["id"] == "rep-1"
        up = sb.sb_upvote_report("rep-1")
        assert up["upvotes"] == 3
        assert up["verified"] is True

    assert all(c[2].get("x-floodsense-secret") == "topsecret" for c in calls)
