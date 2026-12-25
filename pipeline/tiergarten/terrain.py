"""Step 2b - heights and slope from Berlin's 1 m terrain model (bare ground).

The model describes the ground without trees and buildings. The slope is worked
out on 5 m cells: at 1 m, kerbs and measuring noise would hide the landform.
"""

import json
import zipfile
from collections.abc import Iterable, Sequence
from pathlib import Path

import numpy as np
import pyarrow.csv as pacsv
import rasterio
from affine import Affine
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import Resampling, reproject, transform_bounds
from shapely.geometry.base import BaseGeometry

from . import rasters

TILE_M = 2000
# Upper limit in percent, colour. Neutral steps, not an accessibility rating.
SLOPE_CLASSES = [(2, "#f3efdf"), (5, "#e3c98a"), (10, "#cf8a45"), (np.inf, "#8f3b1f")]
EARTH = 20037508.342789244


def points_to_grid(
    x: np.ndarray, y: np.ndarray, z: np.ndarray, west: float, north: float, size: int
) -> np.ndarray:
    """Place every point by its own coordinates, whatever order the file has."""
    grid = np.full((size, size), np.nan, dtype="float32")
    grid[np.floor(north - y).astype(int), np.floor(x - west).astype(int)] = z
    return grid


def mosaic(raw_dir: Path, cfg: dict) -> tuple[np.ndarray, Affine]:
    """Join the tiles of the terrain model."""
    xs, ys = cfg["tiles_x"], cfg["tiles_y"]
    west, north = xs[0] * 1000, ys[-1] * 1000 + TILE_M
    full = np.full((len(ys) * TILE_M, len(xs) * TILE_M), np.nan, dtype="float32")
    for x0 in xs:
        for y0 in ys:
            with (
                zipfile.ZipFile(raw_dir / f"{x0}_{y0}.zip") as archive,
                archive.open(archive.namelist()[0]) as handle,
            ):
                table = pacsv.read_csv(
                    handle,
                    pacsv.ReadOptions(column_names=["x", "y", "z"]),
                    pacsv.ParseOptions(delimiter=" "),
                )
            x, y, z = (table[c].to_numpy() for c in "xyz")
            row, col = north - (y0 * 1000 + TILE_M), x0 * 1000 - west
            full[row : row + TILE_M, col : col + TILE_M] = points_to_grid(
                x, y, z, x0 * 1000, y0 * 1000 + TILE_M, TILE_M
            )
    return full, from_origin(west, north, 1, 1)


def slope_percent(heights: np.ndarray, cell: int) -> np.ndarray:
    """Average to `cell` metres, then rise over run in percent."""
    rows, cols = (n // cell * cell for n in heights.shape)
    coarse = (
        heights[:rows, :cols].reshape(rows // cell, cell, cols // cell, cell).mean(axis=(1, 3))
    )
    dy, dx = np.gradient(coarse, cell)
    return np.hypot(dx, dy) * 100


def encode_terrarium(heights: np.ndarray) -> np.ndarray:
    """Pack heights into red, green and blue, the format the browser map reads.

    Steps of 3 cm are finer than the shading can show, and they halve the size of the files.
    """
    value = np.round((np.nan_to_num(heights, nan=0) + 32768) * 32) / 32
    return np.stack([value // 256, value % 256, (value % 1) * 256]).astype("uint8")


def web_tiles(
    heights: np.ndarray,
    transform: Affine,
    bbox: Sequence[float],
    zooms: Iterable[int],
    folder: Path,
) -> list[float]:
    """512 px tiles in the usual z/x/y scheme. Returns the lon/lat area covered."""
    fill = float(np.nanmedian(heights))
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *bbox)
    for zoom in zooms:
        size = 2 * EARTH / 2**zoom
        for tx in range(int((west + EARTH) // size), int((east + EARTH) // size) + 1):
            for ty in range(int((EARTH - north) // size), int((EARTH - south) // size) + 1):
                left, top = tx * size - EARTH, EARTH - ty * size
                out = np.full((512, 512), np.nan, dtype="float32")
                reproject(
                    heights,
                    out,
                    src_transform=transform,
                    src_crs="EPSG:25833",
                    src_nodata=np.nan,
                    dst_nodata=np.nan,
                    dst_crs="EPSG:3857",
                    dst_transform=from_bounds(left, top - size, left + size, top, 512, 512),
                    resampling=Resampling.average,
                )
                # Outside the downloaded area the ground is drawn flat at the median height
                rasters.write_picture(
                    folder / str(zoom) / str(tx) / f"{ty}.webp",
                    encode_terrarium(np.where(np.isnan(out), fill, out)),
                )
    return list(bbox)


def build(
    raw_dir: Path, cfg: dict, park: BaseGeometry, bbox: Sequence[float], processed: Path, web: Path
) -> tuple[dict, dict]:
    """Write relief, slope and height figures of the park."""
    heights, transform = mosaic(raw_dir, cfg)
    if np.isnan(heights).any():
        raise SystemExit(
            f"Data check failed:\n- terrain: {int(np.isnan(heights).sum())} cells without height"
        )
    outside = geometry_mask([park], heights.shape, transform, invert=False)
    inside = heights[~outside]

    left, bottom, right, top = (int(v) for v in park.buffer(100).bounds)
    r0, c0 = (int(transform.f) - top) // 5 * 5, (left - int(transform.c)) // 5 * 5
    r1, c1 = r0 + (top - bottom) // 5 * 5, c0 + (right - left) // 5 * 5
    window = heights[r0:r1, c0:c1]
    origin = (transform.c + c0, transform.f - r0)
    profile = {
        "driver": "GTiff",
        "count": 1,
        "dtype": "float32",
        "crs": "EPSG:25833",
        "compress": "deflate",
    }
    with rasterio.open(
        processed / "terrain_1m.tif",
        "w",
        height=window.shape[0],
        width=window.shape[1],
        transform=from_origin(*origin, 1, 1),
        **profile,
    ) as dst:
        dst.write(window, 1)

    slope = slope_percent(window, 5).astype("float32")
    slope_transform = from_origin(*origin, 5, 5)
    with rasterio.open(
        processed / "slope_5m.tif",
        "w",
        height=slope.shape[0],
        width=slope.shape[1],
        transform=slope_transform,
        **profile,
    ) as dst:
        dst.write(slope, 1)
    outside = geometry_mask([park], slope.shape, slope_transform)
    in_park = slope[~outside]
    shares = rasters.class_shares(in_park, SLOPE_CLASSES, "%", in_park.size)
    corners = rasters.classified_png(
        np.where(outside, np.nan, slope),
        slope_transform,
        SLOPE_CLASSES,
        web / "slope.png",
        scale=2,
    )
    web_tiles(heights, transform, bbox, cfg["web_zooms"], web / "terrain")
    stats = {
        "height_min_m": round(float(inside.min()), 1),
        "height_max_m": round(float(inside.max()), 1),
        "height_p5_m": round(float(np.percentile(inside, 5)), 1),
        "height_p95_m": round(float(np.percentile(inside, 95)), 1),
        "slope_classes": shares,
    }
    meta = {"zooms": cfg["web_zooms"], "slope_corners": corners}
    print(json.dumps(stats, ensure_ascii=False))
    return stats, meta
