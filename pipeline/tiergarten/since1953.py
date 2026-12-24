"""Which of today's trees stand where the aerial photo of June 1953 shows open ground.

In the photo, crowns, shrubs and their shadows are darker than the ground around them. Water is
dark too, and so is some bare ground. So the test only works one way: ground that is NOT dark had
no large crown. Dark places stay undecided. The photo lies up to 10 m off, so a tree counts as
standing on open ground only if nothing dark is within that distance.
"""

import json
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from numpy.lib.stride_tricks import sliding_window_view
from rasterio.features import rasterize
from rasterio.warp import transform
from scipy import ndimage

from . import history, settings

OPEN, UNCLEAR, WATER = "o", "u", "w"


def darker_than_around(
    photo: np.ndarray, skip: np.ndarray, cell: float, around_m: float
) -> np.ndarray:
    """How much darker each cell is than the median of its surroundings.

    Cells in `skip` do not count for the median.
    """
    step = max(
        1, round(4 / cell)
    )  # the surroundings change slowly, so every fourth metre is enough
    coarse = np.where(skip, np.nan, photo)[::step, ::step]
    reach = round(around_m / (step * cell))
    windows = sliding_window_view(
        np.pad(coarse, reach, constant_values=np.nan), (2 * reach + 1,) * 2
    )
    known = ~np.isnan(coarse)
    usual = np.full(coarse.shape, np.median(coarse[known]))
    usual[known] = np.nanmedian(windows[known].reshape(known.sum(), -1), axis=1)
    usual = ndimage.zoom(usual, step, order=1)[: photo.shape[0], : photo.shape[1]]
    full = np.pad(usual, [(0, n - m) for n, m in zip(photo.shape, usual.shape)], mode="edge")
    return full - photo


def spots(darker: np.ndarray, dark_from: float, least_cells: float) -> np.ndarray:
    """Dark places that are large enough for a crown.

    Smaller ones are grain and scratches in the film.
    """
    label, n = ndimage.label(darker >= dark_from)
    size = np.bincount(label.ravel(), minlength=n + 1)
    size[0] = 0
    return size[label] >= least_cells


def judge(
    dark: np.ndarray,
    by_water: np.ndarray,
    rows: np.ndarray,
    columns: np.ndarray,
    cell: float,
    clear_m: float,
) -> np.ndarray:
    """One letter per tree."""
    away = ndimage.distance_transform_edt(~dark) * cell
    return np.where(
        by_water[rows, columns], WATER, np.where(away[rows, columns] > clear_m, OPEN, UNCLEAR)
    )


def build(cfg: dict, layers: dict[str, gpd.GeoDataFrame], frame_cfg: dict, web: Path) -> dict:
    """Sort today's trees by what the photo of 1953 shows in their place."""
    trees = layers["trees"]
    width, height, grid = history.frame(frame_cfg)
    with rasterio.open(web / "history" / "y1953.jpg") as src:
        photo = src.read(1).astype("float32")
    if photo.shape != (height, width):
        raise SystemExit("Data check failed:\n- y1953.jpg does not fit the frame in history.yaml")
    cell = grid.a
    water = pd.concat([layers["water"].geometry, layers["context_water"].geometry]).buffer(
        cfg["clear_m"]
    )
    by_water = rasterize(water, photo.shape, transform=grid).astype(bool)
    darker = darker_than_around(
        ndimage.gaussian_filter(photo, 1 / cell), by_water, cell, cfg["around_m"]
    )
    columns, rows = (
        np.floor(v).astype(int)
        for v in ~grid * (trees.geometry.x.to_numpy(), trees.geometry.y.to_numpy())
    )
    outside = (
        (rows < 0) | (rows >= height) | (columns < 0) | (columns >= width)
    )  # nothing to see there
    rows, columns = rows.clip(0, height - 1), columns.clip(0, width - 1)

    def letters(dark_from: float) -> np.ndarray:
        dark = spots(darker, dark_from, cfg["least_m2"] / cell**2)
        return np.where(
            outside, UNCLEAR, judge(dark, by_water, rows, columns, cell, cfg["clear_m"])
        )

    found = letters(cfg["dark_from"])

    def percent(hit: np.ndarray, of: np.ndarray) -> float:
        return round(100 * float(hit[of].mean()), 1)

    everything, judged = np.ones(len(trees), bool), found != WATER
    planted = trees["planted"].to_numpy()
    west, south, east, north = frame_cfg["frame"]
    lon, lat = transform(
        trees.crs, "EPSG:4326", [west, east, east, west], [north, north, south, south]
    )
    stats = {
        "trees": len(trees),
        "counts": {letter: int((found == letter).sum()) for letter in (OPEN, UNCLEAR, WATER)},
        "open_percent": percent(found == OPEN, everything),
        "compare": [
            {"dark_from": d, "open_percent": percent(letters(d) == OPEN, everything)}
            for d in cfg["compare_dark_from"]
        ],
        "clear_m": cfg["clear_m"],
        # A tree of the register that was already large in 1953 should not stand
        # on open ground in the photo
        "early": {
            "before": cfg["early_before"],
            "trees": int((judged & (planted < cfg["early_before"])).sum()),
            "open": int(((found == OPEN) & (planted < cfg["early_before"])).sum()),
            "open_percent": percent(found == OPEN, judged & (planted < cfg["early_before"])),
        },
        "later": {
            "from": 1954,
            "open_percent": percent(found == OPEN, judged & (planted >= 1954)),
        },
        "corners": [[round(x, 6), round(y, 6)] for x, y in zip(lon, lat)],
        "found": "".join(found),  # one letter per tree, in the order of trees.json
    }
    (web / "since_1953.json").write_text(
        json.dumps(stats, separators=(",", ":")), encoding="utf-8"
    )
    return stats


def run(cfg: dict) -> None:
    """Needs the last build and the 1953 picture that the history step has prepared."""
    package = settings.PROCESSED / "tiergarten.gpkg"
    layers = {
        name: gpd.read_file(package, layer=name) for name in ("trees", "water", "context_water")
    }
    stats = build(cfg["since_1953"], layers, history.load(), settings.WEB_DATA)
    print(json.dumps({k: v for k, v in stats.items() if k != "found"}, indent=1))
