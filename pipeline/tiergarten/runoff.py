"""Where rain would run and gather, worked out from the shape of the ground.

This is a terrain model, not a flood simulation. It answers one question: if rain does not
soak in, which way is down, and where can it not get out? It knows no drains, no pumps,
no pipes under paths, no rain amount and no time.

1. The 1 m terrain is averaged to 2 m cells. Buildings are walls. Ponds, canals and the
   edge of the study window are outlets: water that reaches them has left the ground.
2. "Priority flood" (Barnes et al. 2014) starts at the outlets and always continues from the
   lowest open cell. It raises every hollow to the level at which it would spill over, and
   gives each cell one neighbour that its water runs to.
3. Following these neighbours adds up the land that drains through each cell. Water that
   reaches a hollow stays there.
4. The park is almost flat, so a few centimetres can turn a flow path. The whole calculation
   is repeated with small random height errors. Only what keeps coming back is shown.
"""

import heapq
import json
from collections.abc import Sequence
from pathlib import Path

import geopandas as gpd
import numba
import numpy as np
import pandas as pd
import rasterio
from affine import Affine
from rasterio.features import rasterize, shapes
from rasterio.transform import from_origin
from scipy import ndimage
from shapely.geometry import LineString, shape
from shapely.geometry.base import BaseGeometry

from .terrain import mosaic

# Neighbours: row step, column step
STEPS = np.array([(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)])


