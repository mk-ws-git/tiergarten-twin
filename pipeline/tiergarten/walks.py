"""The ways between the stops around the park and any place in it.

access.py knows the ways of the park itself. This step reaches out to the stations and bus stops,
and adds how much of each piece lies in shade on a summer day. The browser finds the walks
(web/src/walk/walks.ts), because they depend on where someone starts and what matters to them.
"""

import json
from collections.abc import Sequence
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from affine import Affine
from rasterio.transform import from_bounds
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry.base import BaseGeometry

from . import access, process, settings

EXIT_ONLY = "Hier Nur Ausstieg"  # "exit only", mapped as if it were a name
RAIL = {"railway_station": "train", "railway_halt": "train", "subway_station": "subway"}
OPEN = 0  # the colour number for sun in the shade pictures


def plain_name(name: str) -> str:
    """One station can be mapped several times: "Berlin Potsdamer Platz", "U Potsdamer Platz"."""
    for start in ("Berlin ", "S+U ", "U ", "S "):
        name = name.removeprefix(start)
    return name.replace("/ ", "/")


def stops_of(points: gpd.GeoDataFrame) -> list[dict]:
    """Stations and bus stops with their positions.

    Platforms of the same name are one stop. Needs columns class and name.
    """
    kinds = points["class"].map(RAIL | {"bus_stop": "bus"})
    known = points[kinds.notna() & points["name"].notna() & (points["name"] != EXIT_ONLY)]
    known = known.assign(kind=kinds, name=known["name"].map(plain_name))
    stations = known[known["kind"] != "bus"].groupby("name")
    found = [
        {"name": name, "kinds": sorted(set(group["kind"])), "points": list(group.geometry)}
        for name, group in stations
    ]
    return found + [
        {"name": name, "kinds": ["bus"], "points": list(group.geometry)}
        for name, group in known[known["kind"] == "bus"].groupby("name")
    ]


