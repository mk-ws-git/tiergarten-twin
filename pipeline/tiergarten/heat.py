"""Summer heat: the city's climate model beside what a satellite measured.

Two sources that must not be mixed up:

- **Modelled:** surface temperature at 14:00 from Berlin's climate analysis 2022, 10 m cells.
  A computer model of a typical hot, cloudless 21 June. It takes land cover, trees and
  buildings as input, so it cannot serve as proof that trees cool.
- **Measured:** heat radiation seen by Landsat 8 around noon on clear summer days. The sensor
  resolves about 100 m, so it says nothing about single paths or lawns. It is shown as the
  difference from the park's average, because the values are not corrected for the air in
  between and for how well each surface radiates.
"""

import base64
import json
import re
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import rasterio
from affine import Affine
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds as grid_from_bounds
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import Window, from_bounds
from shapely.geometry.base import BaseGeometry

from . import rasters

CRS = "EPSG:25833"
SPOT_M = 10  # cells of the small grid that answers "what about this spot?"
NOTHING = 255


def _window(src: rasterio.DatasetReader, window: Sequence[float]) -> Window:
    return from_bounds(*window, src.transform).round_offsets().round_lengths()


def download(cfg: dict, window: Sequence[float], out_dir: Path, force: bool = False) -> None:
    """Download the city's climate model and the satellite scenes."""
    out_dir.mkdir(parents=True, exist_ok=True)
    model = out_dir / "surface_temperature_14h.tif"
    if not model.exists() or force:
        # Reads one file out of the 313 MB archive on the server, about 33 MB
        with rasterio.open(
            f"/vsizip//vsicurl/{cfg['model']['url']}/{cfg['model']['file']}"
        ) as src:
            view = _window(src, window)
            profile = {
                "driver": "GTiff",
                "count": 1,
                "dtype": src.dtypes[0],
                "nodata": src.nodata,
                "crs": CRS,
                "transform": src.window_transform(view),
                "height": view.height,
                "width": view.width,
            }
            with rasterio.open(model, "w", **profile) as dst:
                dst.write(src.read(1, window=view), 1)

    def scene(name: str) -> None:
        target = out_dir / f"{name}.tif"
        if target.exists() and not force:
            return
        path, row = name[10:13], name[13:16]
        base = f"{cfg['landsat']['url']}{path}/{row}/{name}/{name}"
        facts = urlopen(f"{base}_MTL.txt", timeout=60).read().decode()
        with rasterio.open(f"{base}_B10.TIF") as src, rasterio.open(f"{base}_BQA.TIF") as quality:
            if src.crs.to_epsg() != 32633:
                raise RuntimeError(f"{name}: expected UTM zone 33, found {src.crs}")
            view = _window(src, window)  # WGS 84 and ETRS89 differ by well under a metre here
            heat = brightness(src.read(1, window=view), facts)
            heat[cloudy(quality.read(1, window=view))] = np.nan
            profile = {
                "driver": "GTiff",
                "count": 1,
                "dtype": "float32",
                "nodata": np.nan,
                "crs": CRS,
                "transform": src.window_transform(view),
                "height": view.height,
                "width": view.width,
            }
            with rasterio.open(target, "w", **profile) as dst:
                dst.write(heat.astype("float32"), 1)

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(scene, cfg["landsat"]["scenes"]))
    (out_dir / "source.json").write_text(
        json.dumps({"config": cfg, "downloaded": date.today().isoformat()}, indent=2)
    )
    print(f"  heat: city model and {len(cfg['landsat']['scenes'])} satellite scenes")


def brightness(counts: np.ndarray, facts: str) -> np.ndarray:
    """Turn counts of band 10 into degrees Celsius with the constants of the scene (USGS)."""

    def value(key: str) -> float:
        return float(re.search(rf"\b{key} = (\S+)", facts).group(1))

    radiance = np.where(
        counts == 0,
        np.nan,
        counts * value("RADIANCE_MULT_BAND_10") + value("RADIANCE_ADD_BAND_10"),
    )
    return (
        value("K2_CONSTANT_BAND_10") / np.log(value("K1_CONSTANT_BAND_10") / radiance + 1) - 273.15
    )


