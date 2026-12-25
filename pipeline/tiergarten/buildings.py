"""Berlin's official 3D building model (LoD2: real roof shapes, no facade details).

CityGML describes every wall and roof as a polygon. A browser draws triangles, so this
step cuts the polygons into triangles and stores them in a compact file.

The city took roof heights from the air. Where a tree covers a shed or a memorial, the model
has the treetop as the roof. `treetop_roofs` finds these and gives them a usual height instead.
"""

import base64
import io
import json
import shutil
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import mapbox_earcut as earcut
import numpy as np
import rasterio
from affine import Affine
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.spatial import cKDTree
from shapely import prepared
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry

BLDG = "{http://www.opengis.net/citygml/building/1.0}"
GML = "{http://www.opengis.net/gml}"
SURFACES = [BLDG + "WallSurface", BLDG + "RoofSurface"]  # ground surfaces are never seen
FLAT_M = 0.05  # a point closer than this to the line between its neighbours is dropped
STEP_M = 0.1  # coordinates are stored in steps of 10 cm

# What the official function codes (ALKIS) mean for the look of a building
HOMES = {"1000", "1010", "1020", "1022", "1100", "1110", "1120", "1130", "1131"}
OUTBUILDINGS = {
    "2463": 3.0,
    "2723": 3.0,
    "2523": 3.5,
    "2522": 3.5,
    "2612": 3.2,
    "1750": 3.0,
    "1611": 3.0,
}  # usual heights
ANIMAL_HOUSES = {"3260", "3261", "3262", "3263", "3264"}
HALLS = {
    "2120",
    "2140",
    "2142",
    "2143",
    "2461",
    "2500",
    "2510",
    "2720",
    "2741",
    "3065",
    "3070",
    "3221",
} | ANIMAL_HOUSES
CHURCHES = {"3040", "3041", "3042", "3043", "3044", "3045", "3046", "3047", "3048"}
OFFICES = {
    "2000",
    "2010",
    "2020",
    "2030",
    "2050",
    "2054",
    "2070",
    "2071",
    "3010",
    "3011",
    "3015",
    "3016",
}


def kind_of(function: str, name: str | None) -> str:
    """One letter.

    A home, office, public building, hall, church, memorial, bridge, canopy or small structure.
    """
    group, _, code = function.partition("_")
    if group == "53001" or "viadukt" in (name or ""):
        return "b"
    if code == "1750":
        return "m"
    if code in ("1610", "1611"):
        return "c"
    if code in OUTBUILDINGS or not group.startswith("31001"):
        return "s"
    return (
        "h"
        if code in HOMES
        else "k"
        if code in CHURCHES
        else "l"
        if code in HALLS
        else "o"
        if code in OFFICES
        else "p"
    )


def download(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download the tiles of the city's 3D model."""
    out_dir.mkdir(parents=True, exist_ok=True)

    def one(tile: tuple[int, int]) -> None:
        target = out_dir / "LoD2_{}_{}.zip".format(*tile)
        if target.exists() and not force:
            return
        part = target.with_suffix(".part")
        with (
            urlopen(cfg["url"].format(x=tile[0], y=tile[1]), timeout=180) as response,
            part.open("wb") as out,
        ):
            shutil.copyfileobj(response, out)
        part.rename(target)

    tiles = [(x, y) for x in cfg["tiles_x"] for y in cfg["tiles_y"]]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(one, tiles))
    print(f"  buildings: {len(tiles)} tiles")


