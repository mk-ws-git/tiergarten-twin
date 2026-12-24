"""Where the loss of trees would matter most.

Three signs say where trees may be lost: sensitive species, trees that grow old together, and
ground that turned less green in dry summers. A scenario then says what would go with them: it
takes the crowns of all species with a low drought tolerance off the 2020 vegetation heights and
casts the summer shade again.

It is a guide, not a forecast. Nobody examined the trees, and not all sensitive trees would die.
"""

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from rasterio.features import geometry_mask, rasterize
from rasterio.warp import transform, transform_bounds
from scipy.spatial import cKDTree

from . import canopy, settings, shade
from .export import to_geojson
from .resilience import hexagons

SIGNS = ("low", "age", "dry")


def crown_owner(
    cells: np.ndarray, trunks: np.ndarray, crowns: np.ndarray, reach: float
) -> np.ndarray:
    """Return the tree that each piece of canopy most likely belongs to, or -1.

    A wide crown reaches further than a narrow one, so distance counts in crown radii.
    Beyond `reach` radii the canopy belongs to a tree that the register does not have.
    """
    distance, near = cKDTree(trunks).query(cells, k=min(6, len(trunks)), workers=-1)
    distance, near = (a.reshape(len(cells), -1) for a in (distance, near))
    radii = distance / (crowns[near] / 2)
    row, best = np.arange(len(cells)), radii.argmin(axis=1)
    return np.where(radii[row, best] <= reach, near[row, best], -1)


def close_in_time(years: np.ndarray, span: int) -> float:
    """Return the largest share of trees planted within `span` years of each other."""
    years = np.sort(years)
    if not len(years):
        return 0.0
    return float(
        max(np.searchsorted(years, years + span, "left") - np.arange(len(years))) / len(years)
    )


def pieces(paths: gpd.GeoDataFrame, length: float) -> gpd.GeoSeries:
    """Paths cut into parts of about the same length."""
    parts = []
    for line in paths.geometry.explode():
        n = max(1, round(line.length / length))
        cuts = np.linspace(0, line.length, n + 1)
        parts += [shapely.ops.substring(line, a, b) for a, b in zip(cuts, cuts[1:])]
    return gpd.GeoSeries(parts, crs=paths.crs)


def less_green(
    trees: gpd.GeoDataFrame, picture: Path, corners: list, colours: dict
) -> list[bool | None]:
    """Whether each tree stands where the dry-summer map shows a steady loss.

    None where that map is empty.
    """
    (west, north), _, (east, south), _ = corners
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", west, south, east, north)
    with rasterio.open(picture) as src:
        pixels = src.read()
    x, y = (
        np.array(v) for v in transform(trees.crs, "EPSG:3857", trees.geometry.x, trees.geometry.y)
    )
    rows, columns = pixels.shape[1:]
    row, column = (
        ((north - y) / (north - south) * rows).astype(int),
        ((x - west) / (east - west) * columns).astype(int),
    )
    on = (row >= 0) & (row < rows) & (column >= 0) & (column < columns)
    loss = {
        tuple(int(colours[name][i : i + 2], 16) for i in (1, 3, 5))
        for name in ("strong_less", "less")
    }
    found = []
    for r, c, inside in zip(row, column, on):
        red, green, blue, seen = pixels[:, r, c] if inside else (0, 0, 0, 0)
        found.append((int(red), int(green), int(blue)) in loss if seen else None)
    return found


def signs_of(group: gpd.GeoDataFrame, cfg: dict) -> dict:
    """Return the three signs of one hectare: the value behind each, and how many apply."""
    rated, seen = group["class"].dropna(), group["dry"].dropna()
    values = {
        "low": (rated == "low").mean(),
        "age": close_in_time(group["planted"].dropna().to_numpy(), cfg["age_span"]),
        "dry": seen.astype(float).mean() if len(seen) else 0.0,
    }
    percent = {f"{name}_percent": round(100 * float(value)) for name, value in values.items()}
    return percent | {"signs": count_signs(percent, cfg["from_percent"])}


def count_signs(percent: dict, limits: dict) -> int:
    """Count the signs that reach their limit."""
    return sum(int(percent[f"{name}_percent"] >= limits[name]) for name in SIGNS)


