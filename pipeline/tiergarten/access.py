"""How far it is to walk, which ways are gentle and paved, and which benches lie in summer shade.

The ways come from OpenStreetMap through Overture, which also says where they meet. So the
lines become a network, and the browser can find the shortest way through it. Slopes are
read from the 1 m terrain. The walking times themselves are calculated in the browser
(web/src/analysis/access.ts), because they depend on the start and the pace.
"""

import json
from collections.abc import Callable, Iterable, Sequence
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from affine import Affine
from scipy.ndimage import map_coordinates, uniform_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from shapely.geometry.base import BaseGeometry
from shapely.ops import substring

from . import overture, process, runoff, settings

PAVED = {"paved", "paving_stones"}
LOOSE = {"unpaved", "gravel", "dirt"}
UNKNOWN = -1  # slope of a bridge or tunnel: the terrain model only knows the ground
EASY, MIDDLE, LOOSE_WAY, HARD, UNCLEAR = range(5)  # the order of `classes` in config.yaml


def spans(
    rules: Iterable[dict] | None, wanted: Callable[[dict], bool]
) -> list[tuple[float, float]]:
    """Return the stretches of a line (0 to 1) to which matching rules apply."""
    return [
        (0.0, 1.0) if r.get("between") is None else tuple(map(float, r["between"]))
        for r in (rules if rules is not None else [])
        if wanted(r)
    ]


def flagged(flags: Iterable[dict] | None, name: str) -> list[tuple[float, float]]:
    """Return the stretches of a line that carry a flag of this name."""
    return spans(flags, lambda f: name in (f.get("values") if f.get("values") is not None else []))


def within(ranges: Iterable[tuple[float, float]], at: float) -> bool:
    """Tell whether a position lies in one of the ranges."""
    return any(a <= at <= b for a, b in ranges)


def open_on_foot(rules: Iterable[dict] | None, at: float) -> bool:
    """Tell whether the public may walk here by day.

    A rule about walkers beats a general one, whatever the order.
    """
    general, walkers = True, None
    for rule in rules if rules is not None else []:
        when = rule.get("when") or {}
        mode = when.get("mode")
        if when.get("vehicle") is not None or when.get("heading") or when.get("during"):
            continue  # about lorries, driving directions or closing times
        if mode is not None and "foot" not in mode:
            continue
        if rule.get("between") is not None and not within(
            [tuple(map(float, rule["between"]))], at
        ):
            continue
        reserved = when.get("recognized") is not None or "as_customer" in (
            when.get("using") if when.get("using") is not None else []
        )
        allowed = rule["access_type"] != "denied" and not reserved
        if mode is None:
            general = allowed
        else:
            walkers = allowed
    return general if walkers is None else walkers


def cut(segments: gpd.GeoDataFrame, longest: float) -> tuple[list[dict], np.ndarray]:
    """Cut the ways wherever they meet or change, and into short pieces.

    Returns pieces and node positions.
    """
    nodes: dict = {}
    places: list = []
    pieces = []

    def node(key: str, point: shapely.Point) -> int:
        if key not in nodes:
            nodes[key] = len(places)
            places.append((point.x, point.y))
        return nodes[key]

    for row in segments.itertuples():
        joints = {round(float(c["at"]), 9): c["connector_id"] for c in row.connectors}
        surfaces = list(row.road_surface if row.road_surface is not None else [])
        bridges, tunnels = (
            flagged(row.road_flags, "is_bridge"),
            flagged(row.road_flags, "is_tunnel"),
        )
        stops = {0.0, 1.0, *joints}
        for a, b in [
            *spans(surfaces, lambda s: True),
            *spans(row.access_restrictions, lambda r: True),
            *bridges,
            *tunnels,
        ]:
            stops |= {round(a, 9), round(b, 9)}
        stops = sorted(stops)
        for start, end in zip(stops, stops[1:]):
            middle = (start + end) / 2
            length = (end - start) * row.geometry.length
            if length < 0.01 or not open_on_foot(row.access_restrictions, middle):
                continue
            surface = next(
                (s["value"] for s in surfaces if within(spans([s], lambda _: True), middle)),
                "unknown",
            )
            count = max(1, int(np.ceil(length / longest)))
            for i in range(count):
                a, b = start + (end - start) * i / count, start + (end - start) * (i + 1) / count
                line = substring(row.geometry, a, b, normalized=True)
                ends = [joints.get(round(at, 9), (row.id, round(at, 9))) for at in (a, b)]
                pieces.append(
                    {
                        "a": node(ends[0], line.interpolate(0)),
                        "b": node(ends[1], line.interpolate(1, normalized=True)),
                        "steps": row.kind == "steps",
                        "surface": surface,
                        "raised": within(bridges, middle) or within(tunnels, middle),
                        "geometry": line,
                    }
                )
    return pieces, np.array(places)


