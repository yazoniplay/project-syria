"""Command-line interface for the Project Syria geographic pipeline."""

from __future__ import annotations

import argparse
from pathlib import Path

from .copernicus import fetch_copernicus_dem
from .geofabrik import fetch_geofabrik_syria
from .osm import fetch_osm_geojson
from .projection import DEFAULT_CANDIDATES, evaluate_projection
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
    copdem = subparsers.add_parser(
        "fetch-copdem", help="download a bounded Copernicus GLO-30 or GLO-90 DEM area"
    )
    copdem.add_argument("--bbox", required=True, help="south,west,north,east in WGS84 degrees")
    copdem.add_argument("--output", required=True, type=Path, help="download directory")
    copdem.add_argument("--resolution-m", type=int, choices=[30, 90], default=90)
    copdem.add_argument("--max-tiles", type=int, default=4)
    copdem.add_argument("--timeout-seconds", type=int, default=120)

    dem = subparsers.add_parser(
        "tile-dem",
        help="reproject a DEM into the deterministic metric tile grid",
    )
    dem.add_argument("--input", required=True, type=Path, help="georeferenced input DEM")
    dem.add_argument("--output", required=True, type=Path, help="output directory")
    dem.add_argument("--target-crs", required=True, help="validated projected metric CRS")
    dem.add_argument("--tile-size-m", type=float, default=1000.0)
    dem.add_argument("--resolution-m", type=float, default=30.0)
    dem.add_argument("--origin-x", type=float, default=0.0)
    dem.add_argument("--origin-y", type=float, default=0.0)
    dem.add_argument("--resampling", choices=["nearest", "bilinear", "cubic"], default="bilinear")
    dem.add_argument("--clip-bbox", help="optional WGS84 south,west,north,east processing extent")

    unreal = subparsers.add_parser(
        "export-unreal-heightmap",
        help="export a projected DEM tile as a raw Unreal Landscape R16 heightmap",
    )
    unreal.add_argument("--input", required=True, type=Path, help="projected elevation GeoTIFF tile")
    unreal.add_argument("--output", required=True, type=Path, help="output .r16 file")
    unreal.add_argument("--min-elevation-m", required=True, type=float, help="shared regional minimum elevation in metres")
    unreal.add_argument("--max-elevation-m", required=True, type=float, help="shared regional maximum elevation in metres")
    unreal.add_argument("--size", type=int, default=33, help="heightmap samples per side; must be 2^n + 1")

    geofabrik = subparsers.add_parser(
        "fetch-geofabrik", help="download the public Syria OpenStreetMap PBF extract"
    )
    geofabrik.add_argument("--output", required=True, type=Path, help="output PBF path")
    geofabrik.add_argument("--timeout-seconds", type=int, default=180)

    osm = subparsers.add_parser(
        "fetch-osm",
        help="download a small OpenStreetMap test area from Overpass",
    )
    osm.add_argument("--bbox", required=True, help="south,west,north,east in WGS84 degrees")
    osm.add_argument("--output", required=True, type=Path, help="output GeoJSON path")
    osm.add_argument("--endpoint", default="https://overpass-api.de/api/interpreter")
    osm.add_argument("--timeout-seconds", type=int, default=90)

    check = subparsers.add_parser(
        "projection-check",
        help="measure candidate CRS scale distortion over a GeoJSON boundary",
    )
    check.add_argument("--boundary", required=True, type=Path, help="WGS84 boundary GeoJSON")
    check.add_argument("--output", type=Path, help="optional JSON report path")
    check.add_argument("--grid-step-deg", type=float, default=0.25)
    check.add_argument("--test-distance-m", type=float, default=1000.0)
    check.add_argument(
        "--candidate",
        action="append",
        default=[],
        metavar="NAME=CRS",
        help="candidate projected CRS; may be supplied more than once",
    )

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
    elif args.command == "fetch-copdem":
        try:
            bbox = tuple(float(value.strip()) for value in args.bbox.split(","))
        except ValueError as error:
            raise SystemExit("--bbox must contain four comma-separated numbers") from error
        if len(bbox) != 4:
            raise SystemExit("--bbox must contain exactly four values")
        manifest = fetch_copernicus_dem(
            bbox, args.output, resolution_m=args.resolution_m,
            max_tiles=args.max_tiles, timeout_seconds=args.timeout_seconds,
        )
        print(
            f"Fetched {len(manifest['tiles'])} Copernicus GLO-{args.resolution_m} tiles "
            f"to {args.output}. Attribution: {manifest['attribution']}"
        )
    elif args.command == "tile-dem":
        from .dem import tile_elevation_raster

        manifest = tile_elevation_raster(
            args.input, args.output, target_crs=args.target_crs,
            tile_size_m=args.tile_size_m, resolution_m=args.resolution_m,
            origin_x=args.origin_x, origin_y=args.origin_y,
            resampling=args.resampling,
            clip_bbox_wgs84=(tuple(float(value.strip()) for value in args.clip_bbox.split(",")) if args.clip_bbox else None),
        )
        print(f"Created {manifest['tile_count']} elevation tiles in {args.output}")
    elif args.command == "export-unreal-heightmap":
        from .unreal import export_unreal_heightmap

        metadata = export_unreal_heightmap(
            args.input, args.output,
            min_elevation_m=args.min_elevation_m,
            max_elevation_m=args.max_elevation_m,
            size=args.size,
        )
        print(
            f"Exported {metadata['width']}x{metadata['height']} Unreal R16 heightmap "
            f"to {args.output}; CRS {metadata['crs']}"
        )
    elif args.command == "fetch-geofabrik":
        manifest = fetch_geofabrik_syria(args.output, timeout_seconds=args.timeout_seconds)
        print(
            f"Downloaded {manifest['size_bytes']} bytes of Syria OSM data to {args.output}. "
            f"SHA-256: {manifest['sha256']}. Attribution: {manifest['attribution']}"
        )
    elif args.command == "fetch-osm":
        try:
            bbox = tuple(float(value.strip()) for value in args.bbox.split(","))
        except ValueError as error:
            raise SystemExit("--bbox must contain four comma-separated numbers") from error
        if len(bbox) != 4:
            raise SystemExit("--bbox must contain exactly four values")
        metadata = fetch_osm_geojson(
            bbox, args.output, endpoint=args.endpoint,
            timeout_seconds=args.timeout_seconds,
        )
        print(
            f"Fetched {metadata['feature_count']} OSM features to {args.output}. "
            f"Attribution: {metadata['attribution']}"
        )
    elif args.command == "projection-check":
        candidates = {}
        for candidate in args.candidate:
            if "=" not in candidate:
                raise SystemExit("--candidate must use NAME=CRS format")
            name, definition = candidate.split("=", 1)
            if not name or not definition or name in candidates:
                raise SystemExit("Candidate names and CRS definitions must be non-empty and unique")
            candidates[name] = definition

        report = evaluate_projection(
            args.boundary,
            candidates=candidates or None,
            grid_step_degrees=args.grid_step_deg,
            test_distance_m=args.test_distance_m,
        )
        rendered = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(rendered, encoding="utf-8")
            print(f"Wrote projection report to {args.output}")
        else:
            print(rendered, end="")


if __name__ == "__main__":
    main()