@numba.njit(cache=True)
def route(
    ground: np.ndarray, outlet: np.ndarray, wall: np.ndarray
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Spill level, receiving cell (-1 at outlets) and the order in which cells were reached."""
    rows, cols = ground.shape
    size = rows * cols
    spill = np.full(size, np.nan)
    receiver = np.full(size, -1, dtype=np.int64)
    order = np.empty(size, dtype=np.int64)
    queue = [(0.0, np.int64(0), np.int64(0)) for _ in range(0)]
    done, count, ticket = np.zeros(size, dtype=np.bool_), 0, 0
    for r in range(rows):
        for c in range(cols):
            if outlet[r, c] and not wall[r, c]:
                cell = r * cols + c
                spill[cell] = ground[r, c]
                done[cell] = True
                heapq.heappush(queue, (spill[cell], ticket, np.int64(cell)))
                ticket += 1
    while queue:
        level, _, cell = heapq.heappop(queue)
        order[count] = cell
        count += 1
        r, c = cell // cols, cell % cols
        # On a slope, water takes the steepest way down. In a hollow it follows the way the
        # flood came in, which is the way out. Both lead to a cell that was reached earlier.
        if not outlet[r, c]:
            best = 0.0
            for dr, dc in STEPS:
                rr, cc = r + dr, c + dc
                if 0 <= rr < rows and 0 <= cc < cols and not np.isnan(spill[rr * cols + cc]):
                    drop = (level - spill[rr * cols + cc]) / np.sqrt(dr * dr + dc * dc)
                    if drop > best:
                        best, receiver[cell] = drop, rr * cols + cc
        for dr, dc in STEPS:
            rr, cc = r + dr, c + dc
            if 0 <= rr < rows and 0 <= cc < cols and not wall[rr, cc]:
                other = rr * cols + cc
                if not done[other]:
                    done[other] = True
                    spill[other] = max(level, ground[rr, cc])
                    receiver[other] = cell
                    heapq.heappush(queue, (spill[other], ticket, np.int64(other)))
                    ticket += 1
    return spill.reshape(rows, cols), receiver, order[:count]


@numba.njit(cache=True)
def accumulate(receiver: np.ndarray, order: np.ndarray, own: np.ndarray) -> np.ndarray:
    """Area that drains through each cell, its own included."""
    total = own.copy()
    for i in range(len(order) - 1, -1, -1):
        cell = order[i]
        if receiver[cell] >= 0:
            total[receiver[cell]] += total[cell]
    return total


def coarsen(grid: np.ndarray, cell: int) -> np.ndarray:
    """Average a grid in blocks of `cell` cells."""
    rows, cols = (n // cell * cell for n in grid.shape)
    return grid[:rows, :cols].reshape(rows // cell, cell, cols // cell, cell).mean(axis=(1, 3))


def model(
    ground: np.ndarray, outlet: np.ndarray, wall: np.ndarray, cell: int
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Hollow depth (m), drained area (m²), receiver and order for one version of the ground."""
    spill, receiver, order = route(ground.astype("float64"), outlet, wall)
    own = np.where(wall, 0.0, float(cell * cell)).ravel()
    drained = accumulate(receiver, order, own).reshape(ground.shape)
    # Closed courtyards are never reached: no statement about them
    depth = np.where(np.isnan(spill) | outlet | wall, 0, spill - ground)
    return depth, drained, receiver, order


def hollows(
    depth: np.ndarray, drained: np.ndarray, cell: int, limits: dict
) -> tuple[np.ndarray, dict[str, np.ndarray]]:
    """Give each large enough hollow a number. Water touching at a corner counts as connected."""
    # A few centimetres of depth are left out of the outline, or every puddle would join the next
    labels, count = ndimage.label(depth >= limits["edge_m"], structure=np.ones((3, 3)))
    ids = np.arange(1, count + 1)
    figures = {
        "depth_m": ndimage.maximum(depth, labels, ids),
        "area_m2": ndimage.sum_labels(np.ones_like(depth), labels, ids) * cell**2,
        "volume_m3": ndimage.sum_labels(depth, labels, ids) * cell**2,
        "drains_m2": ndimage.maximum(drained, labels, ids),
    }
    keep = np.logical_and.reduce([np.asarray(figures[k]) >= limits[k] for k in figures])
    number = np.zeros(count + 1, dtype=int)
    number[1:][keep] = np.arange(1, keep.sum() + 1)
    return number[labels], {k: np.asarray(v)[keep] for k, v in figures.items()}


def height_error(
    shape_: tuple[int, ...], rng: np.random.Generator, sd: float, reach_cells: float
) -> np.ndarray:
    """Random height errors. Neighbouring cells err together, as in a laser survey."""
    noise = ndimage.gaussian_filter(rng.standard_normal(shape_), reach_cells)
    return noise * (sd / noise.std())


def flow_lines(
    drained: np.ndarray,
    receiver: np.ndarray,
    order: np.ndarray,
    agree: np.ndarray,
    inside: np.ndarray,
    transform: Affine,
    from_m2: float,
) -> list[dict]:
    """Join cells with enough water into lines, broken where two of them meet."""
    cols = drained.shape[1]
    strong = ((drained >= from_m2) & inside).ravel()
    incoming = np.zeros(strong.size, dtype=int)
    for cell in np.flatnonzero(strong):
        if receiver[cell] >= 0 and strong[receiver[cell]]:
            incoming[receiver[cell]] += 1

    def place(cell: int) -> tuple[float, float]:
        return transform * (cell % cols + 0.5, cell // cols + 0.5)

    lines = []
    for start in np.flatnonzero(strong & (incoming != 1)):
        path = [start]
        while receiver[path[-1]] >= 0:
            path.append(receiver[path[-1]])
            if not strong[path[-1]] or incoming[path[-1]] != 1:
                break
        if len(path) > 1:
            lines.append(
                {
                    "drains_m2": float(drained.ravel()[path[-2]]),
                    "agree": float(np.mean(agree.ravel()[path[:-1]])),
                    "geometry": LineString([place(c) for c in path]),
                }
            )
    return lines


def prepare(
    heights: np.ndarray,
    transform: Affine,
    window: Sequence[float],
    water: gpd.GeoDataFrame,
    buildings: gpd.GeoDataFrame,
    cell: int,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, Affine]:
    """Cut the window and mark outlets and walls on the coarser grid."""
    west, south, east, north = window
    r0, c0 = round(transform.f - north), round(west - transform.c)
    ground = coarsen(heights[r0 : r0 + north - south, c0 : c0 + east - west], cell)
    grid = from_origin(west, north, cell, cell)

    def cells(geometry: gpd.GeoSeries) -> np.ndarray:
        return rasterize(geometry, ground.shape, transform=grid, fill=0, default_value=1).astype(
            bool
        )

    wall = cells(buildings.geometry) if len(buildings) else np.zeros(ground.shape, dtype=bool)
    outlet = cells(water.geometry) if len(water) else np.zeros(ground.shape, dtype=bool)
    outlet[[0, -1], :] = outlet[:, [0, -1]] = True
    return ground, outlet & ~wall, wall, grid


def catchments(
    ground: np.ndarray, outlet: np.ndarray, wall: np.ndarray, cell: int, limits: dict
) -> tuple[np.ndarray, dict[str, np.ndarray], np.ndarray, np.ndarray, np.ndarray]:
    """One full run.

    Hollows keep their water; `fill_mm` later says how much rain makes them spill.
    """
    depth, drained, receiver, order = model(ground, outlet, wall, cell)
    number, figures = hollows(depth, drained, cell, limits)
    flat = number.ravel()
    leaves = (receiver >= 0) & (flat > 0) & (flat[receiver] != flat)
    receiver = np.where(leaves, -1, receiver)
    own = np.where(wall, 0.0, float(cell * cell)).ravel()
    drained = accumulate(receiver, order, own)
    # A hollow can have several ways in and out, so add up everything that ends in it
    ends = (receiver < 0) & (flat > 0)
    figures["drains_m2"] = np.bincount(flat[ends], drained[ends], minlength=number.max() + 1)[1:]
    return number, figures, drained.reshape(ground.shape), receiver, order


@numba.njit(cache=True)
def _pass_on(end: np.ndarray, receiver: np.ndarray, order: np.ndarray) -> None:
    for cell in order:  # every receiver comes earlier in the order than its givers
        if receiver[cell] >= 0:
            end[cell] = end[receiver[cell]]


def destinations(
    number: np.ndarray, water: np.ndarray, receiver: np.ndarray, order: np.ndarray
) -> np.ndarray:
    """Where the water of each cell ends: 1 hollow, 2 water body, 3 beyond the study window."""
    end = np.where(number > 0, 1, np.where(water, 2, 3)).ravel()
    _pass_on(end, receiver, order)
    return end.reshape(number.shape)


def compare(
    official_file: Path,
    number: np.ndarray,
    usable: np.ndarray,
    sure: np.ndarray,
    grid: Affine,
    cell: int,
    from_cm: float,
) -> dict:
    """Share of our hollows that the official simulation also puts under water."""
    with rasterio.open(official_file) as src:
        view = src.window(
            grid.c, grid.f - number.shape[0] * cell, grid.c + number.shape[1] * cell, grid.f
        )
        view = view.round_offsets().round_lengths()
        depth = src.read(1, window=view).astype("float64")
    if depth.shape != tuple(n * cell for n in number.shape):
        raise SystemExit(
            "Data check failed:\n- the official rain map does not cover the study window"
        )
    usable = usable & (
        coarsen((depth < 0).astype(float), cell) == 0
    )  # codes for buildings and water
    wet = coarsen(depth, cell) >= from_cm

    def percent(where: np.ndarray) -> int:
        return round(100 * float(wet[where & usable].mean()))

    return {
        "from_cm": from_cm,
        "hollows_percent": percent(number > 0),
        "sure_hollows_percent": percent(sure),
        "park_percent": percent(np.ones_like(wet)),
    }


def ground_facts(raw_dir: Path, park: BaseGeometry) -> dict:
    """Return what the city's block maps say about soil and sealing inside the park."""

    def blocks(name: str, column: str) -> tuple[pd.Series, pd.Series]:
        gdf = gpd.read_file(raw_dir / f"{name}.geojson").set_crs("EPSG:25833", allow_override=True)
        part = gdf.make_valid().intersection(park).area
        known = (part >= 1000) & gdf[column].notna()  # slivers come from differing outlines
        return gdf.loc[known, column].astype(float), part[known]

    kf, area = blocks("soil_kf", "kf")
    sealed, sealed_area = blocks("sealing", "vg_2021")
    return {
        "soil_blocks": len(kf),
        "soil_ha": round(area.sum() / 1e4, 1),
        # centimetres a day to millimetres an hour
        "soaks_mm_h": [round(kf.min() * 10 / 24), round(kf.max() * 10 / 24)],
        "sealed_blocks": len(sealed),
        "sealed_percent": round(float(np.average(sealed, weights=sealed_area)), 1),
    }


def outlines(number: np.ndarray, transform: Affine) -> gpd.GeoDataFrame:
    """Turn numbered cells into outlines."""
    found = [
        (int(v), shape(s)) for s, v in shapes(number.astype("int32"), number > 0, 8, transform)
    ]
    return gpd.GeoDataFrame(
        {"number": [v for v, _ in found]}, geometry=[s for _, s in found], crs="EPSG:25833"
    ).dissolve("number")


def write(gdf: gpd.GeoDataFrame, path: Path) -> None:
    """Write a layer in longitude and latitude."""
    web = gdf.to_crs("EPSG:4326")
    web["geometry"] = web.geometry.set_precision(1e-6, mode="pointwise")
    collection = json.loads(web.to_json(drop_id=True))
    collection.pop("crs", None)
    path.write_text(json.dumps(collection, separators=(",", ":")), encoding="utf-8")


def build(
    raw: Path,
    terrain_cfg: dict,
    cfg: dict,
    window: Sequence[float],
    park: BaseGeometry,
    water: gpd.GeoDataFrame,
    buildings: gpd.GeoDataFrame,
    web: Path,
) -> dict:
    """Write hollows and flow paths, with how sure they are."""
    heights, transform = mosaic(raw / "terrain", terrain_cfg)
    cell, limits, sure_from = cfg["cell_m"], cfg["hollow"], cfg["sure_percent"] / 100
    ground, outlet, wall, grid = prepare(heights, transform, window, water, buildings, cell)
    number, figures, drained, receiver, order = catchments(ground, outlet, wall, cell, limits)

    rng, runs = np.random.default_rng(cfg["seed"]), cfg["runs"]
    ids = np.arange(1, number.max() + 1)
    found, path_again = np.zeros(len(ids)), np.zeros(ground.shape)
    near = round(cfg["path_within_m"] / cell)
    for _ in range(runs):
        error = height_error(ground.shape, rng, cfg["height_sd_m"], cfg["error_reach_m"] / cell)
        other, _, other_drained, _, _ = catchments(
            np.where(outlet, ground, ground + error), outlet, wall, cell, limits
        )
        # Found again: at least half of the hollow is a hollow in this run too
        found += np.asarray(ndimage.mean(other > 0, number, ids)) >= 0.5
        path_again += ndimage.binary_dilation(
            other_drained >= cfg["path_from_m2"] / 2, iterations=near
        )
    figures["agree"], path_again = found / runs, path_again / runs

    inside = rasterize([park], ground.shape, transform=grid).astype(bool)
    land = inside & ~outlet & ~wall
    mostly_inside = np.asarray(ndimage.mean(inside, number, ids)) >= 0.5
    table = outlines(number, grid)
    table["depth_cm"] = (figures["depth_m"] * 100).round()
    table["area_m2"] = figures["area_m2"].round()
    table["volume_m3"] = figures["volume_m3"].round()
    table["drains_m2"] = figures["drains_m2"].round()
    # Litres per square metre are millimetres of rain
    table["fill_mm"] = (1000 * figures["volume_m3"] / figures["drains_m2"]).round()
    table["agree_percent"] = (100 * figures["agree"]).round()
    table = table[mostly_inside].reset_index(drop=True)
    table["geometry"] = table.simplify(1.5)

    lines = gpd.GeoDataFrame(
        flow_lines(
            drained, receiver, order, path_again, inside & (number == 0), grid, cfg["path_from_m2"]
        ),
        crs="EPSG:25833",
    )
    lines = lines[lines.length >= cfg["path_min_m"]].reset_index(drop=True)
    lines["agree_percent"] = (100 * lines.pop("agree")).round()
    lines["drains_m2"] = lines["drains_m2"].round()
    lines["geometry"] = lines.simplify(1.5)

    end = destinations(
        number,
        outlet & (rasterize(water.geometry, ground.shape, transform=grid) > 0),
        receiver,
        order,
    )[land]
    sure = np.isin(number, ids[figures["agree"] >= sure_from])
    stats = {
        "hollows": len(table),
        "hollows_sure": int((table["agree_percent"] >= cfg["sure_percent"]).sum()),
        "hollow_percent": round(100 * float((number > 0)[land].mean()), 1),
        "ends_percent": {
            name: round(100 * float((end == code).mean()))
            for name, code in (("hollow", 1), ("water", 2), ("beyond", 3))
        },
        "spill_from_100_mm": int(
            (table["fill_mm"] <= 100).sum()
        ),  # the rain of the official extreme case
        "path_km": round(lines.length.sum() / 1000, 1),
        "path_agree_percent": round(
            float(np.average(lines["agree_percent"], weights=lines.length))
        ),
        "official": compare(
            raw / "runoff" / "official_depth.tif",
            number,
            land,
            sure,
            grid,
            cell,
            cfg["official"]["wet_from_cm"],
        ),
        "ground": ground_facts(raw / "runoff", park),
        "model": {
            k: cfg[k] for k in ("cell_m", "runs", "sure_percent", "path_from_m2", "path_within_m")
        }
        | {"height_error_cm": round(cfg["height_sd_m"] * 200), "hollow": limits},
        "terrain_revised": str(terrain_cfg["revised"]),
    }
    web.mkdir(parents=True, exist_ok=True)
    write(table, web / "runoff_hollows.json")
    write(lines, web / "runoff_paths.json")
    (web / "runoff_stats.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(json.dumps(stats))
    return stats
