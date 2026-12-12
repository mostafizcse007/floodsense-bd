"""Command line interface: ``floodsense train | predict | demo | districts``."""

from __future__ import annotations

import argparse
import json
import sys

import pandas as pd

from .config import DISTRICTS, SCENARIOS
from .model import DEFAULT_DATA_PATH, DEFAULT_MODEL_DIR, ensure_model, save_model, train_model
from .predictor import predict


def _cmd_train(args: argparse.Namespace) -> int:
    df = pd.read_csv(args.data_path, parse_dates=["date"])
    tm = train_model(df, seed=args.seed)
    path = save_model(tm, args.model_dir)
    print(f"Saved model to {path}")
    print(json.dumps(tm.metrics, indent=2))
    print("Top features:", ", ".join(list(tm.importances)[:4]))
    return 0


def _cmd_predict(args: argparse.Namespace) -> int:
    tm = ensure_model(args.model_dir)
    p = predict(
        tm,
        args.district,
        rain_24h=args.rain_24h,
        rain_72h=args.rain_72h,
        rain_7d=args.rain_7d,
        forecast_rain_48h=args.forecast_48h,
        river_level_ratio=args.river_ratio,
        river_trend_24h=args.river_trend,
        soil_moisture=args.soil_moisture,
        is_gauge_override=args.river_ratio is not None,
    )
    print(f"Flood probability: {p.probability:.0%}  |  Risk level: {p.level}")
    print(f"Indicative exposure: ~{p.exposed_population:,} people, ~{p.exposed_cropland_ha:,} ha cropland")
    print("\n" + p.alert_bn)
    print("\n" + p.alert_en)
    return 0


def _cmd_demo(args: argparse.Namespace) -> int:
    tm = ensure_model(args.model_dir)
    for name, inputs in SCENARIOS.items():
        print(f"\n=== Scenario: {name} ===")
        for key, d in DISTRICTS.items():
            p = predict(tm, key, **inputs, is_gauge_override=True)
            print(f"{d.name_en:<12} {p.probability:6.0%}  {p.level}")
    return 0


def _cmd_districts(_: argparse.Namespace) -> int:
    for key, d in DISTRICTS.items():
        print(f"{key:<12} {d.name_en} ({d.name_bn}) [{d.basin}]")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="floodsense", description="FloodSense BD command line tools")
    parser.add_argument("--model-dir", default=str(DEFAULT_MODEL_DIR), help="Where the model is stored")
    sub = parser.add_subparsers(dest="command", required=True)

    t = sub.add_parser("train", help="Train and save the model on real 2000-2025 hydrological data")
    t.add_argument("--data-path", default=str(DEFAULT_DATA_PATH))
    t.add_argument("--seed", type=int, default=42)
    t.set_defaults(func=_cmd_train)

    p = sub.add_parser("predict", help="Predict flood risk for one district")
    p.add_argument("--district", required=True, choices=list(DISTRICTS))
    p.add_argument("--rain-24h", type=float, required=True)
    p.add_argument("--rain-72h", type=float, required=True)
    p.add_argument("--rain-7d", type=float, required=True)
    p.add_argument("--forecast-48h", type=float, required=True)
    p.add_argument("--river-ratio", type=float, default=None, help="River level / danger level")
    p.add_argument("--river-trend", type=float, default=0.0)
    p.add_argument("--soil-moisture", type=float, default=0.5)
    p.set_defaults(func=_cmd_predict)

    dm = sub.add_parser("demo", help="Run built-in scenarios for all pilot districts")
    dm.set_defaults(func=_cmd_demo)

    ds = sub.add_parser("districts", help="List monitored districts")
    ds.set_defaults(func=_cmd_districts)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