def cloudy(quality: np.ndarray) -> np.ndarray:
    """Find clouds in the quality band: bit 4 is cloud, bits 7 and 8 rate cloud shadow."""
    return ((quality >> 4) & 1 == 1) | ((quality >> 7) & 3 == 3)


def onto(
    values: np.ndarray,
    transform: Affine,
    shape: tuple[int, int],
    target: Affine,
    crs: str = CRS,
    how: Resampling = Resampling.average,
) -> np.ndarray:
    """Bring values from one grid to another."""
    out = np.full(shape, np.nan, dtype="float32")
    reproject(
        values.astype("float32"),
        out,
        src_transform=transform,
        src_crs=CRS,
        src_nodata=np.nan,
        dst_transform=target,
        dst_crs=crs,
        dst_nodata=np.nan,
        resampling=how,
    )
    return out


def class_labels(limits: list[float], unit: str) -> list[str]:
    """Write the labels of the classes between these limits."""
    text = [f"{limit:g}".replace("-", "−") for limit in limits]
    middle = [f"{a} to {b}{unit}" for a, b in zip(text, text[1:])]
    return [f"Under {text[0]}{unit}", *middle, f"Over {text[-1]}{unit}"]


def picture(
    values: np.ndarray,
    transform: Affine,
    limits: Sequence[float],
    colours: list[str],
    path: Path,
    scale: float = 1,
) -> list[list[float]]:
    """Values may be negative, the shared helper starts at 0: draw the class numbers instead."""
    number = np.where(np.isnan(values), np.nan, np.digitize(values, limits) + 0.5)
    return rasters.classified_png(
        number, transform, [(i + 1, c) for i, c in enumerate(colours)], path, scale
    )


def spots(grids: dict[str, tuple], area: Sequence[float], web: Path) -> None:
    """One small file so that a tap on the map can show the values there, without a server.

    The grid follows the web map's own projection, so the browser finds a cell with plain
    arithmetic.
    """
    west, south, east, north = transform_bounds(CRS, "EPSG:3857", *area)
    stretch = 1 / np.cos(np.radians(52.5145))  # web map metres per real metre at this latitude
    columns, rows = (round(size / stretch / SPOT_M) for size in (east - west, north - south))
    target = grid_from_bounds(west, south, east, north, columns, rows)
    layers = {}
    for name, (values, transform, low, step, how) in grids.items():
        found = onto(values, transform, (rows, columns), target, "EPSG:3857", how)
        code = np.where(
            np.isnan(found), NOTHING, np.round((found - low) / step).clip(0, NOTHING - 1)
        ).astype("uint8")
        layers[name] = {
            "low": low,
            "step": step,
            "values": base64.b64encode(code.tobytes()).decode(),
        }
    (web / "climate_spots.json").write_text(
        json.dumps(
            {
                "bounds": [west, south, east, north],
                "columns": columns,
                "rows": rows,
                "nothing": NOTHING,
                "layers": layers,
            },
            separators=(",", ":"),
        )
    )