def download_roof_photo(cfg: dict, photo: dict, out_dir: Path, force: bool = False) -> None:
    """Join the aerial photo at 1 m per pixel to one picture."""
    target = out_dir / "roofs.tif"
    if target.exists() and not force:
        return
    west, south, east, north = cfg["window"]
    columns, rows = cfg["pieces"]
    width, height = (east - west) // columns, (north - south) // rows
    whole = np.zeros((3, height * rows, width * columns), dtype="uint8")
    for i in range(columns):
        for j in range(rows):
            left, top = west + i * width, north - j * height
            # In WMS 1.3.0 EPSG:25833 counts east first
            query = urlencode(
                {
                    "service": "WMS",
                    "version": "1.3.0",
                    "request": "GetMap",
                    "layers": photo["layer"],
                    "styles": "",
                    "crs": "EPSG:25833",
                    "bbox": f"{left},{top - height},{left + width},{top}",
                    "width": width,
                    "height": height,
                    "format": "image/jpeg",
                }
            )
            with urlopen(f"{photo['wms_url']}?{query}", timeout=180) as response:
                body = response.read()
            if not body.startswith(b"\xff\xd8"):  # the service reports errors as text
                raise RuntimeError(f"Roof photo: {body[:200]!r}")
            with rasterio.MemoryFile(body) as memory, memory.open() as picture:
                whole[:, j * height : (j + 1) * height, i * width : (i + 1) * width] = (
                    picture.read()
                )
    with rasterio.open(
        target,
        "w",
        driver="GTiff",
        count=3,
        dtype="uint8",
        width=whole.shape[2],
        height=whole.shape[1],
        crs="EPSG:25833",
        transform=from_origin(west, north, 1, 1),
        compress="deflate",
    ) as out:
        out.write(whole)
    print("  roof photo: joined")


def ring(element: ET.Element) -> np.ndarray:
    """Read the corners of a polygon, without points on its straight edges."""
    points = np.array(element.find(f".//{GML}posList").text.split(), dtype=float).reshape(-1, 3)
    points = points[:-1]  # the last point repeats the first
    # Walls carry extra points on straight edges where they meet the ground model. Drop them.
    before, after = points - np.roll(points, 1, axis=0), np.roll(points, -1, axis=0) - points
    turn = np.linalg.norm(np.cross(before, after), axis=1)
    kept = points[turn > FLAT_M * np.maximum(np.linalg.norm(before + after, axis=1), 0.01)]
    return kept if len(kept) >= 3 else points


def triangulate(rings: list[np.ndarray]) -> np.ndarray:
    """Triangles (n, 3, 3) of one flat polygon in space, holes included."""
    outer = rings[0]
    normal = np.cross(outer, np.roll(outer, -1, axis=0)).sum(axis=0)
    if len(outer) < 3 or np.linalg.norm(normal) < 1e-6:
        return np.empty((0, 3, 3))
    points = np.vstack(rings)
    # Earcut works in 2D: drop the axis the polygon faces most
    keep = [axis for axis in range(3) if axis != int(np.argmax(np.abs(normal)))]
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    index = earcut.triangulate_float64(points[:, keep], ends)
    return points[index].reshape(-1, 3, 3)


def read_tile(path: Path) -> list[dict]:
    """Read all buildings of one tile as triangles."""
    with zipfile.ZipFile(path) as archive:
        root = ET.parse(io.BytesIO(archive.read(archive.namelist()[0]))).getroot()
    found = []
    for building in root.iter(BLDG + "Building"):
        triangles = []
        for kind in SURFACES:
            for surface in building.iter(kind):
                for polygon in surface.iter(GML + "Polygon"):
                    rings = [ring(polygon.find(GML + "exterior"))]
                    rings += [ring(hole) for hole in polygon.findall(GML + "interior")]
                    triangles.append(triangulate(rings))
        if not triangles or not sum(map(len, triangles)):
            continue
        name = building.find(GML + "name")
        name = name.text if name is not None else None
        function = building.findtext(BLDG + "function") or ""
        found.append(
            {
                "id": building.get(GML + "id"),
                "name": name,
                "function": function,
                "kind": kind_of(function, name),
                "triangles": np.concatenate(triangles),
            }
        )
    return found


def roof_of(building: dict) -> tuple[np.ndarray, float, float]:
    """Return the roof's triangles, their area from above, and the height of its lowest edge."""
    triangles = building["triangles"]
    across = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    roof = np.abs(across[:, 2]) > 0.2 * np.maximum(np.linalg.norm(across, axis=1), 1e-9)
    if not roof.any():
        return triangles[:0], 0.0, 0.0
    return (
        triangles[roof],
        float(np.abs(across[roof, 2]).sum() / 2),
        float(triangles[roof][:, :, 2].min() - triangles[:, :, 2].min()),
    )


