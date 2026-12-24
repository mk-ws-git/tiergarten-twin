"""Drought over time: how green the park was in each late summer, beside the rain that fell.

Measured: the light that Sentinel-2 receives, in 10 m cells, and the rain at one weather station.
Derived: the greenness index NDVI = (near-infrared - red) / (near-infrared + red). Leaves full of
chlorophyll score high. It is no direct measurement of water or of plant health.

The index hardly rises any more once the leaves are dense, so a closed wood can suffer unseen.
"""

import json
import re
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from itertools import combinations
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import geopandas as gpd
import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.warp import Resampling
from rasterio.windows import from_bounds
from rasterio.windows import transform as window_transform
from scipy.ndimage import binary_dilation
from shapely.geometry.base import BaseGeometry

from . import rasters, settings

BANDS = (
    "SCL",
    "B04",
    "B08",
    "B8A",
    "B11",
)  # scene classes, red, near-infrared, and two for moisture
CLEAR = (
    4,
    5,
    6,
    7,
)  # plants, bare ground, water, unclassified. The rest is cloud, shadow or error
FOLDER = settings.RAW / "drought"


def _day(text: str, year: int) -> date:
    return date.fromisoformat(f"{year}-{text}")


def _taken(name: str) -> date:
    return date.fromisoformat(re.search(r"_(20\d{6})", name).group(1))


def _names(archive: dict, tile: str, year: int, month: int) -> list[str]:
    prefix = f"{archive['folder']}/{tile}/{year}/{month}/"
    text = (
        urlopen(f"{archive['url']}?list-type=2&prefix={prefix}&delimiter=/", timeout=60)
        .read()
        .decode()
    )
    return [p for p in re.findall(r"<Prefix>([^<]+)</Prefix>", text) if p != prefix]


def clear_sky(scene_classes: np.ndarray, edge: int) -> np.ndarray:
    """Clouds have soft edges that the scene classes miss, so the masked area is widened."""
    bad = ~np.isin(scene_classes, CLEAR)
    return ~binary_dilation(bad, iterations=edge) if edge else ~bad


def download(cfg: dict, window: Sequence[float], park: BaseGeometry, force: bool = False) -> None:
    """Download rain and satellite images of all summers."""
    FOLDER.mkdir(parents=True, exist_ok=True)
    done = FOLDER / "scenes.json"
    if done.exists() and not force:
        print("  drought: already downloaded")
        return
    jobs = []
    for year in cfg["summers"]:
        archive = (
            cfg["older_archive"] if year in cfg["older_archive"]["summers"] else cfg["archive"]
        )
        first, last = _day(cfg["from"], year), _day(cfg["to"], year)
        for month in range(first.month, last.month + 1):
            jobs += [
                (archive, p)
                for p in _names(archive, cfg["tile"], year, month)
                if first <= _taken(p) <= last
            ]

    def read(job: tuple[dict, str]) -> dict | None:
        archive, prefix = job
        name = prefix.rstrip("/").split("/")[-1]
        if name in cfg["leave_out"]:
            return None
        layers = []
        for band in BANDS:
            with rasterio.open(archive["url"] + prefix + band + ".tif") as src:
                if src.crs.to_epsg() != 32633:
                    raise RuntimeError(f"{name}: expected UTM zone 33, found {src.crs}")
                view = from_bounds(
                    *window, src.transform
                )  # WGS 84 and ETRS89 differ by well under a metre here
                shape = tuple(round((window[i + 2] - window[i]) / 10) for i in (1, 0))
                layers.append(
                    src.read(1, window=view, out_shape=shape, resampling=Resampling.nearest)
                )
                if band == "SCL":
                    grid = window_transform(view, src.transform) @ rasterio.Affine.scale(
                        view.width / shape[1], view.height / shape[0]
                    )
                    inside = geometry_mask([park], shape, grid, invert=True)
                    if (
                        100 * clear_sky(layers[0], cfg["cloud_edge_cells"])[inside].mean()
                        < cfg["clear_percent"]
                    ):
                        return None
        facts = json.load(urlopen(f"{archive['url']}{prefix}{name}.json", timeout=60))[
            "properties"
        ]
        with rasterio.open(
            FOLDER / f"{name}.tif",
            "w",
            driver="GTiff",
            count=len(BANDS),
            dtype="uint16",
            compress="deflate",
            crs="EPSG:25833",
            transform=grid,
            height=shape[0],
            width=shape[1],
        ) as dst:
            dst.write(np.stack(layers).astype("uint16"))
        return {
            "name": name,
            "date": _taken(name).isoformat(),
            "processing": facts["s2:processing_baseline"],
            "offset": archive["offset"],
        }

    with (
        rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=3),
        ThreadPoolExecutor(24) as pool,
    ):
        scenes = sorted(filter(None, pool.map(read, jobs)), key=lambda s: (s["date"], s["name"]))

    rain, hours = {}, {}
    for year in cfg["summers"]:
        first, last = _day(cfg["rain"]["from"], year), _day(cfg["rain"]["to"], year)
        query = urlencode(
            {
                "dwd_station_id": cfg["rain"]["station"],
                "date": f"{first}T00:00",
                "last_date": f"{last}T23:00",
                "tz": "Europe/Berlin",
            }
        )
        found = [
            h["precipitation"]
            for h in json.load(urlopen(f"{cfg['rain']['url']}?{query}", timeout=120))["weather"]
        ]
        known = [mm for mm in found if mm is not None]
        rain[year] = round(sum(known), 1)
        hours[year] = round(100 * len(known) / (((last - first).days + 1) * 24), 1)
    done.write_text(
        json.dumps(
            {
                "downloaded": date.today().isoformat(),
                "scenes": scenes,
                "rain_mm": rain,
                "rain_hours_percent": hours,
            },
            indent=2,
        )
    )
    print(
        f"  drought: {len(scenes)} clear satellite images of {len(jobs)}, "
        f"rain for {len(rain)} summers"
    )


