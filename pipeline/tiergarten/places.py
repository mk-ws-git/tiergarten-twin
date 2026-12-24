"""One file that brings together what the other steps know about each pond and garden.

Trees come from the city's register, heat from the grid behind the shade and heat maps, and small
pictures of the same spot from the historical maps. The sightings are counted in the browser,
inside the zone written here, so that they always fit the newest sightings.json.
"""

import base64
import json
from collections.abc import Sequence
from pathlib import Path

import geopandas as gpd
import numpy as np
import shapely
import yaml
from PIL import Image, ImageDraw
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds
from shapely.geometry.base import BaseGeometry

from . import history, overture, process, settings
from .kinds import species_of

SPOTS_CRS = "EPSG:3857"
OUTLINE = (31, 123, 255)


def load() -> dict:
    """Read the list of ponds and gardens."""
    return yaml.safe_load((settings.ROOT / "pipeline" / "places.yaml").read_text(encoding="utf-8"))


def outlines(places: list[dict], water: dict, gardens: dict) -> list:
    """Return the shape of each place. A number missing from the map data stops the build."""
    shapes = []
    for place in places:
        wanted = [(water, n) for n in place.get("water", [])] + [
            (gardens, n) for n in place.get("garden", [])
        ]
        missing = [n for table, n in wanted if n not in table]
        if missing or not wanted:
            raise ValueError(f"{place['id']}: not in the map data: {missing}")
        shapes.append(shapely.union_all([table[n] for table, n in wanted]))
    return shapes


def tree_facts(trees: gpd.GeoDataFrame, zone: BaseGeometry, gaps: BaseGeometry, top: int) -> dict:
    """Only what the register records.

    `gap_percent` is the share of the zone where it is known to be empty.
    """
    near = trees[trees.intersects(zone)]
    kinds = (
        near["species"]
        .map(species_of)
        .dropna()
        .value_counts()
        .sort_index()
        .sort_values(ascending=False, kind="stable")
    )
    facts = {
        "count": len(near),
        "species": len(kinds),
        "top": [[name, int(n)] for name, n in kinds.head(top).items()],
        "gap_percent": round(100 * gaps.intersection(zone).area / zone.area),
    }
    planted, height = near["planted"].dropna(), near["height_m"].dropna()
    if len(planted):
        facts |= {"planted_median": int(planted.median()), "planted_known": len(planted)}
    if len(height):
        facts |= {"tallest_m": int(height.max())}
    return facts


def average(grid: dict, layer: str, shape: BaseGeometry) -> float | None:
    """Mean of the small climate grid over a place, or nothing where it has no values.

    `shape` is in its projection.
    """
    size = (grid["rows"], grid["columns"])
    code = np.frombuffer(base64.b64decode(grid["layers"][layer]["values"]), "uint8").reshape(size)
    inside = geometry_mask(
        [shape], size, from_bounds(*grid["bounds"], *size[::-1]), all_touched=True, invert=True
    )
    found = code[inside & (code != grid["nothing"])]
    if not len(found):
        return None
    return round(
        float(grid["layers"][layer]["low"] + found.mean() * grid["layers"][layer]["step"]), 1
    )


def view(shape: BaseGeometry, cfg: dict) -> tuple[float, float, float, float]:
    """Return the part of the map for a small picture: the whole place with a margin."""
    west, south, east, north = shape.bounds
    ratio = cfg["width_px"] / cfg["height_px"]
    width = max(
        east - west + 2 * cfg["margin_m"],
        (north - south + 2 * cfg["margin_m"]) * ratio,
        cfg["least_m"],
    )
    x, y, height = (west + east) / 2, (south + north) / 2, width / ratio
    return x - width / 2, y - height / 2, x + width / 2, y + height / 2


def picture(
    source: Image.Image, frame: list, box: Sequence[float], shape: BaseGeometry, cfg: dict
) -> Image.Image:
    """Cut the same spot from one historical picture and draw today's outline."""
    per_m = source.width / (frame[2] - frame[0])
    cut = [
        (box[0] - frame[0]) * per_m,
        (frame[3] - box[3]) * per_m,
        (box[2] - frame[0]) * per_m,
        (frame[3] - box[1]) * per_m,
    ]
    size = (cfg["width_px"], cfg["height_px"])
    small = source.resize(size, Image.Resampling.LANCZOS, box=cut)
    pen, scale = ImageDraw.Draw(small), size[0] / (box[2] - box[0])
    for part in shapely.get_parts(shape):
        for ring in [part.exterior, *part.interiors]:
            pen.line(
                [((x - box[0]) * scale, (box[3] - y) * scale) for x, y in ring.coords],
                fill=OUTLINE,
                width=2,
            )
    return small


