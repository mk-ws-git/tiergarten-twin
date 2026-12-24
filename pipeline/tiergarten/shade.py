"""Modelled shade on the ground through one clear summer day.

From every square metre of ground, look towards the sun and ask whether a crown or a
building is in the way. Inputs are the 1 m vegetation heights (August 2020) and the
official 3D buildings. The result is a calculation, not an observation:

- the ground is flat (the park is, within a few metres),
- crowns let no light through, and start at a set share of the tree's height,
- the day has no clouds.
"""

import base64
import json
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import geopandas as gpd
import numpy as np
import rasterio
from affine import Affine
from rasterio.features import geometry_mask, rasterize
from rasterio.transform import array_bounds, from_bounds, from_origin
from rasterio.warp import Resampling, reproject, transform_bounds
from shapely.geometry.base import BaseGeometry

from . import rasters, settings

LAT, LON = 52.5145, 13.3501
ZONE = ZoneInfo("Europe/Berlin")
OPEN, TREE, BUILDING = 0, 1, 2
CELL = 2  # metres per picture cell; the calculation itself uses 1 m


def sun_position(when: datetime) -> tuple[float, float]:
    """Height above the horizon and direction clockwise from north, in degrees.

    Same formulas as web/src/live/sun.ts.
    """
    days = when.timestamp() / 86400 - 10957.5
    anomaly = np.radians(357.528 + 0.9856003 * days)
    longitude = np.radians(
        280.46 + 0.9856474 * days + 1.915 * np.sin(anomaly) + 0.02 * np.sin(2 * anomaly)
    )
    tilt = np.radians(23.439 - 0.0000004 * days)
    ascension = np.arctan2(np.cos(tilt) * np.sin(longitude), np.cos(longitude))
    declination = np.arcsin(np.sin(tilt) * np.sin(longitude))
    hour = np.radians(280.46062 + 360.98564737 * days + LON) - ascension
    lat = np.radians(LAT)
    elevation = np.arcsin(
        np.sin(lat) * np.sin(declination) + np.cos(lat) * np.cos(declination) * np.cos(hour)
    )
    azimuth = np.arctan2(
        -np.sin(hour), np.tan(declination) * np.cos(lat) - np.sin(lat) * np.cos(hour)
    )
    return float(np.degrees(elevation)), float(np.degrees(azimuth) % 360)


def building_heights(
    file: Path, origin: Sequence[float], shape: tuple[int, int], transform: Affine
) -> np.ndarray:
    """Roof height above ground per cell, from the same triangles the 3D view draws."""
    packed = json.loads(file.read_text(encoding="utf-8"))
    points = (
        np.frombuffer(base64.b64decode(packed["vertices"]), "<i2").reshape(-1, 4)[:, :3]
        * packed["step_m"]
    )
    index = np.frombuffer(base64.b64decode(packed["triangles"]), "<u4").reshape(-1, 3)
    corners = points[index]
    column = (
        corners[:, :, 0] + origin[0] - transform.c
    ) / transform.a - 0.5  # in cells, counted from cell centres
    row = (transform.f - corners[:, :, 1] - origin[1]) / -transform.e - 0.5
    grid = np.zeros(shape, dtype="float32")
    twice_area = (column[:, 1] - column[:, 0]) * (row[:, 2] - row[:, 0]) - (
        column[:, 2] - column[:, 0]
    ) * (row[:, 1] - row[:, 0])
    for i in np.nonzero(np.abs(twice_area) > 1e-3)[0]:  # walls have no area from above
        r0, r1 = max(int(np.ceil(row[i].min())), 0), min(int(row[i].max()), shape[0] - 1)
        c0, c1 = max(int(np.ceil(column[i].min())), 0), min(int(column[i].max()), shape[1] - 1)
        if r1 < r0 or c1 < c0:
            continue
        r, c = np.mgrid[r0 : r1 + 1, c0 : c1 + 1]
        a = (
            (column[i, 1] - c) * (row[i, 2] - r) - (column[i, 2] - c) * (row[i, 1] - r)
        ) / twice_area[i]
        b = (
            (column[i, 2] - c) * (row[i, 0] - r) - (column[i, 0] - c) * (row[i, 2] - r)
        ) / twice_area[i]
        inside = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
        height = np.where(
            inside, a * corners[i, 0, 2] + b * corners[i, 1, 2] + (1 - a - b) * corners[i, 2, 2], 0
        )
        part = grid[r0 : r1 + 1, c0 : c1 + 1]
        np.maximum(part, height, out=part)
    return grid


