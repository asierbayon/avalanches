"""Common arguments for building one 20 km LV95 extract."""

import argparse
from pathlib import Path

ORIGINS = {
    "davos": (2772000, 1197000),
    "arosa": (2755000, 1190000),
    "laax": (2728000, 1201000),
    "walensee": (2731000, 1232000),
}


def region(*, expansion=False):
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument(
        "--region",
        choices=["arosa", "laax", "walensee"] if expansion else ORIGINS,
        default="davos",
        required=expansion,
    )
    args = parser.parse_args()
    west, north = ORIGINS[args.region]
    target = Path(__file__).resolve().parents[1] / "public/data"
    if args.region != "davos":
        target /= args.region
    target.mkdir(exist_ok=True)
    return args.source, target, (west, north - 20000, west + 20000, north)