def write(
    cfg: dict,
    shapes: gpd.GeoSeries,
    trees: gpd.GeoDataFrame,
    gaps: BaseGeometry,
    grid: dict,
    web: Path,
    web_crs: str,
) -> dict:
    """Write facts and small pictures of each pond and garden."""
    zones = shapes.buffer(cfg["around_m"])
    on_grid = shapes.to_crs(SPOTS_CRS)
    lonlat = {
        key: part.to_crs(web_crs).set_precision(1e-6, mode="pointwise")
        for key, part in {"outline": shapes, "zone": zones.simplify(0.5)}.items()
    }
    centres = shapes.representative_point().to_crs(web_crs)
    frame, folder = history.load()["frame"], web / "places"
    folder.mkdir(exist_ok=True)
    for old in folder.glob("*.jpg"):
        old.unlink()
    years = sorted({year for place in cfg["places"] for year in place["seen"]} | {2025})
    pictures = {
        year: Image.open(web / "history" / f"y{year}.jpg").convert("RGB") for year in years
    }
    result = []
    for i, place in enumerate(cfg["places"]):
        box = view(shapes[i], cfg["frame"])
        for year in [*place["seen"], 2025]:
            picture(pictures[year], frame, box, shapes[i], cfg["frame"]).save(
                folder / f"{place['id']}_{year}.jpg", quality=80
            )
        result.append(
            {
                "id": place["id"],
                "name": place["name"],
                "name_de": place.get("name_de", place["name"]),
                "named": place.get("named", False),
                "kind": place["kind"],
                "centre": [round(centres[i].x, 6), round(centres[i].y, 6)],
                "area_m2": round(shapes[i].area),
                "trees": tree_facts(trees, zones[i], gaps, cfg["top_species"]),
                "heat": {
                    name: average(grid, name, on_grid[i])
                    for name in ("measured", "model", "sun_hours")
                },
                "history": {
                    "fact": place.get("fact"),
                    "seen": [[year, text] for year, text in place["seen"].items()],
                    # metres from the north-west corner of the historical
                    # pictures, and the width shown
                    "look": [
                        round(shapes[i].centroid.x - frame[0]),
                        round(frame[3] - shapes[i].centroid.y),
                        round(box[2] - box[0]),
                    ],
                },
                "outline": shapely.geometry.mapping(lonlat["outline"][i]),
                "zone": shapely.geometry.mapping(lonlat["zone"][i]),
            }
        )
    out = {"around_m": cfg["around_m"], "sources": cfg["sources"], "places": result}
    (web / "places.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return out


def run(cfg: dict, force: bool = False) -> None:
    """Needs an earlier build. Only the outlines of the gardens are downloaded."""
    crs, plan, web = cfg["area"]["work_crs"], load(), settings.WEB_DATA
    folder = settings.RAW / "overture"
    overture.download(
        cfg["overture"] | {"layers": {"land_use": cfg["overture"]["layers"]["land_use"]}},
        cfg["area"]["bbox"],
        folder,
        force,
    )
    use = process.read_raw(folder / cfg["overture"]["release"] / "land_use.parquet", crs)
    package = settings.PROCESSED / "tiergarten.gpkg"
    water, trees, gaps = (
        gpd.read_file(package, layer=name) for name in ("water", "trees", "register_gaps")
    )
    shapes = outlines(
        plan["places"],
        water.dissolve("osm_id").geometry.to_dict(),
        dict(zip(use["osm_id"], use.geometry)),
    )
    grid = json.loads((web / "climate_spots.json").read_text())
    out = write(
        plan,
        gpd.GeoSeries(shapes, crs=crs),
        trees,
        gaps.union_all(),
        grid,
        web,
        cfg["area"]["web_crs"],
    )
    for place in out["places"]:
        print(f"  {place['name']}: {place['area_m2']} m2, {place['trees']}, {place['heat']}")