def cast(
    trees: np.ndarray,
    buildings: np.ndarray,
    elevation: float,
    bearing: float,
    crown_from: float,
    target: tuple[slice, slice],
) -> np.ndarray:
    """OPEN, TREE or BUILDING for every ground cell of `target`. Grids have 1 m cells, north up.

    A ray leaves each cell towards the sun and is checked every metre. `bearing` counts
    from the grid's north. Outside the grid nothing casts shade, so leave a margin.
    """
    rows, columns = target
    shape = (rows.stop - rows.start, columns.stop - columns.start)
    rise = np.tan(np.radians(elevation))
    by_tree, by_building = np.zeros(shape, bool), np.zeros(shape, bool)
    tallest_tree, tallest = float(trees.max()), float(max(trees.max(), buildings.max()))
    for step in range(1, int(tallest / rise) + 2):
        dr = -round(step * np.cos(np.radians(bearing)))
        dc = round(step * np.sin(np.radians(bearing)))
        # The part of the target whose ray is still above the grid
        r0, r1 = max(rows.start + dr, 0), min(rows.stop + dr, trees.shape[0])
        c0, c1 = max(columns.start + dc, 0), min(columns.stop + dc, trees.shape[1])
        if r1 <= r0 or c1 <= c0:
            break
        here = (
            slice(r0 - rows.start - dr, r1 - rows.start - dr),
            slice(c0 - columns.start - dc, c1 - columns.start - dc),
        )
        there = (slice(r0, r1), slice(c0, c1))
        height = step * rise
        by_building[here] |= buildings[there] > height
        if height <= tallest_tree:
            crown = trees[there]
            by_tree[here] |= (crown > height) & (crown * crown_from <= height)
    # Where both are in the way, the building counts: its shade is there in winter too
    return np.where(by_building, BUILDING, np.where(by_tree, TREE, OPEN)).astype("uint8")


