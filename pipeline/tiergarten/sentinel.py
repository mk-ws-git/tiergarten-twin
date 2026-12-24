"""Step 1b - a cloud-free Sentinel-2 image as background (10 m per pixel).

This is satellite imagery, not an aerial photograph. It shows the canopy
pattern but no single trees.
"""

import json
import re
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds


def _scenes(cfg: dict) -> list[dict]:
    found = []
    for month in cfg["months"]:
        prefix = f"sentinel-s2-l2a-cogs/{cfg['tile']}/{cfg['year']}/{month}/"
        xml = urlopen(f"{cfg['bucket_url']}?list-type=2&prefix={prefix}&delimiter=/", timeout=60)
        found += [
            p for p in re.findall(r"<Prefix>([^<]+)</Prefix>", xml.read().decode()) if p != prefix
        ]

    def read(prefix: str) -> dict:
        name = prefix.rstrip("/").split("/")[-1]
        item = json.load(urlopen(f"{cfg['bucket_url']}{prefix}{name}.json", timeout=60))
        return {
            "id": name,
            "prefix": prefix,
            "datetime": item["properties"]["datetime"],
            "cloud": item["properties"]["eo:cloud_cover"],
        }

    with ThreadPoolExecutor(12) as pool:
        scenes = list(pool.map(read, found))
    return sorted(
        (s for s in scenes if s["cloud"] <= cfg["max_tile_cloud"]), key=lambda s: s["cloud"]
    )


def download(cfg: dict, bbox: Sequence[float], out_dir: Path, force: bool = False) -> None:
    """Pick the scene with the clearest sky over the park, not over the whole tile."""
    target = out_dir / "true_colour.tif"
    if target.exists() and not force:
        print("  sentinel-2: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    clear_classes = [
        2,
        4,
        5,
        6,
        7,
        11,
    ]  # scene classification: shadow-free land, water, dark areas
    best = None
    for scene in _scenes(cfg)[:8]:
        url = cfg["bucket_url"] + scene["prefix"]
        with rasterio.open(url + "SCL.tif") as src:
            window = src.window(*transform_bounds("EPSG:4326", src.crs, *bbox))
            scl = src.read(1, window=window)
        scene["clear"] = float(np.isin(scl, clear_classes).mean())
        if best is None or scene["clear"] > best["clear"]:
            best = scene
        if scene["clear"] > 0.995:
            break
    if best is None:
        raise RuntimeError("No Sentinel-2 scene below the cloud limit")

    # Web Mercator, because the browser stretches the picture over a Mercator map
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *bbox)
    width, height = round((east - west) / 8), round((north - south) / 8)
    transform = from_bounds(west, south, east, north, width, height)
    out = np.zeros((3, height, width), dtype="uint8")
    with rasterio.open(cfg["bucket_url"] + best["prefix"] + "TCI.tif") as src:
        for band in (1, 2, 3):
            reproject(
                rasterio.band(src, band),
                out[band - 1],
                dst_transform=transform,
                dst_crs="EPSG:3857",
                resampling=Resampling.cubic,
            )
    with rasterio.open(
        target,
        "w",
        driver="GTiff",
        width=width,
        height=height,
        count=3,
        dtype="uint8",
        crs="EPSG:3857",
        transform=transform,
    ) as dst:
        dst.write(out)
    (out_dir / "true_colour.json").write_text(json.dumps(best, indent=2))
    print(f"  sentinel-2: {best['id']}, {best['clear']:.1%} clear over the study area")
