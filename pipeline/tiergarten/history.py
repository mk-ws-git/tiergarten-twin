"""Old plans and aerial photos, brought into one frame to lie over today's park.

The city's maps arrive with coordinates. The scanned plans do not: places that exist on the plan
and on a map with coordinates (avenue crossings, gates) show how to shift, turn and stretch it.
"""

import json
import time
import warnings
from pathlib import Path
from statistics import median
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import geopandas as gpd
import numpy as np
import rasterio
import yaml
from affine import Affine
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from rasterio.warp import reproject

from . import settings

warnings.filterwarnings(
    "ignore", category=NotGeoreferencedWarning
)  # scans have no coordinates, that is the point

CRS = "EPSG:25833"
POINT_WIDTH = 1300  # control points are given for a scan of this width


def load() -> dict:
    """Read the list of old maps and aerial photos."""
    return yaml.safe_load(
        (settings.ROOT / "pipeline" / "history.yaml").read_text(encoding="utf-8")
    )


def frame(cfg: dict) -> tuple[int, int, Affine]:
    """Return width, height and grid of the area that all pictures share."""
    west, south, east, north = cfg["frame"]
    width = cfg["width_px"]
    height = round(width * (north - south) / (east - west))
    return width, height, from_bounds(west, south, east, north, width, height)


def fit(pixels: np.ndarray, world: np.ndarray) -> Affine:
    """Best shift, turn and stretch from picture to map (least squares)."""
    centre = world.mean(axis=0)  # keeps the numbers small, so the result stays exact
    design = np.c_[pixels, np.ones(len(pixels))]
    x, y = np.linalg.lstsq(design, world - centre, rcond=None)[0].T
    return Affine(x[0], x[1], x[2] + centre[0], y[0], y[1], y[2] + centre[1])


def errors(pixels: np.ndarray, world: np.ndarray) -> list[float]:
    """Leave each place out in turn, predict it from the others, and return how far off that is.

    This is more honest than the leftover of the fit, which always looks too good.
    """
    result = []
    for i in range(len(pixels)):
        others = np.arange(len(pixels)) != i
        x, y = fit(pixels[others], world[others]) * tuple(pixels[i])
        result.append(float(np.hypot(x - world[i][0], y - world[i][1])))
    return result


def control(sheet: dict, places: dict) -> tuple[np.ndarray, np.ndarray]:
    """Pair the points marked on a sheet with their places today."""
    names = list(sheet["points"])
    return np.array([sheet["points"][n] for n in names], float), np.array(
        [places[n] for n in names], float
    )