def build(
    raw_dir: Path, cfg: dict, park: BaseGeometry, water: BaseGeometry, shade: dict, web: Path
) -> tuple[dict, dict]:
    """Write modelled and measured surface heat, with their figures."""
    near = park.buffer(cfg["around_m"])
    with rasterio.open(raw_dir / "surface_temperature_14h.tif") as src:
        model, model_grid = src.read(1), src.transform
        model = np.where(model == src.nodata, np.nan, model)
    if not 15 < np.nanmin(model) < np.nanmax(model) < 70:
        raise SystemExit(
            "Data check failed:\n- modelled surface temperature outside 15 to 70 degrees"
        )

    days = []
    for name in cfg["landsat"]["scenes"]:
        with rasterio.open(raw_dir / f"{name}.tif") as src:
            heat, fine = src.read(1), src.transform
        inside = geometry_mask([park], heat.shape, fine, invert=True)
        if np.isnan(heat[inside]).mean() > 0.1:
            raise SystemExit(
                f"Data check failed:\n- {name}: more than a tenth of the park is missing or cloudy"
            )
        days.append(heat - np.nanmean(heat[inside]))
    typical = np.nanmean(days, axis=0)
    # USGS delivers 30 m cells, but the sensor sees about 100 m. Average to 90 m, so that nobody
    # reads more into it
    cell = cfg["landsat"]["cell_m"]
    shape = tuple(int(np.ceil(n * 30 / cell)) for n in typical.shape)
    grid = from_origin(fine.c, fine.f, cell, cell)
    measured = onto(typical, fine, shape, grid)

    def share(mask: np.ndarray, transform: Affine) -> np.ndarray:
        return np.nan_to_num(onto(mask.astype("float32"), transform, shape, grid))

    park_share = share(geometry_mask([park], model.shape, model_grid, invert=True), model_grid)
    near_model = geometry_mask([near], model.shape, model_grid, invert=True)
    near_measured = geometry_mask([near], shape, grid, invert=True)
    colours = {"model": cfg["model"]["colours"], "landsat": cfg["landsat"]["colours"]}
    model_corners = picture(
        np.where(near_model, model, np.nan),
        model_grid,
        cfg["model"]["limits"],
        colours["model"],
        web / "heat_model.png",
        2,
    )
    measured_corners = picture(
        np.where(near_measured, measured, np.nan),
        grid,
        cfg["landsat"]["limits"],
        colours["landsat"],
        web / "heat_measured.png",
        cell / 10,
    )

    # Do sunny places come out warmer? The satellite is the independent check, the model is not
    on_land = np.where(shade["land"], shade["sun_hours"], np.nan)
    whole = park_share > 0.95
    dry = share(geometry_mask([water], model.shape, model_grid, invert=True), model_grid) < 0.05
    sun = onto(on_land, shade["transform"], shape, grid)
    use = whole & dry & ~np.isnan(sun) & ~np.isnan(measured)
    link = np.corrcoef(sun[use], measured[use])[0, 1]
    sunny, shady = (measured[use & (sun >= 4)], measured[use & (sun < 1.5)])

    model_land = geometry_mask([park.difference(water)], model.shape, model_grid, invert=True)
    model_sun = onto(on_land, shade["transform"], model.shape, model_grid)
    ring = near_model & ~geometry_mask([park], model.shape, model_grid, invert=True)
    ring_measured = near_measured & (park_share < 0.05)

    def classes(
        limits: Sequence[float], colours: list[str], unit: str, values: np.ndarray
    ) -> list[dict]:
        number = np.digitize(values, limits)
        return [
            {
                "label": label,
                "colour": colour,
                "percent": round(100 * float((number == i).mean()), 1),
            }
            for i, (label, colour) in enumerate(zip(class_labels(limits, unit), colours))
        ]

    area = near.bounds
    everywhere = np.where(near_model, model, np.nan)
    spots(
        {
            "sun_hours": (on_land, shade["transform"], 0, 0.1, Resampling.average),
            "model": (everywhere, model_grid, 15, 0.2, Resampling.nearest),
            "measured": (
                np.where(near_measured, measured, np.nan),
                grid,
                -10,
                0.1,
                Resampling.nearest,
            ),
        },
        area,
        web,
    )
    stats = {
        "model": {
            "classes": classes(cfg["model"]["limits"], colours["model"], " °C", model[model_land]),
            "shady_c": round(float(np.nanmedian(model[model_land & (model_sun < 2)])), 1),
            "sunny_c": round(float(np.nanmedian(model[model_land & (model_sun >= 7)])), 1),
            "park_c": round(float(model[model_land].mean()), 1),
            "around_c": round(float(np.nanmean(model[ring])), 1),
        },
        "measured": {
            "classes": classes(
                cfg["landsat"]["limits"], colours["landsat"], " °C", measured[park_share > 0.5]
            ),
            "days": [
                f"{n[17:21]}-{n[21:23]}-{n[23:25]}"
                for n in sorted(cfg["landsat"]["scenes"], key=lambda n: n[17:25])
            ],
            "cell_m": cell,
            "cells_compared": int(use.sum()),
            "sun_link_r": round(float(link), 2),
            "sunny_minus_shady_c": round(float(sunny.mean() - shady.mean()), 1),
            "sunny_cells": len(sunny),
            "shady_cells": len(shady),
            "around_c": round(float(np.nanmean(measured[ring_measured])), 1),
        },
        "around_m": cfg["around_m"],
    }
    return stats, {"heat_model_corners": model_corners, "heat_measured_corners": measured_corners}