def index(high: np.ndarray, low: np.ndarray) -> np.ndarray:
    """Normalised difference. With near-infrared and red it is the greenness index NDVI."""
    with np.errstate(divide="ignore", invalid="ignore"):
        return np.where(high + low > 0, (high - low) / (high + low), np.nan)


def middle(images: list[np.ndarray], at_least: int) -> np.ndarray:
    """Return the median of one summer's images, cell by cell, where enough were clear."""
    stack = np.stack(images)
    enough = (~np.isnan(stack)).sum(axis=0) >= at_least
    out = np.full(stack.shape[1:], np.nan)
    out[enough] = np.nanmedian(stack[:, enough], axis=0)
    return out


def steady_change(
    dry: np.ndarray, wet: np.ndarray, least: float
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return dry minus wet, and where the difference is steady.

    Steady means that every dry summer lies below (or above) every wet one, and by at least `least`
    on average.
    """
    change = dry.mean(axis=0) - wet.mean(axis=0)
    less = (dry.max(axis=0) < wet.min(axis=0)) & (change <= -least)
    more = (dry.min(axis=0) > wet.max(axis=0)) & (change >= least)
    return change, less, more


def chance(summers: np.ndarray, group: int, least: float, real: float) -> tuple[float, float]:
    """Split the summers in every other way.

    Returns the usual share of steady loss, and how often it is as large as `real`.
    """
    shares = []
    for first in combinations(range(len(summers)), group):
        for second in combinations(sorted(set(range(len(summers))) - set(first)), group):
            _, less, _ = steady_change(summers[list(first)], summers[list(second)], least)
            shares.append(100 * less.mean())
    return float(np.median(shares)), float(100 * (np.array(shares) >= real - 1e-9).mean())


def build(cfg: dict, layers: dict[str, gpd.GeoDataFrame], web: Path) -> dict:
    """Compare the greenness of dry and wet summers."""
    source = json.loads((FOLDER / "scenes.json").read_text())
    if min(source["rain_hours_percent"].values()) < 98:
        raise SystemExit(
            "Data check failed:\n- the rain record has gaps: " + str(source["rain_hours_percent"])
        )
    years = cfg["summers"]
    rain = {int(y): mm for y, mm in source["rain_mm"].items()}
    green, moist = ({y: [] for y in years} for _ in range(2))
    for scene in source["scenes"]:
        with rasterio.open(FOLDER / f"{scene['name']}.tif") as src:
            data, grid = src.read().astype("float64"), src.transform
        bands = np.where(
            (data[1:] == 0) | ~clear_sky(data[0], cfg["cloud_edge_cells"]),
            np.nan,
            data[1:] - scene["offset"],
        )
        red, infrared, narrow, short = bands
        year = int(scene["date"][:4])
        green[year].append(index(infrared, red))
        moist[year].append(index(narrow, short))
    few = [y for y in years if len(green[y]) < 3]
    if few:
        raise SystemExit(f"Data check failed:\n- fewer than three clear satellite images in {few}")

    shape = data.shape[1:]
    summers = np.stack([middle(green[y], cfg["images_at_least"]) for y in years])
    water = layers["water"].union_all().buffer(10)

    def inside(area: BaseGeometry) -> np.ndarray:
        return geometry_mask([area], shape, grid, invert=True)

    average = summers.mean(axis=0)  # stays empty where one summer is missing
    plants = inside(layers["boundary"].geometry.iloc[0].difference(water)) & (
        average >= cfg["green_from"]
    )
    # Cells on an edge mix lawn with trees or paths, so only cells 10 m inside an area count
    cover = layers["vegetation"]
    land = {
        name: plants
        & inside(cover[cover["class"].isin(kinds)].union_all().buffer(-10).difference(water))
        for name, kinds in {"lawn": ("grass", "meadow"), "wood": ("wood",)}.items()
    }

    order = sorted(years, key=rain.get)
    dry, wet = sorted(order[: cfg["compare"]]), sorted(order[-cfg["compare"] :])

    def pick(stack: np.ndarray, group: list[int]) -> np.ndarray:
        return stack[[years.index(y) for y in group]]

    change, less, more = steady_change(pick(summers, dry), pick(summers, wet), cfg["change_from"])
    colours, step, strong = cfg["colours"], cfg["change_from"], cfg["strong_from"]

    number = np.select([less & (change <= -strong), less, more], [0.5, 1.5, 3.5], 2.5)
    corners = rasters.classified_png(
        np.where(plants, number, np.nan),
        grid,
        [
            (1, colours["strong_less"]),
            (2, colours["less"]),
            (3, colours["same"]),
            (4, colours["more"]),
        ],
        web / "drought" / "compare.png",
        2,
    )
    limits = [-strong, -step, step, strong]
    for i, year in enumerate(years):
        number = np.where(plants, np.digitize(summers[i] - average, limits) + 0.5, np.nan)
        rasters.classified_png(
            number,
            grid,
            list(zip(range(1, 6), colours.values())),
            web / "drought" / f"{year}.png",
            2,
        )

    def percent(mask: np.ndarray, of: np.ndarray) -> float:
        return round(100 * float(mask[of].mean()), 1)

    moisture = np.stack([middle(moist[y], cfg["images_at_least"]) for y in years])
    _, drier, _ = steady_change(pick(moisture, dry), pick(moisture, wet), cfg["change_from"])
    compared = {}
    for name, cells in land.items():
        real = percent(less, cells)
        usual, as_large = chance(
            summers[:, cells], cfg["compare"], step, 100 * float(less[cells].mean())
        )
        level = [float(np.median(s[cells])) for s in summers]
        compared[name] = {
            "area_ha": round(int(cells.sum()) / 100, 1),
            "less_percent": real,
            "more_percent": percent(more, cells),
            "usual_percent": round(usual, 1),
            "as_large_percent": round(as_large, 1),
            "moisture_less_percent": percent(drier, cells),
            "rain_link_r": round(float(np.corrcoef([rain[y] for y in years], level)[0, 1]), 2),
        }
    stats = {
        "corners": corners,
        "season": [cfg["from"], cfg["to"]],
        "change_from": step,
        "strong_from": strong,
        "rain_station": cfg["rain"]["station_name"],
        "dry": dry,
        "wet": wet,
        "compared": compared,
        "park_less_percent": percent(less, plants),
        "park_strong_percent": percent(less & (change <= -strong), plants),
        "summers": [
            {
                "year": y,
                "rain_mm": round(rain[y]),
                "images": len(green[y]),
                **{
                    name: round(float(np.median((summers[i] - average)[cells])), 3)
                    for name, cells in land.items()
                },
                "less_percent": percent(summers[i] - average <= -step, plants),
                "more_percent": percent(summers[i] - average >= step, plants),
            }
            for i, y in enumerate(years)
        ],
        "attribution": cfg["attribution"],
        "rain_attribution": cfg["rain_attribution"],
    }
    (web / "drought.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    return stats


def run(cfg: dict, force: bool = False) -> None:
    """Redo the drought layer from the GeoPackage of an earlier build."""
    package = settings.PROCESSED / "tiergarten.gpkg"
    layers = {
        name: gpd.read_file(package, layer=name) for name in ("boundary", "vegetation", "water")
    }
    download(cfg["drought"], cfg["berlin"]["window"], layers["boundary"].geometry.iloc[0], force)
    print(json.dumps(build(cfg["drought"], layers, settings.WEB_DATA), indent=1))