def build(cfg: dict, layers: dict[str, gpd.GeoDataFrame], web: Path) -> dict:
    """Write the signs of each hectare and the shade that would be lost."""
    own, light = cfg["risk"], cfg["shade"]
    park, trees = layers["boundary"].geometry.iloc[0], layers["trees"]
    ratings = json.loads((web / "resilience.json").read_text(encoding="utf-8"))["ratings"]
    crowns = json.loads((web / "tree_benefits.json").read_text(encoding="utf-8"))["crown_m"]
    drought = json.loads((web / "drought.json").read_text(encoding="utf-8"))
    if len(crowns) != len(trees):
        raise SystemExit(
            "Data check failed:\n- tree_benefits.json has other trees, "
            "run `tiergarten benefits` first"
        )
    known = [c for c in crowns if c]
    crowns = np.array([c or np.median(known) for c in crowns])
    trees = trees.assign(
        **{
            "class": [ratings[name].get("class") for name in trees["species"]],
            "dry": less_green(
                trees,
                web / "drought" / "compare.png",
                drought["corners"],
                cfg["drought"]["colours"],
            ),
        }
    )

    with rasterio.open(settings.RAW / "canopy" / "vegetation_height_dm.tif") as src:
        raw, grid = src.read(1), src.transform
    heights = np.where(raw == src.nodata, 0, raw / 10).astype("float32")
    buildings = shade.building_heights(
        web / "buildings_3d.json", tuple(cfg["scene"]["origin"]), heights.shape, grid
    )
    left, bottom, right, top = park.bounds
    r0, c0 = int(grid.f - top), int(left - grid.c)
    r1, c1 = int(grid.f - bottom) + 1, int(right - grid.c) + 1
    target, shape = (slice(r0, r1), slice(c0, c1)), (r1 - r0, c1 - c0)
    corner = rasterio.transform.from_origin(grid.c + c0, grid.f - r0, 1, 1)
    inside = ~geometry_mask([park], shape, corner)
    land = (
        inside
        & ~rasterize(layers["water"].geometry, shape, transform=corner).astype(bool)
        & (buildings[target] == 0)
    )

    turn = (shade.LON - 15) * np.sin(
        np.radians(shade.LAT)
    )  # grid north against true north, as in shade.py
    day = datetime.fromisoformat(light["day"]).replace(tzinfo=shade.ZONE)
    first, last = own["hours"]

    def shaded(crown_heights: np.ndarray) -> np.ndarray:
        """Return one layer per full hour that tells whether the ground is in shade."""

        def moment(hour: int) -> np.ndarray:
            elevation, azimuth = shade.sun_position(day.replace(hour=hour))
            return (
                shade.cast(
                    crown_heights,
                    buildings,
                    elevation,
                    azimuth - turn,
                    light["crown_from"],
                    target,
                )
                != shade.OPEN
            )

        with ThreadPoolExecutor(4) as pool:
            return np.stack(list(pool.map(moment, range(first, last + 1))))

    rows, columns = np.nonzero(heights >= own["canopy_from_m"])
    cells = np.c_[grid.c + columns + 0.5, grid.f - rows - 0.5]
    trunks = np.c_[trees.geometry.x, trees.geometry.y]
    low = (trees["class"] == "low").to_numpy()

    def without_low(reach: float) -> tuple[np.ndarray, np.ndarray]:
        owner = crown_owner(cells, trunks, crowns, reach)
        gone = (owner >= 0) & low[owner]
        left_over = heights.copy()
        left_over[rows[gone], columns[gone]] = 0
        return left_over, owner

    furniture = layers["furniture"]
    benches = furniture[furniture["kind"] == "Bench"][["osm_id", "geometry"]]
    at = (
        (corner.f - benches.geometry.y).astype(int).clip(0, shape[0] - 1),
        (benches.geometry.x - corner.c).astype(int).clip(0, shape[1] - 1),
    )
    ways = land & rasterize(layers["paths"].geometry.buffer(1), shape, transform=corner).astype(
        bool
    )

    def totals(state: np.ndarray) -> dict:
        return {
            "path_percent": round(100 * float(state[:, ways].mean()), 1),
            "benches": int(state[:, at[0], at[1]].all(axis=0).sum()),
        }

    before = shaded(heights)
    cut, owner = without_low(own["reach"])
    after = shaded(cut)
    in_park = ~geometry_mask([park], heights.shape, grid)[rows, columns]

    parts = pieces(layers["paths"], own["piece_m"])
    number = (
        rasterize(
            ((g, i + 1) for i, g in enumerate(parts.buffer(1.5))),
            shape,
            transform=corner,
            dtype="int32",
        )
        * land
    )
    count = np.bincount(number.ravel(), minlength=len(parts) + 1)[1:]

    def mean(state: np.ndarray) -> np.ndarray:
        total = np.bincount(number.ravel(), state.mean(axis=0).ravel(), len(parts) + 1)[1:]
        return total / np.maximum(count, 1)

    was, stays = mean(before), mean(after)
    lost = np.round(100 * (was - stays))
    lines = gpd.GeoDataFrame(
        {
            "before": np.round(100 * was).astype(int),
            "after": np.round(100 * stays).astype(int),
            "lost": lost.astype(int),
        },
        geometry=parts,
    )
    shown = lines[(lost >= own["path_from_percent"]) & (count > 0)]

    hours = [state[:, at[0], at[1]].sum(axis=0) for state in (before, after)]
    seats = benches.assign(before=hours[0], after=hours[1], lost=hours[0] - hours[1])
    seats = seats[seats["lost"] >= own["bench_from_hours"]]

    honeycomb = hexagons(trees.total_bounds, cfg["resilience"]["cell_m2"], trees.crs)
    placed = trees.sjoin(honeycomb, predicate="intersects").drop_duplicates("tree_id")
    middles, hectares = shown.set_geometry(shown.geometry.interpolate(0.5, normalized=True)), []
    for cell, group in placed.groupby("index_right"):
        area = honeycomb.geometry[cell].intersection(park)
        if group["class"].notna().sum() < cfg["resilience"]["least_trees"] or area.is_empty:
            continue
        path_m = round(float(shown.geometry[middles.intersects(area)].length.sum()))
        lose = int(seats.intersects(area).sum())
        hectares.append(
            {
                "trees": len(group),
                **signs_of(group, own),
                "path_m": path_m,
                "benches": lose,
                "shade": int(path_m >= own["hectare_path_m"] or lose > 0),
                "geometry": area,
            }
        )
    hectares = gpd.GeoDataFrame(hectares, crs=trees.crs)

    def most(limits: dict) -> int:
        """Hectares with two signs or more that would also lose shade."""
        return sum(
            row["shade"] and count_signs(row, limits) >= 2 for row in hectares.to_dict("records")
        )

    web_crs = cfg["area"]["web_crs"]
    to_geojson(hectares, web / "risk_areas.json", web_crs)
    to_geojson(shown, web / "risk_paths.json", web_crs)
    to_geojson(seats, web / "risk_benches.json", web_crs)
    stats = {
        "day": light["day"],
        "hours": own["hours"],
        "from_percent": own["from_percent"],
        "age_span": own["age_span"],
        "path_from_percent": own["path_from_percent"],
        "bench_from_hours": own["bench_from_hours"],
        "hectare_path_m": own["hectare_path_m"],
        "all_benches": len(benches),
        "low_trees": int(low.sum()),
        "canopy_low_percent": round(100 * float(((owner >= 0) & low[owner])[in_park].mean()), 1),
        "canopy_unknown_percent": round(100 * float((owner < 0)[in_park].mean()), 1),
        "before": totals(before),
        "after": totals(after),
        "reach": own["reach"],
        "compare_reach": [
            {"reach": r, **totals(shaded(without_low(r)[0]))} for r in own["compare_reach"]
        ],
        "path_km": round(float(shown.length.sum()) / 1000, 1),
        "path_half_km": round(float(shown[shown["lost"] >= 50].length.sum()) / 1000, 1),
        "benches": len(seats),
        "hectares": len(hectares),
        "with": {
            name: int((hectares[f"{name}_percent"] >= own["from_percent"][name]).sum())
            for name in SIGNS
        },
        "by_signs": [int((hectares["signs"] == n).sum()) for n in range(len(SIGNS) + 1)],
        "with_shade": int(hectares["shade"].sum()),
        "both": int(((hectares["signs"] >= 1) & (hectares["shade"] == 1)).sum()),
        "most": most(own["from_percent"]),
        "compare_most": [most(limits) for limits in own["compare_from_percent"]],
    }
    (web / "risk.json").write_text(json.dumps(stats, separators=(",", ":")), encoding="utf-8")
    return stats


def run(cfg: dict, force: bool = False) -> None:
    """Needs the last build, with its drought scores, crown widths and dry-summer map."""
    canopy.download(
        cfg["vegetation_height"], cfg["berlin"]["window"], settings.RAW / "canopy", force
    )
    package = settings.PROCESSED / "tiergarten.gpkg"
    layers = {
        name: gpd.read_file(package, layer=name)
        for name in ("boundary", "trees", "paths", "water", "furniture")
    }
    print(json.dumps(build(cfg, layers, settings.WEB_DATA), indent=1))