def download(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download the sheets and the city's historical aerial photos."""
    out_dir.mkdir(parents=True, exist_ok=True)
    width, height, _ = frame(cfg)
    urls = {}
    for name, service in cfg["services"].items():
        urls[name] = f"{service['url']}?" + urlencode(
            {
                "service": "WMS",
                "version": "1.3.0",
                "request": "GetMap",
                "layers": service["layer"],
                "styles": "",
                "crs": CRS,
                "bbox": ",".join(map(str, cfg["frame"])),
                "width": width,
                "height": height,
                "format": "image/jpeg",
            }
        )
    urls |= {name: sheet["url"] for name, sheet in cfg["sheets"].items()}
    for name, url in urls.items():
        target = out_dir / f"{name}.jpg"
        if target.exists() and not force:
            continue
        with urlopen(
            Request(url, headers={"User-Agent": "TiergartenMapPrototype/0.1"}), timeout=180
        ) as response:
            body = response.read()
        if not body.startswith(b"\xff\xd8"):  # the services report errors as text
            raise RuntimeError(f"{name}: {body[:200]!r}")
        target.write_bytes(body)
        time.sleep(2)  # Wikimedia refuses quick repeated requests
    print(f"  history: {len(urls)} pictures")


def warp(path: Path, sheet: dict, cfg: dict, canvas: np.ndarray) -> None:
    """Draw one scanned sheet into the canvas, inside its own area only."""
    width, height, transform = frame(cfg)
    with rasterio.open(path) as scan:
        picture = scan.read([1, 2, 3])
        to_points = Affine.scale(POINT_WIDTH / scan.width)
    placed = np.zeros_like(canvas)
    covered = np.zeros(canvas.shape[1:], np.uint8)
    options = {
        "src_transform": fit(*control(sheet, cfg["places"])) * to_points,
        "src_crs": CRS,
        "dst_transform": transform,
        "dst_crs": CRS,
    }
    reproject(picture, placed, resampling=Resampling.cubic, **options)
    reproject(
        np.full(picture.shape[1:], 255, np.uint8),
        covered,
        resampling=Resampling.nearest,
        **options,
    )
    inside = covered > 0
    if "area" in sheet:
        area = {"type": "Polygon", "coordinates": [sheet["area"] + sheet["area"][:1]]}
        inside &= geometry_mask([area], (height, width), transform, invert=True)
    canvas[:, inside] = placed[:, inside]


def save(canvas: np.ndarray, target: Path) -> None:
    """Write a picture as a JPEG file."""
    profile = {
        "driver": "JPEG",
        "width": canvas.shape[2],
        "height": canvas.shape[1],
        "count": len(canvas),
        "dtype": "uint8",
    }
    with rasterio.open(target, "w", quality=70, **profile) as out:
        out.write(canvas)
    Path(f"{target}.aux.xml").unlink(missing_ok=True)


def accuracy(period: dict, cfg: dict) -> dict | None:
    """Say how far off a picture lies at its control points."""
    if "sheets" in period:
        off = [
            e for s in period["sheets"] for e in errors(*control(cfg["sheets"][s], cfg["places"]))
        ]
    else:
        off = list(cfg["services"][period["service"]].get("offsets_m", {}).values())
    if not off:
        return None
    return {"typical_m": round(median(off)), "worst_m": round(max(off)), "points": len(off)}


def outline(layer: str, cfg: dict, web_data: Path) -> str:
    """Today's lines as SVG path text, in metres from the upper left corner of the frame."""
    west, south, east, north = cfg["frame"]
    shapes = gpd.read_file(web_data / f"{layer}.json").to_crs(CRS).clip((west, south, east, north))
    lines = shapes.boundary if layer == "water" else shapes.geometry
    text = []
    for line in lines.simplify(0.8).explode().dropna():
        if line.geom_type == "LineString":
            text.append(
                "M" + "L".join(f"{x - west:.0f} {north - y:.0f}" for x, y, *_ in line.coords)
            )
    return "".join(text)


def corners(cfg: dict) -> list[list[float]]:
    """Return longitude and latitude of the frame's corners, clockwise from the north-west."""
    west, south, east, north = cfg["frame"]
    at = gpd.GeoSeries(
        gpd.points_from_xy([west, east, east, west], [north, north, south, south]), crs=CRS
    ).to_crs("EPSG:4326")
    return [[round(p.x, 7), round(p.y, 7)] for p in at]


def build(cfg: dict, raw: Path, web_data: Path) -> None:
    """Fit every sheet to today's map and write the pictures."""
    out = web_data / "history"
    out.mkdir(parents=True, exist_ok=True)
    width, height, _ = frame(cfg)
    periods = []
    for period in cfg["periods"]:
        canvas = np.empty((3, height, width), np.uint8)
        if "sheets" in period:
            canvas[:] = np.array(cfg["paper"], np.uint8)[:, None, None]
            for name in period["sheets"]:
                warp(raw / f"{name}.jpg", cfg["sheets"][name], cfg, canvas)
        else:
            with rasterio.open(raw / f"{period['service']}.jpg") as picture:
                canvas = picture.read()  # one band for grey photos
        save(canvas, out / f"{period['id']}.jpg")
        shown = {k: v for k, v in period.items() if k not in ("sheets", "service")}
        periods.append(shown | {"accuracy": accuracy(period, cfg)})
        print("  history:", period["label"], periods[-1]["accuracy"])
    west, south, east, north = cfg["frame"]
    (out / "history.json").write_text(
        json.dumps(
            {
                "size_m": [east - west, north - south],
                "corners": corners(cfg),
                "periods": periods,
                "today": {
                    "paths": outline("paths", cfg, web_data),
                    "water": outline("water", cfg, web_data),
                },
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
