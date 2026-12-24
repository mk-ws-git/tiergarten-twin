"""The Stadtbahn: track lines, rail height, the viaduct's edges, its openings, platforms and halls.

The city's 3D model has the viaduct as closed boxes, some with a placeholder height of 3 m, and
leaves out the bridges. So the shape is worked out again: lines from OpenStreetMap (through
Overture), heights from the city's surface model, which measures the rails from the air at every
metre.

Places along the railway are metres along the northern mainline track from where the drawn stretch
begins in the west. Offsets run across it, positive to the north. Heights are metres above the
scene's flat ground: the rail's height above sea level minus that of the streets around.
"""

import base64
import json
import shutil
from collections.abc import Callable, Sequence
from pathlib import Path
from urllib.request import urlopen

import geopandas as gpd
import numpy as np
import shapely
from numpy.typing import ArrayLike
from rasterio.transform import rowcol
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.base import BaseGeometry

from . import process, settings, terrain

Surface = Callable[[np.ndarray], np.ndarray]  # reads heights at scene coordinates

STEP = 5
REACH = 60  # metres to either side that are looked at


def download(cfg: dict, out_dir: Path, force: bool = False) -> None:
    """Download the city's surface model along the railway."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for x in cfg["tiles_x"]:
        for y in cfg["tiles_y"]:
            target = out_dir / f"{x}_{y}.zip"
            if target.exists() and not force:
                continue
            part = target.with_suffix(".part")
            with (
                urlopen(cfg["surface_url"].format(x=x, y=y), timeout=300) as response,
                part.open("wb") as out,
            ):
                shutil.copyfileobj(response, out)
            part.rename(target)
    print("  railway: surface heights")


def heights(folder: Path, cfg: dict, origin: Sequence[float]) -> Surface:
    """Return a function that reads heights at scene coordinates."""
    grid, transform = terrain.mosaic(folder, cfg)

    def at(points: np.ndarray) -> np.ndarray:
        row, column = rowcol(
            transform, points[..., 0].ravel() + origin[0], points[..., 1].ravel() + origin[1]
        )
        row = np.clip(np.asarray(row, dtype=int), 0, grid.shape[0] - 1)
        column = np.clip(np.asarray(column, dtype=int), 0, grid.shape[1] - 1)
        return grid[row, column].reshape(points.shape[:-1])

    return at


def follow(
    segments: list[tuple[str, LineString]], kind: str, start: tuple[float, float]
) -> LineString:
    """Join the pieces of one track. At every switch it goes on in the straightest piece."""
    here = Point(start)
    first = min((s for s in segments if s[0] == kind), key=lambda s: s[1].distance(here))
    line, used = np.array(first[1].coords)[:, :2], {id(first)}
    for _ in range(2):  # first one end, then the other
        while True:
            tip = line[-1]
            way = (tip - line[-2]) / np.hypot(*(tip - line[-2]))
            best = (0.9, None, None)
            for segment in segments:
                if id(segment) in used:
                    continue
                forward = np.array(segment[1].coords)[:, :2]
                for piece in (forward, forward[::-1]):
                    if np.hypot(*(piece[0] - tip)) < 0.3:
                        ahead = (piece[1] - piece[0]) / np.hypot(*(piece[1] - piece[0]))
                        score = way @ ahead - (segment[0] != kind)
                        if score > best[0]:
                            best = (score, segment, piece)
            if best[1] is None:
                break
            used.add(id(best[1]))
            line = np.vstack([line, best[2][1:]])
        line = line[::-1]
    return LineString(line if line[0, 0] < line[-1, 0] else line[::-1])


def smooth(values: np.ndarray, width: int) -> np.ndarray:
    """Fill gaps and round off steps with a bell curve of `width` samples."""
    index = np.arange(len(values))
    known = np.isfinite(values)
    filled = np.interp(index, index[known], values[known])
    reach = np.arange(-3 * width, 3 * width + 1)
    bell = np.exp(-0.5 * (reach / width) ** 2)
    return np.convolve(np.pad(filled, 3 * width, mode="edge"), bell / bell.sum(), mode="valid")


def middle(values: np.ndarray, reach: int, share: float = 50) -> np.ndarray:
    """Return the value below which `share` percent of the neighbours stay."""
    padded = np.pad(values, reach, constant_values=np.nan)
    windows = np.lib.stride_tricks.sliding_window_view(padded, 2 * reach + 1)
    empty = np.isnan(windows).all(axis=1)
    out = np.full(len(values), np.nan)
    out[~empty] = np.nanpercentile(windows[~empty], share, axis=1)
    return out


class Axis:
    """The line that every place on the railway is measured along."""

    def __init__(self, line: LineString) -> None:
        """Prepare points and directions along the line."""
        self.line = line
        self.places = np.arange(0, line.length, STEP, dtype=float)
        self.points = np.array([line.interpolate(s).coords[0] for s in self.places])
        ahead = np.array([line.interpolate(s + 4).coords[0] for s in self.places])
        behind = np.array([line.interpolate(max(s - 4, 0)).coords[0] for s in self.places])
        way = (ahead - behind) / np.hypot(*(ahead - behind).T)[:, None]
        self.left = np.column_stack([-way[:, 1], way[:, 0]])

    def beside(self, offsets: ArrayLike) -> np.ndarray:
        """Points at each place, `offsets` metres to the left."""
        offsets = np.broadcast_to(
            np.asarray(offsets, dtype=float), (len(self.places), np.shape(offsets)[-1])
        )
        return self.points[:, None] + offsets[..., None] * self.left[:, None]

    def crossings(self, shape: BaseGeometry) -> tuple[np.ndarray, np.ndarray]:
        """Lowest and highest offset of a shape at each place, or nan."""
        low, high = np.full(len(self.places), np.nan), np.full(len(self.places), np.nan)
        for i, (point, left) in enumerate(zip(self.points, self.left)):
            cut = LineString([point - REACH * left, point + REACH * left]).intersection(shape)
            if not cut.is_empty:
                offsets = (shapely.get_coordinates(cut) - point) @ left
                low[i], high[i] = offsets.min(), offsets.max()
        return low, high

    def span(self, shape: BaseGeometry) -> list[float] | None:
        """Return where a shape begins and ends along the line, or None."""
        cut = self.line.intersection(shape)
        if cut.is_empty:
            return None
        places = [self.line.project(Point(p)) for p in shapely.get_coordinates(cut)]
        return [min(places), max(places)]


def rail_height(
    axis: Axis, tracks: list[LineString], surface: Surface, halls: list[dict]
) -> np.ndarray:
    """Return the height of the rails. Trains, masts and roofs stand above, so low values count."""
    found = []
    for track in tracks:
        low, high = axis.crossings(track)
        found.append(surface(axis.beside(((low + high) / 2)[:, None]))[:, 0])
    found = np.array(found)
    found[(found < 38) | (found > 45.3)] = np.nan  # streets below open girders, roofs above
    for h in halls:  # wide halls hide every track, so the height runs on evenly from end to end
        if "half" not in h:
            found[:, (axis.places > h["from"] - 10) & (axis.places < h["to"] + 10)] = np.nan
    quiet = middle(
        np.where(
            np.isnan(found).all(axis=0), np.nan, np.nanmin(np.nan_to_num(found, nan=99), axis=0)
        ),
        8,
        25,
    )
    return smooth(quiet, 10)


def edges(
    axis: Axis, tracks: list[LineString], rails: np.ndarray, surface: Surface
) -> tuple[np.ndarray, np.ndarray]:
    """Return both edges of the deck: outwards from the tracks while the surface stays level."""
    crossings = [axis.crossings(track) for track in tracks]
    low = np.nanmin([c[0] for c in crossings], axis=0)
    high = np.nanmax([c[1] for c in crossings], axis=0)
    out = []
    for outer, way in ((low, -1), (high, 1)):
        steps = np.arange(1.5, 7.5, 0.5)
        level = surface(axis.beside(outer[:, None] + way * steps))
        on = np.abs(level - rails[:, None]) < 1.7
        count = np.where(on.all(axis=1), len(steps), np.argmin(on, axis=1))
        out.append(smooth(middle(outer + way * (1.8 + 0.5 * count), 4), 3))
    return out[0], out[1]


def openings(
    axis: Axis,
    infrastructure: list[tuple[BaseGeometry, str | None]],
    roads: list[tuple[BaseGeometry, str | None]],
    water: BaseGeometry,
    extra: list,
) -> list[dict]:
    """Where the railway crosses streets and water, from the bridge areas in OpenStreetMap."""
    spans = [(span, name) for shape, name in infrastructure if (span := axis.span(shape))]
    spans += [((a, b), None) for a, b in extra]
    found: list[dict] = []
    for (start, end), name in sorted(spans, key=lambda s: s[0][0]):
        if end - start < 3 or (found and start < found[-1]["to"]):
            continue
        piece = shapely.ops.substring(axis.line, start, end)
        crossed = [
            (road, road_name) for road, road_name in roads if road_name and road.intersects(piece)
        ]
        found.append(
            {
                "from": round(start, 1),
                "to": round(end, 1),
                "over": "water" if water.intersects(piece) else "street",
                "name": name or (crossed[0][1] if crossed else None),
            }
        )
    return found


def replaced(corridor: Polygon, web: Path) -> list[str]:
    """Return the blocks of the city model that stand mostly on the railway's ground."""
    model = json.loads((web / "buildings_3d.json").read_text(encoding="utf-8"))
    corners = np.frombuffer(base64.b64decode(model["vertices"]), "<i2").reshape(-1, 4)
    triangles = np.frombuffer(base64.b64decode(model["triangles"]), "<u4").reshape(-1, 3)
    flat = corners[:, :2] * model["step_m"]
    a, b, c = (flat[triangles[:, k]] for k in range(3))
    area = (
        np.abs(
            (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        )
        / 2
    )
    shapely.prepare(corridor)
    inside = shapely.contains_xy(corridor, *((a + b + c) / 3).T)
    number = corners[triangles[:, 0], 3].astype(int) & 0xFFFF
    count = len(model["buildings"])
    whole, within = np.bincount(number, area, count), np.bincount(number, area * inside, count)
    return [model["buildings"][i][0] for i in np.flatnonzero((within > 0.6 * whole) & (whole > 0))]


def hall(axis: Axis, cfg: dict, platforms: list[dict]) -> dict:
    """Edges of a station hall every few metres.

    A hall with a `half` width follows its platform.
    """
    out = {k: cfg[k] for k in ("station", "style", "eaves", "ridge")}
    inside = (axis.places >= cfg["from"]) & (axis.places <= cfg["to"])
    if "half" in cfg:
        ring = next(p["ring"] for p in platforms if p["name"] == cfg["station"])
        low, high = axis.crossings(Polygon(ring))
        centre = smooth((low + high) / 2, 4)
        low, high = centre - cfg["half"], centre + cfg["half"]
    else:
        low, high = (
            np.full(len(axis.places), float(cfg["low"])),
            np.full(len(axis.places), float(cfg["high"])),
        )
    return out | {"edges": np.round(np.column_stack([axis.places, low, high])[inside], 2).tolist()}


def build(cfg: dict) -> dict:
    """Write the tracks and the shape of the viaduct."""
    own, origin, crs = (
        cfg["railway"],
        np.array(cfg["scene"]["origin"], dtype=float),
        cfg["area"]["work_crs"],
    )
    folder = settings.RAW / "overture" / cfg["overture"]["release"]

    def shapes(name: str) -> gpd.GeoDataFrame:
        frame = process.read_raw(folder / f"{name}.parquet", crs)
        return frame.set_geometry(frame.geometry.translate(-origin[0], -origin[1]))

    ways, things, water = shapes("segment"), shapes("infrastructure"), shapes("water")
    rails = ways[
        (ways["subtype"] == "rail") & ways["class"].isin(["standard_gauge", "light_rail"])
    ]
    below = rails.apply(
        lambda row: (
            "is_tunnel" in str(row["rail_flags"])
            or any(
                rule["value"] < 0
                for rule in (row["level_rules"] if row["level_rules"] is not None else [])
            )
        ),
        axis=1,
    )
    segments = [
        (kind, line)
        for kind, line in zip(rails["class"][~below], rails.geometry[~below])
        if line.geom_type == "LineString"
    ]
    west, east = own["from_x"], own["to_x"]
    lines = {}
    for name, (use, kind, x, y) in own["tracks"].items():
        track = follow(segments, kind, (x, y))
        lines[name] = (use, track)

    def cut(line: LineString, start: float, end: float) -> LineString:
        ends = [
            line.project(shapely.intersection(line, LineString([(x, -3000), (x, 3000)])).centroid)
            for x in (start, end)
        ]
        return shapely.ops.substring(line, *ends)

    axis = Axis(cut(lines[own["axis"]][1], west, east))
    tracks = [cut(line, west - 30, east + 30) for _, line in lines.values()]
    surface = heights(settings.RAW / "railway", own, origin)
    ground = heights(settings.RAW / "terrain", own, origin)
    rail = rail_height(axis, tracks, surface, own["halls"])
    beside = ground(axis.beside(np.r_[-55:-24:5, 30:61:5]))
    beside[(beside < 32.7) | (beside > 35.5)] = np.nan  # river and canal, raised squares
    # Low values again: around Hauptbahnhof ramps and raised squares stand beside the railway
    street = smooth(middle(np.nanpercentile(beside, 30, axis=1), 40, 35), 40)
    height = rail - street

    # Other tracks beside the four, such as at Zoo and Hauptbahnhof
    strip = axis.line.buffer(45, cap_style="flat")
    main = shapely.union_all(tracks).buffer(0.4)
    sidings = []
    for _, line in segments:
        rest = line.intersection(strip).difference(main)
        for part in getattr(rest, "geoms", [rest]):
            if part.length < 15:
                continue
            points = np.array(
                [part.interpolate(s).coords[0] for s in np.arange(0, part.length, 5)]
            )
            place = np.array([axis.line.project(Point(p)) for p in points])
            # Only those that lie on the viaduct, not on the ground beside it
            if np.nanpercentile(surface(points) - np.interp(place, axis.places, rail), 30) > -1.5:
                sidings.append(part.simplify(0.05))
    low, high = edges(axis, tracks + sidings, rail, surface)
    for h in own["halls"]:  # a hall's walls stand on the deck
        if "half" not in h:
            under = (axis.places >= h["from"]) & (axis.places <= h["to"])
            low[under], high[under] = (
                np.minimum(low[under], h["low"] - 0.5),
                np.maximum(high[under], h["high"] + 0.5),
            )
    beyond = [axis.crossings(track) for track in tracks]
    low = np.minimum(smooth(low, 2), np.min([b[0] for b in beyond], axis=0) - 2.2)
    high = np.maximum(smooth(high, 2), np.max([b[1] for b in beyond], axis=0) + 2.2)
    corridor = Polygon(
        np.vstack([axis.beside(low[:, None])[:, 0], axis.beside(high[:, None])[::-1, 0]])
    ).buffer(0)

    is_bridge = things["class"].isin(["bridge"]) & (things.geometry.geom_type == "Polygon")
    bridges = [
        (shape, (names or {}).get("primary"))
        for shape, names in zip(things.geometry[is_bridge], things["names"][is_bridge])
        if shape.intersection(corridor).area > 0.6 * shape.area
    ]
    road = ways[ways["subtype"] == "road"]
    roads = [
        (line, (names or {}).get("primary")) for line, names in zip(road.geometry, road["names"])
    ]
    ponds = shapely.union_all(
        water.geometry[water.geometry.geom_type.isin(["Polygon", "MultiPolygon"])].values
    )
    gaps = openings(axis, bridges, roads, ponds, own["extra_openings"])

    stands = things[
        (things["class"] == "platform")
        & (things.geometry.geom_type == "Polygon")
        & (things["level"].fillna(0) > 0)
    ]
    platforms = []
    for shape, names in zip(stands.geometry, stands["names"]):
        if shape.intersection(corridor.buffer(3)).area < 0.7 * shape.area:
            continue
        platforms.append(
            {
                "name": (names or {}).get("primary"),
                "ring": np.round(shape.simplify(0.1).exterior.coords[:-1], 2).tolist(),
            }
        )

    out = {
        "line": np.round(np.column_stack([axis.points, height, low, high]), 2).tolist(),
        "step_m": STEP,
        "openings": gaps,
        "modern": own["modern"],
        "platforms": platforms,
        "halls": [hall(axis, h, platforms) for h in own["halls"]],
        "sidings": [np.round(shapely.get_coordinates(s), 2).tolist() for s in sidings],
        "replaces": replaced(corridor.buffer(1), settings.WEB_DATA) + own["also_replaced"],
    }
    (settings.WEB_DATA / "railway.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )

    listed = []
    for (name, (use, _)), track in zip(lines.items(), tracks):
        track = cut(track, west, east)
        points = np.array(
            [
                track.interpolate(s).coords[0]
                for s in np.r_[np.arange(0, track.length, STEP), track.length]
            ]
        )
        place = [axis.line.project(Point(p)) for p in points]
        lon_lat = gpd.GeoSeries(gpd.points_from_xy(*(points + origin).T), crs=crs).to_crs(
            cfg["area"]["web_crs"]
        )
        listed.append(
            {
                "id": name,
                "use": use,
                "line": np.column_stack(
                    [
                        np.round(lon_lat.x, 7),
                        np.round(lon_lat.y, 7),
                        np.round(np.interp(place, axis.places, height), 2),
                    ]
                ).tolist(),
            }
        )
    (settings.WEB_DATA / "rail_tracks.json").write_text(
        json.dumps({"tracks": listed}, separators=(",", ":")), encoding="utf-8"
    )
    return {
        "length_m": round(axis.line.length),
        "rail_m": [round(float(height.min()), 1), round(float(height.max()), 1)],
        "openings": len(gaps),
        "platforms": len(platforms),
        "sidings": len(sidings),
        "replaced_blocks": len(out["replaces"]),
    }