def under(raster: tuple[np.ndarray, Affine], roof: np.ndarray) -> np.ndarray:
    """Return the raster's values under a roof, bands first."""
    values, transform = raster
    left, top = ~transform * (roof[:, :, 0].min(), roof[:, :, 1].max())
    right, bottom = ~transform * (roof[:, :, 0].max(), roof[:, :, 1].min())
    c0, r0, c1, r1 = int(left), int(top), int(right) + 1, int(bottom) + 1
    if c0 < 0 or r0 < 0 or c1 > values.shape[2] or r1 > values.shape[1]:
        return values[:, :0, 0]
    shapes = [
        {"type": "Polygon", "coordinates": [[*map(tuple, t), tuple(t[0])]]} for t in roof[:, :, :2]
    ]
    inside = rasterize(
        shapes,
        out_shape=(r1 - r0, c1 - c0),
        transform=transform * transform.translation(c0, r0),
        all_touched=True,
    )
    return values[:, r0:r1, c0:c1][:, inside.astype(bool)]


def is_treetop(building: dict, height: float, area: float, low: float, plants: np.ndarray) -> bool:
    """Tell whether the recorded roof height belongs to the tree above the building.

    `plants` are vegetation heights over the building from a separate flight. Trees must cover it
    and be about as high as the "roof". Sheds and memorials as tall as houses count without that
    proof.
    """
    code = building["function"].partition("_")[2]
    if building["kind"] == "b" or height <= 5:
        return False
    if (code in OUTBUILDINGS and height > 6) or (
        code in ANIMAL_HOUSES and height > 10 and area < 250
    ):
        return True
    if not len(plants):
        return False
    share, top = float((plants >= 3).mean()), float(np.percentile(plants, 90))
    if code in HOMES:
        return share >= 0.35 and height - top < 4.5 and height - low > 8
    return height - top < 3.5 and (
        share >= 0.6 or share >= 0.25 and area < 150 or share >= 0.3 and area < 700
    )


def treetop_roofs(buildings: list[dict], plants: tuple[np.ndarray, Affine]) -> int:
    """Flattens roofs that are treetops to the usual height of such a building.

    Marks them as estimated.
    """
    count = 0
    for building in buildings:
        roof, area, low = roof_of(building)
        base = building["triangles"][:, :, 2].min()
        height = building["triangles"][:, :, 2].max() - base
        building["estimated"] = bool(len(roof)) and is_treetop(
            building, height, area, low, under(plants, roof)[0] if height > 5 else []
        )
        if building["estimated"]:
            code = building["function"].partition("_")[2]
            usual = (
                6.5
                if code in HOMES
                else 4.5
                if code in ANIMAL_HOUSES
                else OUTBUILDINGS.get(code, 4.0)
            )
            # The lowest edge of the roof may be a true one
            level = low if 2 <= low <= 1.6 * usual else usual
            building["triangles"][:, :, 2] = np.minimum(
                building["triangles"][:, :, 2], base + level
            )
            count += 1
    return count


def roof_colours(buildings: list[dict], photo: tuple[np.ndarray, Affine]) -> None:
    """Give each building the colour of its roof in the aerial photo."""
    for building in buildings:
        roof, _, _ = roof_of(building)
        colours = under(photo, roof) if len(roof) else np.empty((3, 0))
        green = (
            colours[1].astype(int) > np.maximum(colours[0], colours[2]).astype(int) + 6
            if colours.size
            else np.array([])
        )
        colours = colours[:, ~green] if colours.size else colours  # leaves above the roof
        building["roof"] = (
            ""
            if building["estimated"] or colours.shape[1] < 4
            else "{:02x}{:02x}{:02x}".format(*np.percentile(colours, 60, axis=1).astype(int))
        )  # a little above the middle, because of shadows


def looks(buildings: list[dict]) -> None:
    """Find canopies and bays, which are recorded alone but look like the building they touch."""
    houses = [i for i, b in enumerate(buildings) if b["kind"] in "hopkl"]
    corners = [buildings[i]["triangles"].reshape(-1, 3)[:, :2] for i in houses]
    tree = cKDTree(np.concatenate(corners))
    owner = np.repeat(houses, [len(c) for c in corners])
    for i, building in enumerate(buildings):
        building["look"] = i
        points = building["triangles"].reshape(-1, 3)
        if building["kind"] == "c" and np.ptp(points[:, 2]) > 5:
            away, nearest = tree.query(points[:, :2])
            if away.min() < 1.5:
                building["look"] = int(owner[nearest[np.argmin(away)]])