def shade_share(
    lines: np.ndarray, pictures: list[np.ndarray], bounds: Sequence[float], sample_m: float
) -> np.ndarray:
    """Percent of the points and hours in shade along each line.

    `lines` are in the projection of the pictures.
    """
    transform = ~from_bounds(*bounds, pictures[0].shape[1], pictures[0].shape[0])
    out = np.zeros(len(lines))
    for i, line in enumerate(lines):
        count = max(2, int(line.length // sample_m) + 1)
        x, y = shapely.get_coordinates(
            shapely.line_interpolate_point(line, np.linspace(0, 1, count), normalized=True)
        ).T
        columns, rows = (np.floor(v).astype(int) for v in transform * (x, y))
        columns, rows = (
            columns.clip(0, pictures[0].shape[1] - 1),
            rows.clip(0, pictures[0].shape[0] - 1),
        )
        out[i] = 100 * np.mean([picture[rows, columns] != OPEN for picture in pictures])
    return out


def slopes_where_known(
    lines: np.ndarray, heights: np.ndarray, transform: Affine, bounds: Sequence[float], base: float
) -> np.ndarray:
    """Return slopes where the terrain model reaches, which ends just outside the park."""
    found = access.slopes(lines, heights, transform, base)
    return np.where(shapely.within(lines, shapely.box(*bounds).buffer(-base)), found, np.nan)


def build(
    cfg: dict, segments: gpd.GeoDataFrame, park: BaseGeometry, points: gpd.GeoDataFrame, web: Path
) -> dict:
    """Write ways and stops for walks into the park."""
    ours, ways = cfg["walks"], cfg["access"]
    area = park.buffer(ours["around_m"])
    used = segments[
        (segments["subtype"] == "road")
        & segments["class"].isin(ways["ways"])
        & segments.intersects(area)
    ]
    pieces, places = access.cut(used.assign(kind=used["class"]), ours["piece_m"])
    edges = gpd.GeoDataFrame(pieces, crs=segments.crs)
    edges["length"] = edges.length
    edges["park"] = shapely.within(edges.geometry.interpolate(0.5, normalized=True).values, park)

    # Only what hangs together: a yard without a mapped way out leads nowhere
    parts = connected_components(
        coo_matrix((np.ones(len(edges)), (edges["a"], edges["b"])), shape=(len(places),) * 2)
    )[1]
    main = np.bincount(parts[edges.loc[edges["park"], "a"]]).argmax()
    edges = edges[parts[edges["a"]] == main].reset_index(drop=True)
    kept = np.unique(edges[["a", "b"]].to_numpy())
    renumber = np.full(len(places), -1)
    renumber[kept] = np.arange(len(kept))

    lines = edges.geometry.values
    raised, steps = edges["raised"].to_numpy(), edges["steps"].to_numpy()
    with rasterio.open(settings.PROCESSED / "terrain_1m.tif") as src:
        slope = slopes_where_known(
            lines, src.read(1), src.transform, src.bounds, ways["slope_over_m"]
        )
    unknown = raised | np.isnan(slope)
    kinds = access.classify(
        np.nan_to_num(slope), edges["surface"].to_numpy(), steps, unknown, ways["slope_limits"]
    )

    first, last = ours["hot_hours"]
    pictures = []
    for hour in range(first, last + 1):
        with rasterio.open(web / "shade" / f"{hour:02}.png") as src:  # colour numbers, not colours
            pictures.append(src.read(1))
    corners = json.loads((web / "meta.json").read_text(encoding="utf-8"))["rasters"][
        "shade_corners"
    ]
    frame = gpd.GeoSeries(
        gpd.points_from_xy(*zip(corners[3], corners[1])), crs="EPSG:4326"
    ).to_crs("EPSG:3857")
    shade = np.full(len(edges), -1)  # the shade is modelled in the park only
    inside = edges["park"].to_numpy()
    shade[inside] = np.round(
        shade_share(
            edges[inside].to_crs("EPSG:3857").geometry.values,
            pictures,
            frame.total_bounds,
            ours["sample_m"],
        )
    )

    lonlat = edges.to_crs("EPSG:4326").geometry
    tree = shapely.STRtree(lines)
    stops = []
    for stop in stops_of(points[points.intersects(area)]):
        at, away = tree.query_nearest(stop["points"], return_distance=True, all_matches=False)
        starts = [
            {
                "edge": int(edge),
                "along": round(
                    float(shapely.line_locate_point(lines[edge], stop["points"][i])), 1
                ),
                "off": round(float(off), 1),
            }
            for (i, edge), off in zip(at.T, away)
            if off <= ours["stop_m"]
        ]
        if not starts:
            continue
        middle = gpd.GeoSeries(
            [shapely.MultiPoint(stop["points"]).centroid], crs=segments.crs
        ).to_crs("EPSG:4326")[0]
        stops.append(
            {
                "name": stop["name"],
                "kinds": stop["kinds"],
                "at": [round(middle.x, 6), round(middle.y, 6)],
                "starts": starts,
            }
        )
    out = {
        "nodes": len(kept),
        "edges": [
            [
                int(renumber[e.a]),
                int(renumber[e.b]),
                round(e.length, 1),
                int(kinds[i]),
                -1 if unknown[i] or e.steps else round(float(slope[i]), 1),
                e.surface,
                int(e.steps),
                int(e.park),
                np.round(shapely.get_coordinates(lonlat[i]), 6).ravel().tolist(),
                int(shade[i]),
            ]
            for i, e in enumerate(edges.itertuples())
        ],
        "stops": stops,
        "hot_hours": [first, last],
        "slope_limits": ways["slope_limits"],
    }
    (web / "walks.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    names = [
        {key: stop[key] for key in ("name", "kinds", "at")} for stop in stops
    ]  # small, for the search
    (web / "stops.json").write_text(
        json.dumps(names, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"  {len(edges)} pieces of way, {edges['length'].sum() / 1000:.0f} km, {len(stops)} stops"
    )
    return out


def run(cfg: dict) -> None:
    """Needs the shade pictures, the terrain and the outline from an earlier build."""
    crs, raw = cfg["area"]["work_crs"], settings.RAW / "overture" / cfg["overture"]["release"]
    park = gpd.read_file(settings.PROCESSED / "tiergarten.gpkg", layer="boundary").geometry.iloc[0]
    points = process.read_raw(raw / "infrastructure.parquet", crs)
    build(
        cfg,
        process.read_raw(raw / "segment.parquet", crs),
        park,
        points[points["class"].isin([*RAIL, "bus_stop"])].assign(
            geometry=lambda p: p.geometry.centroid
        ),
        settings.WEB_DATA,
    )
