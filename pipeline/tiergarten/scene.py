"""Extra data for the 3D view: where the scene sits on the web map, and trees no register lists."""

import json
from collections.abc import Sequence
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.features import geometry_mask
from shapely.geometry.base import BaseGeometry

EARTH_M = 40075016.68557849  # length of the web map's equator
RADIUS = 4  # cells: two estimated trees are at least this far apart


def placement(origin: tuple[float, float]) -> dict:
    """How one metre east, north and up at the park looks on the web map (0 to 1 across the world).

    The official grid is turned about 1.3 degrees against the web map here, so a plain
    shift would put buildings beside their plots.
    """
    to_web = Transformer.from_crs(25833, 3857, always_xy=True)

    def web(x: float, y: float) -> np.ndarray:
        east, north = to_web.transform(x, y)
        return np.array([east / EARTH_M + 0.5, 0.5 - north / EARTH_M])

    # Measured to both sides, so that the small error is shared between
    # east and west, north and south
    start, reach = web(*origin), 1000
    east = (web(origin[0] + reach, origin[1]) - web(origin[0] - reach, origin[1])) / (2 * reach)
    north = (web(origin[0], origin[1] + reach) - web(origin[0], origin[1] - reach)) / (2 * reach)
    return {
        "origin": start.tolist(),
        "east": east.tolist(),
        "north": north.tolist(),
        "up": float(np.hypot(*east)),
    }


def peaks(
    heights: np.ndarray, allowed: np.ndarray, lowest: float
) -> tuple[np.ndarray, np.ndarray]:
    """Cells that are the highest within RADIUS: a common, rough way to place single trees."""
    padded = np.pad(np.nan_to_num(heights), RADIUS)
    # A tiny slope decides between neighbours of equal height
    padded = padded + np.arange(padded.size, dtype="float64").reshape(padded.shape) * 1e-9
    views = np.lib.stride_tricks.sliding_window_view(padded, (2 * RADIUS + 1,) * 2)
    rows = [views[i].max(axis=(1, 2)) for i in range(heights.shape[0])]
    middle = padded[RADIUS:-RADIUS, RADIUS:-RADIUS]
    return np.nonzero((middle == np.array(rows)) & allowed & (middle >= lowest))


def build(
    raw_dir: Path,
    park: BaseGeometry,
    gaps: gpd.GeoDataFrame,
    trees: gpd.GeoDataFrame,
    origin: Sequence[float],
    cfg: dict,
    web: Path,
) -> dict:
    """Write the trees that the register lacks for the 3D view."""
    with rasterio.open(raw_dir / "vegetation_height_dm.tif") as src:
        raw, transform = src.read(1), src.transform
        heights = np.where(raw == src.nodata, np.nan, raw / 10)

    def cells(shape: BaseGeometry) -> np.ndarray:
        return geometry_mask([shape], heights.shape, transform, invert=True)

    # Inside the park the register comes first; elsewhere only the 2020 raster knows the trees
    allowed = (cells(park.buffer(cfg["trees_within_m"])) & ~cells(park)) | cells(gaps.union_all())
    row, column = peaks(heights, allowed, cfg["trees_from_m"])
    x, y = rasterio.transform.xy(transform, row, column)
    points = np.column_stack(
        [np.array(x) - origin[0], np.array(y) - origin[1], heights[row, column]]
    ).round(1)
    both = trees.dropna(subset=["height_m", "crown_m"])
    ratio = round(float((both["crown_m"] / both["height_m"]).median()), 2)
    (web / "scene.json").write_text(
        json.dumps(
            {
                "placement": placement(origin),
                "crown_per_height": ratio,
                "estimated_trees": points.ravel().tolist(),
            },
            separators=(",", ":"),
        )
    )
    return {
        "estimated_trees": len(points),
        "crown_per_height": ratio,
        "crown_ratio_from_trees": len(both),
    }