def slopes(lines: np.ndarray, heights: np.ndarray, transform: Affine, base: float) -> np.ndarray:
    """Return the slope of each line in percent.

    It is measured between two points `base` metres apart around the middle, or between the ends
    of a shorter line.
    """
    smooth = uniform_filter(heights, 3)  # a path is wider than one cell
    start, end = (
        shapely.line_interpolate_point(lines, 0),
        shapely.line_interpolate_point(lines, 1, normalized=True),
    )
    first, last = shapely.get_coordinates(start), shapely.get_coordinates(end)
    span = np.hypot(*(last - first).T)
    # A short piece is lengthened straight on to both sides: over 2 m the height error would decide
    reach = np.maximum(base, span)
    way = (last - first) / np.maximum(span, 1e-9)[:, None]
    middle = (first + last) / 2
    ends = [middle + sign * way * reach[:, None] / 2 for sign in (-1, 1)]
    z = [
        map_coordinates(
            smooth,
            [(transform.f - p[:, 1]) - 0.5, (p[:, 0] - transform.c) - 0.5],
            order=1,
            mode="nearest",
        )
        for p in ends
    ]
    return np.abs(z[1] - z[0]) / reach * 100


def classify(
    slope: np.ndarray,
    surface: np.ndarray,
    steps: np.ndarray,
    raised: np.ndarray,
    limits: Sequence[float],
) -> np.ndarray:
    """Sort ways by surface and slope into the classes of the walking map."""
    paved, loose = np.isin(surface, list(PAVED)), np.isin(surface, list(LOOSE))
    out = np.full(len(slope), UNCLEAR)
    known = ~raised
    out[known & loose & (slope <= limits[1])] = LOOSE_WAY
    out[known & paved & (slope <= limits[1])] = MIDDLE
    out[known & paved & (slope <= limits[0])] = EASY
    out[(known & (slope > limits[1])) | steps] = HARD
    return out


def edge_of(park: BaseGeometry, street_m: float) -> BaseGeometry:
    """Return the park's outer edge. Streets that cut through the park are not an edge."""
    whole = park.buffer(street_m).buffer(-street_m)
    parts = [whole] if whole.geom_type == "Polygon" else whole.geoms
    return shapely.union_all([shapely.Polygon(p.exterior) for p in parts])


def group(points: np.ndarray, within_m: float) -> np.ndarray:
    """Points in a chain of short distances belong to one entrance."""
    gap = np.hypot(*(points[:, None] - points[None]).transpose(2, 0, 1))
    return connected_components(coo_matrix(gap <= within_m))[1]


def from_nodes(
    edges: gpd.GeoDataFrame, count: int, starts: np.ndarray, use: np.ndarray | None = None
) -> np.ndarray:
    """Metres from the nearest start to every node."""
    kept = edges if use is None else edges[use]
    best = kept.groupby([np.minimum(kept["a"], kept["b"]), np.maximum(kept["a"], kept["b"])])[
        "length"
    ].min()
    a, b = (best.index.get_level_values(i) for i in (0, 1))
    graph = coo_matrix((best.to_numpy(), (a, b)), shape=(count, count)).tocsr()
    return dijkstra(graph, directed=False, indices=starts, min_only=True)


