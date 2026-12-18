"""Command-line interface for the Project Syria geographic pipeline."""

from __future__ import annotations

import argparse
from pathlib import Path

from .tiler import split_geojson


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="syria-geo",
        description="Prepare geographic GeoJSON data as deterministic metric tiles.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    build = subparsers.add_parser("tile", help="project and split a GeoJSON FeatureCollection")
    build.add_argument("--input", required=True, type=Path, help="input GeoJSON FeatureCollection")
    build.add_argument("--output", required=True, type=Path, help="output directory")
    build.add_argument(
        "--source-crs",
        default="EPSG:4326",
        help="input CRS (default: EPSG:4326)",
    )
    build.add_argument(
        "--target-crs",
        required=True,
        help="projected metric CRS used for tile indexing; choose and validate for the region",
    )
    build.add_argument("--tile-size-m", type=float, default=1000.0)
    build.add_argument("--origin-x", type=float, default=0.0)
    build.add_argument("--origin-y", type=float, default=0.0)
    return parser


def main() -> None:
    args = build_parser().parse_args()
    if args.command == "tile":
        manifest = split_geojson(
            args.input,
            args.output,
            source_crs=args.source_crs,
            target_crs=args.target_crs,
            tile_size_m=args.tile_size_m,
            origin_x=args.origin_x,
            origin_y=args.origin_y,
        )
        print(
            f"Created {manifest['tile_count']} tiles from "
            f"{manifest['source_feature_count']} source features in {args.output}"
        )


if __name__ == "__main__":
    main()