def coarsen(shade: np.ndarray, cell: int) -> np.ndarray:
    """Return the most frequent state in each block of cells."""
    rows, columns = (n // cell for n in shade.shape)
    blocks = shade[: rows * cell, : columns * cell].reshape(rows, cell, columns, cell)
    counts = np.stack([(blocks == state).sum(axis=(1, 3)) for state in (OPEN, TREE, BUILDING)])
    return counts.argmax(axis=0).astype("uint8")


def shade_png(
    shade: np.ndarray, transform: Affine, colours: dict[int, str], path: Path
) -> list[list[float]]:
    """Write a small picture where open ground is transparent. Return its lon/lat corners."""
    bounds = transform_bounds("EPSG:25833", "EPSG:3857", *array_bounds(*shade.shape, transform))
    out = np.zeros(shade.shape, dtype="uint8")
    reproject(
        shade,
        out,
        src_transform=transform,
        src_crs="EPSG:25833",
        dst_crs="EPSG:3857",
        dst_transform=from_bounds(*bounds, shade.shape[1], shade.shape[0]),
        resampling=Resampling.nearest,
    )
    palette = {OPEN: (0, 0, 0, 0)} | {
        state: (*(int(colour[i : i + 2], 16) for i in (1, 3, 5)), 255)
        for state, colour in colours.items()
    }
    with rasterio.open(
        path,
        "w",
        driver="PNG",
        count=1,
        height=out.shape[0],
        width=out.shape[1],
        dtype="uint8",
        nbits=2,
        zlevel=9,
    ) as dst:
        dst.write(out, 1)
        dst.write_colormap(1, palette)
    path.with_name(path.name + ".aux.xml").unlink(missing_ok=True)
    west, south, east, north = transform_bounds("EPSG:3857", "EPSG:4326", *bounds)
    return [[west, north], [east, north], [east, south], [west, south]]


def percent(hit: np.ndarray, of: np.ndarray) -> float:
    """Return the share of cells that are hit, in percent."""
    return round(100 * float(hit[of].mean()), 1)


def build(
    raw_dir: Path,
    cfg: dict,
    layers: dict[str, gpd.GeoDataFrame],
    origin: Sequence[float],
    web: Path,
) -> tuple[dict, dict, dict]:
    """Write pictures and figures for the map, and return the hours of sun for the heat step."""
    park = layers["boundary"].geometry.iloc[0]
    with rasterio.open(raw_dir / "vegetation_height_dm.tif") as src:
        raw, transform = src.read(1), src.transform
        trees = np.where(raw == src.nodata, 0, raw / 10).astype("float32")
    buildings = building_heights(web / "buildings_3d.json", origin, trees.shape, transform)

    left, bottom, right, top = park.bounds
    # Whole picture cells, so that the 2 m blocks line up
    r0, c0 = (int(v) // CELL * CELL for v in (transform.f - top, left - transform.c))
    r1, c1 = (int(np.ceil(v / CELL)) * CELL for v in (transform.f - bottom, right - transform.c))
    if min(r0, c0) < 0 or r1 > trees.shape[0] or c1 > trees.shape[1]:
        raise SystemExit(
            "Data check failed:\n- the vegetation heights do not cover the whole park"
        )
    target = (slice(r0, r1), slice(c0, c1))
    shape, corner = (r1 - r0, c1 - c0), from_origin(transform.c + c0, transform.f - r0, 1, 1)

    def cells(geometries: Iterable[BaseGeometry]) -> np.ndarray:
        return rasterize(
            geometries, shape, transform=corner, all_touched=False, dtype="uint8"
        ).astype(bool)

    inside = ~geometry_mask([park], shape, corner)
    land = inside & ~cells(layers["water"].geometry) & (buildings[target] == 0)
    paths = land & cells(layers["paths"].geometry.buffer(1))
    furniture = layers["furniture"]
    benches = furniture[furniture["kind"] == "Bench"].geometry
    bench_row = (corner.f - benches.y).astype(int).clip(0, shape[0] - 1).to_numpy()
    bench_column = (benches.x - corner.c).astype(int).clip(0, shape[1] - 1).to_numpy()

    # The grid's north is turned slightly against true north
    turn = (LON - 15) * np.sin(np.radians(LAT))
    day = datetime.fromisoformat(cfg["day"]).replace(tzinfo=ZONE)
    first, last = cfg["hours"]
    moments = [
        day.replace(hour=m // 60, minute=m % 60) for m in range(first * 60, last * 60 + 1, 30)
    ]

    def moment(when: datetime, crown_from: float = cfg["crown_from"]) -> np.ndarray:
        elevation, azimuth = sun_position(when)
        return cast(trees, buildings, elevation, azimuth - turn, crown_from, target)

    with ThreadPoolExecutor(4) as pool:
        states = list(pool.map(moment, moments))
        others = {
            share: pool.submit(moment, day.replace(hour=14), share)
            for share in cfg["compare_crown_from"]
        }
        others = {share: percent(job.result() != OPEN, land) for share, job in others.items()}

    # Trapezoid rule: the first and the last moment stand for a quarter of an hour each
    weight = np.full(len(moments), 0.5)
    weight[[0, -1]] = 0.25
    sun_hours = sum(w * (s == OPEN) for w, s in zip(weight, states)).astype("float32")

    pictures = web / "shade"
    pictures.mkdir(parents=True, exist_ok=True)
    hours, corners, at_benches = [], None, []
    coarse = from_origin(corner.c, corner.f, CELL, CELL)
    for when, state in zip(moments, states):
        if when.minute:
            continue
        masked = np.where(inside, state, OPEN).astype("uint8")
        corners = shade_png(
            coarsen(masked, CELL),
            coarse,
            {TREE: cfg["tree_colour"], BUILDING: cfg["building_colour"]},
            pictures / f"{when.hour:02}.png",
        )
        shaded = state != OPEN
        at_benches.append(shaded[bench_row, bench_column])
        hours.append(
            {
                "hour": when.hour,
                "sun_elevation": round(sun_position(when)[0]),
                "land_percent": percent(shaded, land),
                "path_percent": percent(shaded, paths),
                "bench_percent": round(100 * float(shaded[bench_row, bench_column].mean()), 1),
                "building_percent": percent(state == BUILDING, land),
            }
        )

    # One 0 or 1 per full hour for each bench; access.py puts them on the map
    names = furniture.loc[benches.index, "osm_id"]
    (settings.PROCESSED / "bench_shade.json").write_text(
        json.dumps(
            {
                "day": cfg["day"],
                "hours": [h["hour"] for h in hours],
                "shaded": {
                    name: "".join("01"[int(s)] for s in row)
                    for name, row in zip(names, np.array(at_benches).T)
                },
            },
            indent=0,
        ),
        encoding="utf-8",
    )

    classes = [(float(c["below"]), c["colour"]) for c in cfg["sun_classes"]]
    blocks = np.where(land, sun_hours, np.nan)[: shape[0], : shape[1]]
    sun_corners = rasters.classified_png(
        blocks[::CELL, ::CELL], coarse, classes, web / "sun_hours.png"
    )
    stats = {
        "day": cfg["day"],
        "from_hour": first,
        "to_hour": last,
        "crown_from": cfg["crown_from"],
        "hours": hours,
        "sun_classes": rasters.class_shares(sun_hours[land], classes, " h", int(land.sum())),
        "crown_from_check": [{"crown_from": k, "land_percent_14": v} for k, v in others.items()],
        "benches": len(benches),
    }
    grids = {
        "sun_hours": np.where(inside, sun_hours, np.nan),
        "land": land,
        "transform": corner,
        "tallest_m": float(buildings.max()),
    }
    return stats, {"shade_corners": corners, "sun_hours_corners": sun_corners}, grids