def squeeze(columns: np.ndarray) -> str:
    """Whole numbers as text that a web server can compress well.

    Each column holds the steps from one number to the next, because neighbours are alike. A step
    is moved to 0, -1, 1, -2, 2 ... as 0, 1, 2, 3, 4 ..., so that its upper bytes are mostly zero,
    and equal bytes stand together: first all lowest bytes, last all highest.
    """
    steps = np.diff(columns.astype("<i4"), axis=0, prepend=0)
    whole = ((steps << 1) ^ (steps >> 31)).astype("<u4")
    return base64.b64encode(whole.T.copy().view("u1").reshape(-1, 4).T.tobytes()).decode()


def unsqueeze(text: str, columns: int) -> np.ndarray:
    """Read what `squeeze` wrote, one row per entry."""
    whole = np.frombuffer(base64.b64decode(text), "u1").reshape(4, -1).T.copy().view("<u4")
    steps = (whole >> 1).astype("<i4") ^ -(whole & 1).astype("<i4")
    return steps.reshape(columns, -1).T.cumsum(axis=0)


def pack(buildings: list[dict], origin: tuple[float, float]) -> dict:
    """One vertex list and one index for all buildings.

    Heights start at each building's lowest point.
    """
    points, index, records, count = [], [], [], 0
    for number, building in enumerate(buildings):
        corners = building["triangles"].reshape(-1, 3)
        base = corners[:, 2].min()
        local = np.round((corners - [*origin, base]) / STEP_M).astype(np.int32)
        unique, inverse = np.unique(local, axis=0, return_inverse=True)
        faces = inverse.reshape(-1, 3)
        faces = faces[
            (faces[:, 0] != faces[:, 1])
            & (faces[:, 1] != faces[:, 2])
            & (faces[:, 0] != faces[:, 2])
        ]
        points.append(np.column_stack([unique, np.full(len(unique), number)]))
        index.append(faces + count)
        count += len(unique)
        records.append(
            [
                building["id"],
                round(float(corners[:, 2].max() - base), 1),
                building["name"],
                building["kind"],
                building["roof"],
                building["look"],
                int(building["estimated"]),
            ]
        )
    points, index = np.concatenate(points), np.concatenate(index)
    if np.abs(points).max() > 32767:
        raise RuntimeError("Building coordinates do not fit the 16 bit format")

    return {
        "step_m": STEP_M,
        "vertices": squeeze(points),
        "triangles": squeeze(index.reshape(-1, 1)),
        "buildings": records,
    }


def build(
    raw_dir: Path,
    plants_file: Path,
    cfg: dict,
    park: BaseGeometry,
    origin: tuple[float, float],
    web: Path,
) -> dict:
    """Write the buildings around the park for the 3D view."""
    paths = [raw_dir / f"LoD2_{x}_{y}.zip" for x in cfg["tiles_x"] for y in cfg["tiles_y"]]
    with ProcessPoolExecutor() as pool:
        everything = [b for tile in pool.map(read_tile, paths) for b in tile]
    # A building on a tile edge may be in both tiles, so keep each id once
    unique = {b["id"]: b for b in everything}.values()
    near = prepared.prep(park.buffer(cfg["within_m"]))
    kept = [
        b
        for b in unique
        if near.contains(Point(b["triangles"].reshape(-1, 3)[:, :2].mean(axis=0)))
    ]
    with rasterio.open(plants_file) as src:  # decimetres; no value = no plant
        plants = np.where(src.read() == src.nodata, 0, src.read() / 10), src.transform
    lowered = treetop_roofs(kept, plants)
    with rasterio.open(raw_dir / "roofs.tif") as src:
        roof_colours(kept, (src.read(), src.transform))
    looks(kept)
    packed = pack(kept, origin)
    text = json.dumps(packed, separators=(",", ":"), ensure_ascii=False)
    (web / "city_model.json").write_text(text, encoding="utf-8")
    heights = [record[1] for record in packed["buildings"]]
    if not kept or max(heights) > 250:
        raise SystemExit("Data check failed:\n- building heights look wrong")
    return {
        "count": len(kept),
        "named": sum(1 for r in packed["buildings"] if r[2]),
        "tallest_m": max(heights),
        "treetop_roofs": lowered,
    }