def build(
    cfg: dict,
    segments: gpd.GeoDataFrame,
    park: BaseGeometry,
    furniture: gpd.GeoDataFrame,
    benches: dict,
    web: Path,
) -> dict:
    """Write the network of ways, its entrances and its figures for the map."""
    ours = cfg["access"]
    inside = edge_of(park, ours["street_m"])
    area = inside.buffer(ours["around_m"])
    ways = segments[
        (segments["subtype"] == "road")
        & segments["class"].isin(ours["ways"])
        & segments.intersects(area)
    ]
    pieces, places = cut(ways.assign(kind=ways["class"]), ours["piece_m"])
    edges = gpd.GeoDataFrame(pieces, crs=segments.crs)
    edges = edges[edges.intersects(area)].reset_index(drop=True)
    edges["length"] = edges.length
    edges["park"] = shapely.within(edges.geometry.interpolate(0.5, normalized=True).values, park)

    # Entrances: a way crosses the outer edge
    out = ~shapely.contains_xy(inside, places)
    crossing = edges[out[edges["a"]] != out[edges["b"]]]
    doors = np.unique(np.where(out[crossing["a"]], crossing["b"], crossing["a"]))
    metres = from_nodes(edges, len(places), doors)
    linked = np.isfinite(metres[edges["a"]]) & np.isfinite(metres[edges["b"]])
    lost_km = float(edges[edges["park"] & ~linked]["length"].sum() / 1000)
    edges = edges[linked].reset_index(drop=True)

    with rasterio.open(settings.PROCESSED / "terrain_1m.tif") as src:
        heights, transform = src.read(1), src.transform
    lines = edges.geometry.values
    raised, steps = edges["raised"].to_numpy(), edges["steps"].to_numpy()
    kinds = (edges["surface"].to_numpy(), steps, raised, ours["slope_limits"])
    slope = slopes(lines, heights, transform, ours["slope_over_m"])
    edges["class"] = classify(slope, *kinds)
    edges["slope"] = np.where(raised | steps, UNKNOWN, np.round(slope, 1))

    ours_only = edges["park"].to_numpy()
    length = edges["length"].to_numpy()
    rng = np.random.default_rng(ours["seed"])
    error = cfg["runoff"]
    same = [
        length[
            ours_only
            & (
                classify(slopes(lines, heights + noise, transform, ours["slope_over_m"]), *kinds)
                == edges["class"]
            )
        ].sum()
        for noise in (
            runoff.height_error(heights.shape, rng, error["height_sd_m"], error["error_reach_m"])
            for _ in range(ours["runs"])
        )
    ]

    # Only nodes in use, renumbered
    used = np.unique(edges[["a", "b"]].to_numpy())
    renumber = np.full(len(places), -1)
    renumber[used] = np.arange(len(used))
    edges["a"], edges["b"] = renumber[edges["a"]], renumber[edges["b"]]
    doors = renumber[doors]
    doors = doors[doors >= 0]
    door_at = places[used][doors]
    groups = group(door_at, ours["entrance_m"])

    web_lines = shapely.get_coordinates, edges.to_crs("EPSG:4326").geometry
    network = {
        "nodes": len(used),
        "edges": [
            [
                int(e.a),
                int(e.b),
                round(e.length, 1),
                int(e["class"]),
                float(e.slope),
                e.surface,
                int(e.steps),
                int(e.park),
                np.round(web_lines[0](line), 6).ravel().tolist(),
            ]
            for (_, e), line in zip(edges.iterrows(), web_lines[1])
        ],
        "doors": [],
        "benches": [],
    }
    centres = [door_at[groups == g].mean(axis=0) for g in range(groups.max() + 1)]
    lonlat = gpd.GeoSeries(gpd.points_from_xy(*np.array(centres).T), crs=segments.crs).to_crs(
        "EPSG:4326"
    )
    network["doors"] = [
        {"at": [round(p.x, 6), round(p.y, 6)], "nodes": [int(n) for n in doors[groups == g]]}
        for g, p in enumerate(lonlat)
    ]

    seats = furniture[furniture["kind"] == "Bench"].reset_index(drop=True)
    tree = shapely.STRtree(lines)
    nearest, away = tree.query_nearest(
        seats.geometry.values, return_distance=True, all_matches=False
    )
    points = seats.to_crs("EPSG:4326").geometry
    first, last = benches["hot_hours"]
    hours = benches["hours"]
    hot = [i for i, h in enumerate(hours) if first <= h <= last]
    counts = [0, 0, 0]
    for i, seat in seats.iterrows():
        edge = int(nearest[1][i])
        states = benches["shaded"][seat["osm_id"]]
        share = sum(states[j] == "1" for j in hot) / len(hot)
        state = 0 if share == 1 else 1 if share >= 0.5 else 2
        counts[state] += 1
        network["benches"].append(
            {
                "at": [round(points[i].x, 6), round(points[i].y, 6)],
                "edge": edge,
                "along": round(float(shapely.line_locate_point(lines[edge], seat.geometry)), 1),
                "off": round(float(away[i]), 1),
                "shaded": states,
                "state": state,
                "osm_id": seat["osm_id"],
                "osm_updated": seat["osm_updated"],
            }
        )

    reached = from_nodes(edges, len(used), doors)
    easy = from_nodes(edges, len(used), doors, edges["class"].isin([EASY, MIDDLE]))
    middle = np.minimum(reached[edges["a"]], reached[edges["b"]]) + length / 2
    order = np.argsort(np.where(ours_only, middle, np.inf))[: ours_only.sum()]
    half = order[np.searchsorted(np.cumsum(length[order]), length[ours_only].sum() / 2)]
    paved = edges["class"].isin([EASY, MIDDLE]).to_numpy() & ours_only
    joined = paved & np.isfinite(easy[edges["a"]]) & np.isfinite(easy[edges["b"]])
    total = length[ours_only].sum()
    network["stats"] = {
        "ways_km": round(total / 1000, 1),
        "left_out_km": round(lost_km, 1),
        "entrances": len(centres),
        "median_m": round(float(middle[half])),
        "farthest_m": round(float(middle[ours_only].max())),
        "classes": [
            {
                **c,
                "km": round(float(length[ours_only & (edges["class"] == i)].sum()) / 1000, 1),
                "percent": round(
                    100 * float(length[ours_only & (edges["class"] == i)].sum()) / total, 1
                ),
            }
            for i, c in enumerate(ours["classes"])
        ],
        "paved_linked_percent": round(100 * float(length[joined].sum() / length[paved].sum())),
        "same_class_percent": round(100 * float(np.mean(same)) / total),
        "slope_limits": ours["slope_limits"],
        "slope_over_m": ours["slope_over_m"],
        "benches": counts,
        "hot_hours": [first, last],
        "from_hour": hours[0],
        "day": benches["day"],
    }
    (web / "access.json").write_text(
        json.dumps(network, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(json.dumps(network["stats"], indent=2, ensure_ascii=False))
    return network["stats"]


def fetch(cfg: dict, force: bool = False) -> None:
    """Download the ways of OpenStreetMap."""
    ways = cfg["overture"] | {"layers": {"segment": cfg["overture"]["layers"]["segment"]}}
    overture.download(ways, cfg["area"]["bbox"], settings.RAW / "overture", force)


def update(cfg: dict) -> dict:
    """Redo the network from the layers, terrain and bench_shade.json of an earlier build."""
    package = settings.PROCESSED / "tiergarten.gpkg"
    segments = process.read_raw(
        settings.RAW / "overture" / cfg["overture"]["release"] / "segment.parquet",
        cfg["area"]["work_crs"],
    )
    park = gpd.read_file(package, layer="boundary").geometry.iloc[0]
    benches = json.loads((settings.PROCESSED / "bench_shade.json").read_text(encoding="utf-8"))
    return build(
        cfg,
        segments,
        park,
        gpd.read_file(package, layer="furniture"),
        benches | {"hot_hours": cfg["access"]["hot_hours"]},
        settings.WEB_DATA,
    )
