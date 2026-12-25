"""Shared helpers: turn measured rasters into pictures the browser can show."""

from collections.abc import Iterable
from pathlib import Path

import numpy as np
import rasterio
from affine import Affine
from rasterio.transform import array_bounds, from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds

# Both keep every pixel as it is, because colours can stand for heights
FORMATS = {
    ".png": {"driver": "PNG"},
    ".webp": {"driver": "WEBP", "lossless": True, "quality": 100, "method": 6},
}


def write_picture(path: Path, pixels: np.ndarray) -> None:
    """Write pixels as a PNG or a lossless WebP file, whichever the path names."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        path,
        "w",
        count=pixels.shape[0],
        height=pixels.shape[1],
        width=pixels.shape[2],
        dtype="uint8",
        **FORMATS[path.suffix],
    ) as dst:
        dst.write(pixels)
    path.with_name(path.name + ".aux.xml").unlink(missing_ok=True)


def class_label(low: float, high: float, unit: str) -> str:
    """Write the label of one class."""
    return f"Over {low:g}{unit}" if high == np.inf else f"{low:g} to {high:g}{unit}"


def class_shares(
    values: np.ndarray, classes: Iterable[tuple[float, str]], unit: str, total: int
) -> list[dict]:
    """Percent of `total` cells in each class. Cells without a value are in none."""
    low, shares = 0.0, []
    for high, colour in classes:
        count = int(((values >= low) & (values < high)).sum())
        shares.append(
            {
                "label": class_label(low, high, unit),
                "colour": colour,
                "percent": round(100 * count / total, 1),
            }
        )
        low = high
    return shares


def classified_png(
    values: np.ndarray,
    transform: Affine,
    classes: Iterable[tuple[float, str]],
    path: Path,
    scale: float = 1,
) -> list[list[float]]:
    """Colour a EPSG:25833 grid by class; NaN is transparent. Returns the lon/lat corners."""
    bounds = transform_bounds("EPSG:25833", "EPSG:3857", *array_bounds(*values.shape, transform))
    height, width = (round(n * scale) for n in values.shape)
    out = np.full((height, width), np.nan, dtype="float32")
    reproject(
        values.astype("float32"),
        out,
        src_transform=transform,
        src_crs="EPSG:25833",
        src_nodata=np.nan,
        dst_transform=from_bounds(*bounds, width, height),
        dst_crs="EPSG:3857",
        dst_nodata=np.nan,
        resampling=Resampling.nearest,
    )
    pixels, low = np.zeros((4, height, width), dtype="uint8"), 0.0
    for high, colour in classes:
        hit = (out >= low) & (out < high)
        for band in range(3):
            pixels[band][hit] = int(colour[1 + 2 * band : 3 + 2 * band], 16)
        pixels[3][hit] = 255
        low = high
    write_picture(path, pixels)
    west, south, east, north = transform_bounds("EPSG:3857", "EPSG:4326", *bounds)
    return [[west, north], [east, north], [east, south], [west, south]]
