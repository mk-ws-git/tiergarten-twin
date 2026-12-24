"""Bus stops around the park from OpenStreetMap, with what is recorded about each one."""

from collections.abc import Iterable
from pathlib import Path

import geopandas as gpd
import numpy as np
from shapely.geometry.base import BaseGeometry

from . import export, process, settings

ROADS = [
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "residential",
    "unclassified",
    "living_street",
    "service",
]
NEEDS = {"infrastructure": ["base", "infrastructure"], "segment": ["transportation", "segment"]}
YES_NO = {"shelter": "shelter", "bench": "bench", "wheelchair": "step_free"}


def tags(value: Iterable[tuple[str, str]] | None) -> dict:
    """Overture stores the original tags as a list of pairs."""
    return dict(value) if value is not None else {}


def turns(stops: gpd.GeoSeries, roads: gpd.GeoSeries) -> list[int]:
    """Compass direction in degrees from each stop to the closest road.

    A shelter opens that way.
    """
    index = roads.sindex.nearest(stops, return_all=False)[1]
    result = []
    for stop, road in zip(stops, roads.iloc[index]):
        near = road.interpolate(road.project(stop))
        dx, dy = near.x - stop.x, near.y - stop.y
        if np.hypot(dx, dy) < 0.3:  # recorded on the road's middle line: look across it
            ahead = road.interpolate(road.project(stop) + 1)
            dx, dy = near.y - ahead.y, ahead.x - near.x
        result.append(round(float(np.degrees(np.arctan2(dx, dy)))) % 360)
    return result


def select(
    infrastructure: gpd.GeoDataFrame, roads: gpd.GeoDataFrame, park: BaseGeometry, within_m: float
) -> gpd.GeoDataFrame:
    """Choose the bus stops near the park, with what is recorded about them."""
    stops = infrastructure[
        (infrastructure["class"] == "bus_stop") & (infrastructure.geom_type == "Point")
    ]
    stops = stops[stops.within(park.buffer(within_m))].reset_index(drop=True)
    recorded = stops["source_tags"].map(tags)
    for tag, name in YES_NO.items():
        # Anything other than yes or no stays unknown
        stops[name] = recorded.map(
            lambda t, tag=tag: t.get(tag) if t.get(tag) in ("yes", "no") else None
        )
    stops["lines"] = recorded.map(
        lambda t: t["route_ref"].replace(";", ", ") if t.get("route_ref") else None
    )
    stops["turn"] = turns(stops.geometry, roads.geometry)
    return stops[["name", *YES_NO.values(), "lines", "turn", "osm_id", "osm_updated", "geometry"]]


def build(cfg: dict, web: Path = settings.WEB_DATA) -> dict:
    """Write the bus stops for the map."""
    folder = settings.RAW / "overture" / cfg["overture"]["release"]
    crs = cfg["area"]["work_crs"]
    infrastructure, segments = (
        process.read_raw(folder / f"{name}.parquet", crs) for name in ("infrastructure", "segment")
    )
    park = gpd.read_file(settings.PROCESSED / "tiergarten.gpkg", layer="boundary").geometry.iloc[0]
    stops = select(
        infrastructure, segments[segments["class"].isin(ROADS)], park, cfg["bus_stops"]["within_m"]
    )
    export.to_geojson(stops, web / "bus_stops.json", cfg["area"]["web_crs"])
    return {"stops": len(stops), "with_shelter": int((stops["shelter"] == "yes").sum())}
