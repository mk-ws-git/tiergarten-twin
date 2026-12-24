"""Vegetation height and canopy cover from Berlin's 1 m raster (flown August 2020).

The city calculated the heights from overlapping aerial photographs minus the ground
model. They are modelled values, not field measurements, and show the state of 2020.
"""

import json
import shutil
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.request import Request, urlopen

import geopandas as gpd
import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.windows import from_bounds
from shapely.geometry.base import BaseGeometry

from . import rasters

PARTS = 6
WIDE = "vegetation_height_wide_dm.tif"  # reaches as far as the 3D buildings
TRIES = 4
# Upper limit in metres, colour
HEIGHT_CLASSES = [
    (1, "#eef0cf"),
    (5, "#c5d68a"),
    (10, "#7fb069"),
    (20, "#2f7d4f"),
    (np.inf, "#0b3d2e"),
]


def _download(url: str, target: Path) -> None:
    """Fetch the file in six parts, because the server limits the speed per connection."""
    with urlopen(Request(url, method="HEAD"), timeout=60) as response:
        size = int(response.headers["Content-Length"])
    step = -(-size // PARTS)

    def part(i: int) -> Path:
        path = target.with_suffix(f".part{i}")
        path.unlink(missing_ok=True)
        start, end = i * step, min(size, (i + 1) * step)
        for attempt in range(
            TRIES
        ):  # the server sometimes cuts a connection: go on where it stopped
            done = path.stat().st_size if path.exists() else 0
            if start + done >= end:
                break
            headers = {"Range": f"bytes={start + done}-{end - 1}"}
            try:
                with (
                    urlopen(Request(url, headers=headers), timeout=120) as response,
                    path.open("ab") as out,
                ):
                    shutil.copyfileobj(response, out, 2**20)
            except OSError:
                if attempt == TRIES - 1:
                    raise
        return path

    with ThreadPoolExecutor(PARTS) as pool:
        paths = list(pool.map(part, range(PARTS)))
    with target.open("wb") as out:
        for path in paths:
            with path.open("rb") as handle:
                shutil.copyfileobj(handle, out, 2**20)
            path.unlink()
    if target.stat().st_size != size:
        target.unlink()
        raise RuntimeError(f"Incomplete download of {url}")


def cut_window(source: str, window: Sequence[float], target: Path) -> None:
    """Copy a window of a large raster to a small file."""
    with rasterio.open(source) as src:
        if src.res != (1.0, 1.0):
            raise RuntimeError(f"Expected 1 m cells, found {src.res}")
        view = from_bounds(*window, src.transform).round_offsets().round_lengths()
        profile = {
            "driver": "GTiff",
            "count": 1,
            "dtype": src.dtypes[0],
            "nodata": src.nodata,
            "crs": "EPSG:25833",
            "transform": src.window_transform(view),
            "height": view.height,
            "width": view.width,
            "compress": "deflate",
        }
        with rasterio.open(target, "w", **profile) as dst:
            dst.write(src.read(1, window=view), 1)


def download(
    cfg: dict,
    window: Sequence[float],
    out_dir: Path,
    force: bool = False,
    name: str = "vegetation height",
    file: str = "vegetation_height_dm.tif",
) -> None:
    """Download a raster of all Berlin and keep our window.

    A wider one is kept too where the settings ask for it, as for the vegetation heights that the
    buildings are compared with.
    """
    target, wide = out_dir / file, out_dir / WIDE if "wide_window" in cfg else None
    if target.exists() and (wide is None or wide.exists()) and not force:
        print(f"  {name}: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    archive = out_dir / "berlin.zip"
    if not archive.exists():
        print(f"  {name}: downloading {cfg['size_mb']} MB, this takes a few minutes")
        _download(cfg["url"], archive)
    cut_window(f"/vsizip/{archive}/{cfg['file']}", window, target)
    if wide:
        cut_window(f"/vsizip/{archive}/{cfg['file']}", cfg["wide_window"], wide)
    archive.unlink()
    target.with_suffix(".json").write_text(
        json.dumps(
            {"source": cfg["url"], "window": window, "downloaded": date.today().isoformat()},
            indent=2,
        )
    )
    print(f"  {name}: cut to the study window")


def share_at_least(heights: np.ndarray, inside: np.ndarray, limit: float) -> float:
    """Percent of an area with vegetation of at least `limit` metres. No value = no vegetation."""
    return round(100 * float((heights[inside] >= limit).mean()), 1)


def build(
    raw_dir: Path, cfg: dict, park: BaseGeometry, gaps: gpd.GeoDataFrame, web: Path
) -> tuple[dict, dict]:
    """Measure the canopy of the park and draw it for the map."""
    with rasterio.open(raw_dir / "vegetation_height_dm.tif") as src:
        raw, transform = src.read(1), src.transform
        heights = np.where(raw == src.nodata, np.nan, raw / 10).astype(
            "float32"
        )  # decimetres to metres
    if np.nanmax(heights) > 60:
        raise SystemExit(
            "Data check failed:\n- vegetation height above 60 m, is the unit still decimetres?"
        )

    def cells(shape: BaseGeometry) -> np.ndarray:
        return geometry_mask([shape], heights.shape, transform, invert=True)

    in_park, in_gaps = cells(park), cells(gaps.union_all())
    if abs(in_park.sum() / park.area - 1) > 0.01:
        raise SystemExit("Data check failed:\n- the height raster does not cover the whole park")
    limit, other = cfg["canopy_from_m"], cfg["compare_from_m"]
    corners = rasters.classified_png(
        np.where(in_park, heights, np.nan),
        transform,
        HEIGHT_CLASSES,
        web / "vegetation_height.png",
    )
    stats = {
        "canopy_from_m": limit,
        "canopy_percent": share_at_least(heights, in_park, limit),
        "compare_from_m": other,
        "compare_percent": share_at_least(heights, in_park, other),
        "gap_canopy_percent": share_at_least(heights, in_gaps, limit),
        "height_classes": rasters.class_shares(
            heights[in_park], HEIGHT_CLASSES, " m", int(in_park.sum())
        ),
        "flown": cfg["flown"],
    }
    return stats, {"vegetation_height_corners": corners}
