"""Build the real 2000-2025 Bangladesh multi-district hydrological dataset from Open-Meteo + GloFAS.

Outputs:
- data/historical_hydrology.csv.gz : 26 years x 14 districts daily dataset with real weather,
  upstream cross-border catchment rain, ERA5 soil moisture, and GloFAS river discharge.
- data/replay_snapshots.json : Pre-cached historical flood replay timelines (2022 Sylhet,
  2024 Feni-Cumilla, 2020 Jamuna) for instant offline-safe demo playback.
- data/district_climatology.json : 2000-2018 training-period discharge percentiles (p50, p85, p92, p95, p99).
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from floodsense.config import DISTRICTS, REPLAY_EVENTS

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood"

START_DATE = "2000-01-01"
END_DATE = "2025-12-31"
TRAIN_CUTOFF = "2018-12-31"


def _get_with_retry(url: str, params: dict, cache_file: Path | None = None, timeout: int = 120):
    if cache_file and cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))
    for attempt in range(6):
        resp = requests.get(url, params=params, timeout=timeout)
        if resp.status_code == 429:
            wait = 12 * (attempt + 1)
            print(f"  Rate-limited (429), sleeping {wait}s...")
            time.sleep(wait)
            continue
        resp.raise_for_status()
        data = resp.json()
        if cache_file:
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            cache_file.write_text(json.dumps(data), encoding="utf-8")
        return data
    resp.raise_for_status()


def fetch_batch_archive(
    coords: list[tuple[float, float]], daily_vars: str, cache_file: Path | None = None
) -> list[dict]:
    lats = ",".join(f"{lat:.4f}" for lat, _ in coords)
    lons = ",".join(f"{lon:.4f}" for _, lon in coords)
    data = _get_with_retry(
        ARCHIVE_URL,
        params={
            "latitude": lats,
            "longitude": lons,
            "daily": daily_vars,
            "start_date": START_DATE,
            "end_date": END_DATE,
            "timezone": "Asia/Dhaka",
        },
        cache_file=cache_file,
    )
    return data if isinstance(data, list) else [data]


def fetch_batch_flood(coords: list[tuple[float, float]], cache_file: Path | None = None) -> list[dict]:
    lats = ",".join(f"{lat:.4f}" for lat, _ in coords)
    lons = ",".join(f"{lon:.4f}" for _, lon in coords)
    data = _get_with_retry(
        FLOOD_URL,
        params={
            "latitude": lats,
            "longitude": lons,
            "daily": "river_discharge",
            "start_date": START_DATE,
            "end_date": END_DATE,
        },
        cache_file=cache_file,
    )
    return data if isinstance(data, list) else [data]


def normalize_soil(sm: pd.Series) -> pd.Series:
    return ((sm.fillna(0.28) - 0.10) / 0.35).clip(0.05, 1.0)


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    data_dir = root / "data"
    data_dir.mkdir(exist_ok=True)

    districts = list(DISTRICTS.values())
    d_coords = [(d.lat, d.lon) for d in districts]
    g_coords = [(d.gauge_lat, d.gauge_lon) for d in districts]
    u_coords = [(d.upstream_lat, d.upstream_lon) for d in districts]

    cache_dir = data_dir / ".cache"

    print(f"Fetching 2000-2025 weather + soil moisture for {len(districts)} districts...")
    t0 = time.time()
    d_weather = fetch_batch_archive(
        d_coords,
        "precipitation_sum,soil_moisture_0_to_7cm_mean",
        cache_dir / "district_weather.json",
    )
    print(f"  District weather done in {time.time() - t0:.1f}s")

    time.sleep(5)
    print("Fetching 2000-2025 upstream cross-border catchment rain...")
    t1 = time.time()
    u_weather = fetch_batch_archive(
        u_coords,
        "precipitation_sum",
        cache_dir / "upstream_weather.json",
    )
    print(f"  Upstream weather done in {time.time() - t1:.1f}s")

    print("Fetching 2000-2025 GloFAS river discharge...")
    t2 = time.time()
    d_flood = fetch_batch_flood(g_coords, cache_dir / "district_flood.json")
    print(f"  GloFAS discharge done in {time.time() - t2:.1f}s")

    frames = []
    climatology = {}

    for idx, d in enumerate(districts):
        dw = d_weather[idx]["daily"]
        uw = u_weather[idx]["daily"]
        fl = d_flood[idx]["daily"]

        df = pd.DataFrame(
            {
                "date": pd.to_datetime(dw["time"]),
                "rain_24h": pd.Series(dw["precipitation_sum"], dtype=float).fillna(0.0),
                "soil_raw": pd.Series(dw["soil_moisture_0_to_7cm_mean"], dtype=float),
                "upstream_rain_24h": pd.Series(uw["precipitation_sum"], dtype=float).fillna(0.0),
                "discharge_m3s": pd.Series(fl["river_discharge"], dtype=float).ffill().bfill(),
            }
        )
        df = df.sort_values("date").reset_index(drop=True)

        # Compute training-period (2000-2018) discharge climatology (no leakage).
        train_q = df.loc[df["date"] <= TRAIN_CUTOFF, "discharge_m3s"]
        p50 = float(train_q.quantile(0.50))
        p85 = float(train_q.quantile(0.85))
        p92 = float(train_q.quantile(0.92))
        p95 = float(train_q.quantile(0.95))
        p99 = float(train_q.quantile(0.99))

        climatology[d.key] = {
            "p50": round(p50, 2),
            "p85": round(p85, 2),
            "p92": round(p92, 2),
            "p95": round(p95, 2),
            "p99": round(p99, 2),
            "danger_threshold_m3s": round(p92, 2),
        }

        danger = max(p92, 1.0)
        df["district"] = d.key
        df["rain_72h"] = df["rain_24h"].rolling(3, min_periods=1).sum()
        df["rain_7d"] = df["rain_24h"].rolling(7, min_periods=1).sum()
        df["upstream_rain_72h"] = df["upstream_rain_24h"].rolling(3, min_periods=1).sum()

        # Forecast rain proxy in training = actual next 48h local + 0.5 * upstream rain (with realistic NWP noise)
        rng = np.random.default_rng(42 + idx)
        next48_local = df["rain_24h"].shift(-1).fillna(0.0) + df["rain_24h"].shift(-2).fillna(0.0)
        next48_up = df["upstream_rain_24h"].shift(-1).fillna(0.0) + df["upstream_rain_24h"].shift(-2).fillna(0.0)
        noise = rng.normal(1.0, 0.15, len(df)).clip(0.5, 1.5)
        df["forecast_rain_48h"] = ((next48_local + 0.5 * next48_up) * noise).round(2)

        df["discharge_ratio"] = df["discharge_m3s"] / danger
        df["discharge_trend_24h"] = df["discharge_ratio"].diff(1).fillna(0.0)
        df["discharge_accel_72h"] = df["discharge_ratio"].diff(3).fillna(0.0)
        df["soil_moisture"] = normalize_soil(df["soil_raw"])
        df["elevation_m"] = d.elevation_m

        # Binary target: does river discharge exceed danger threshold (p92) within next 48 hours?
        nxt_max = pd.concat([df["discharge_m3s"].shift(-1), df["discharge_m3s"].shift(-2)], axis=1).max(axis=1)
        df["flood_next_48h"] = (nxt_max > danger).astype(int)
        df = df.iloc[:-2].copy()  # drop last 2 rows where t+2 is unknown
        frames.append(df)

    full = pd.concat(frames, ignore_index=True)
    out_csv = data_dir / "historical_hydrology.csv.gz"
    full.to_csv(out_csv, index=False, compression="gzip")
    print(f"Saved {len(full):,} real rows to {out_csv}")

    clim_path = data_dir / "district_climatology.json"
    clim_path.write_text(json.dumps(climatology, indent=2), encoding="utf-8")
    print(f"Saved climatology to {clim_path}")

    # Build pre-cached replay snapshots for fast offline-safe demo playback.
    snapshots = {}
    full["date_str"] = full["date"].dt.strftime("%Y-%m-%d")
    for event_id, meta in REPLAY_EVENTS.items():
        # Include 6 extra days before start_date so 7-day hydrograph context works on day 1
        win_start = (pd.Timestamp(meta["start_date"]) - pd.Timedelta(days=6)).strftime("%Y-%m-%d")
        sub = full[(full["date_str"] >= win_start) & (full["date_str"] <= meta["end_date"])].copy()
        records = sub[
            [
                "date_str",
                "district",
                "rain_24h",
                "rain_72h",
                "rain_7d",
                "upstream_rain_24h",
                "upstream_rain_72h",
                "forecast_rain_48h",
                "discharge_m3s",
                "discharge_ratio",
                "discharge_trend_24h",
                "discharge_accel_72h",
                "soil_moisture",
                "elevation_m",
                "flood_next_48h",
            ]
        ].to_dict(orient="records")
        snapshots[event_id] = {"meta": meta, "rows": records}

    replay_path = data_dir / "replay_snapshots.json"
    replay_path.write_text(json.dumps(snapshots), encoding="utf-8")
    print(f"Saved replay snapshots to {replay_path}")


if __name__ == "__main__":
    main()
