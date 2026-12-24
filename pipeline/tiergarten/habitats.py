"""How the park's habitats link up, worked out from Berlin's habitat map 2024.

The question for each kind of habitat: if an animal can cross at most so many metres of other
ground, which patches can it reach, and which stretch is missing between the groups?

1. Patches: mapped areas of one kind that touch, or nearly touch, become one patch.
2. Between patches runs the shortest straight line from edge to edge.
3. Only the shortest set of lines that still joins every patch is kept (a minimum spanning
   tree). For any crossing distance, the lines up to that length are the links, the longer
   ones are the gaps. So the browser can offer every distance from one small file.
4. For animals on foot, a line over a main road, a river or a canal is never a link. Within the
   distances on offer, lines without such a barrier are therefore tried first.

This compares distances on a map. No animal was observed, and nothing says that one lives here.
"""

import json
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from shapely.geometry import LineString
from shapely.geometry.base import BaseGeometry
from shapely.ops import nearest_points, unary_union

from .export import to_geojson

METHODS = {
    "T": "Mapped on site, {year}",
    "T->L": "Mapped on site 2003 to 2013, checked on aerial photos of {year}",
    "L": "Read from aerial photos, {year}",
}


def read_map(raw_dir: Path, crs: str) -> gpd.GeoDataFrame:
    """Areas, lines and points of the habitat map in one table.

    Lines and points have no recorded width.
    """
    parts = []
    for name in ("habitat_areas", "habitat_lines", "habitat_points"):
        part = gpd.read_file(raw_dir / f"{name}.geojson").set_crs(crs, allow_override=True)
        part["geometry"] = shapely.make_valid(part.geometry.values)
        part["sized"] = name == "habitat_areas"
        parts.append(
            part[["bt_code", "bt_name", "kart_jahr", "kart_methode", "sized", "geometry"]]
        )
    return pd.concat(parts, ignore_index=True)


def patches(table: gpd.GeoDataFrame, codes: list[str], cfg: dict) -> gpd.GeoDataFrame:
    """Join neighbouring mapped areas of the wanted types.

    Area is measured on mapped areas only.
    """
    own = table[table["bt_code"].str.startswith(tuple(codes))].copy()
    # A strip or point needs some width to be drawn. It does not count as area
    drawn = own.geometry.where(own["sized"], own.buffer(cfg["draw_width_m"] / 2))
    half = cfg["join_m"] / 2
    merged = unary_union(drawn.buffer(half)).buffer(-half)
    pieces = gpd.GeoDataFrame(
        geometry=[g for g in shapely.get_parts(merged) if g.geom_type == "Polygon"], crs=table.crs
    )
    rows = []
    for piece in pieces.geometry:
        members = own[drawn.representative_point().within(piece.buffer(0.1))]
        if not len(members):
            continue
        sized = members[members["sized"]]
        area = sized.area.sum()
        if len(sized) == len(members) and area < cfg["min_area_m2"]:
            continue  # slivers along the edges of other types
        main = members.loc[(members.area + members.length / 1e6).idxmax()]
        rows.append(
            {
                "type": main["bt_name"],
                "code": main["bt_code"],
                "mapped_parts": len(members),
                "area_m2": round(area) or None,
                "method": METHODS[main["kart_methode"]].format(year=main["kart_jahr"]),
                "geometry": piece,
            }
        )
    return gpd.GeoDataFrame(rows, geometry="geometry", crs=table.crs)


def shortest_lines(shapes: list, barrier: BaseGeometry | None, longest: float) -> list[dict]:
    """Kruskal's minimum spanning tree.

    Up to `longest` metres, lines that avoid the barrier go first.
    """
    if barrier is not None:
        shapely.prepare(barrier)
    candidates = []
    for a in range(len(shapes) - 1):
        lengths = shapely.distance(shapes[a], np.array(shapes[a + 1 :], dtype=object))
        candidates += [(float(metres), a, b) for b, metres in enumerate(lengths, a + 1)]
    candidates.sort()
    found, group = [], list(range(len(shapes)))

    def leader(n: int) -> int:
        while group[n] != n:
            n = group[n]
        return n

    def take(only_links: bool) -> None:
        for metres, a, b in candidates:
            if only_links and metres > longest:
                return
            if leader(a) == leader(b):
                continue
            line = LineString(nearest_points(shapes[a], shapes[b]))
            blocked = barrier is not None and bool(barrier.intersects(line))
            if only_links and blocked:
                continue
            group[leader(a)] = leader(b)
            found.append({"a": a, "b": b, "metres": metres, "blocked": blocked, "geometry": line})

    take(only_links=True)
    take(only_links=False)
    return found


def prune(lines: list[dict], keep: set[int]) -> list[dict]:
    """Drop patches outside the park that lead nowhere, and keep the stepping stones."""
    while True:
        ends = [n for line in lines for n in (line["a"], line["b"])]
        loose = {n for n in ends if ends.count(n) == 1 and n not in keep}
        if not loose:
            return lines
        lines = [line for line in lines if line["a"] not in loose and line["b"] not in loose]


def groups(count: int, lines: list[dict], reach: float) -> list[int]:
    """Give every patch a group number when `reach` metres can be crossed."""
    group = list(range(count))

    def leader(n: int) -> int:
        while group[n] != n:
            n = group[n]
        return n

    for line in lines:
        if not line["blocked"] and line["metres"] <= reach:
            group[leader(line["a"])] = leader(line["b"])
    return [leader(n) for n in range(count)]


def summary(table: gpd.GeoDataFrame, lines: list[dict], reach: float) -> dict:
    """Count groups with a patch in the park, and the share of habitat in the largest."""
    label = np.array(groups(len(table), lines, reach))
    inside = table["in_park_m2"].to_numpy()
    in_park = table["in_park"].to_numpy()
    sizes = [inside[label == g].sum() for g in set(label[in_park])]
    return {
        "reach_m": reach,
        "groups": len(sizes),
        "largest_percent": round(100 * max(sizes) / inside.sum(), 1),
    }


def network(
    table: gpd.GeoDataFrame,
    kind: dict,
    cfg: dict,
    park: BaseGeometry,
    barrier: BaseGeometry | None,
) -> tuple[gpd.GeoDataFrame, list[dict]]:
    """Return the patches of one kind of habitat and the lines between them."""
    near = patches(table, kind["codes"], cfg)
    near = near[near.distance(park) <= cfg["around_m"]].reset_index(drop=True)
    # Outlines of two maps never match exactly, so a sliver over the boundary does not count
    sliver = near.intersection(park).area
    near["in_park"] = (sliver >= cfg["min_area_m2"]) | (
        near["area_m2"].isna() & near.intersects(park)
    )
    sized = table[table["sized"] & table["bt_code"].str.startswith(tuple(kind["codes"]))]
    clipped = unary_union(sized.geometry).intersection(park)
    near["in_park_m2"] = np.where(near["in_park"], near.intersection(clipped).area, 0.0)
    lines = shortest_lines(
        list(near.geometry), barrier if kind["on_foot"] else None, cfg["longest_reach_m"]
    )
    lines = prune(lines, set(np.flatnonzero(near["in_park"])))
    used = sorted(
        {n for line in lines for n in (line["a"], line["b"])}
        | set(np.flatnonzero(near["in_park"]))
    )
    number = {old: new for new, old in enumerate(used)}
    return near.loc[used].reset_index(drop=True), [
        line | {"a": number[line["a"]], "b": number[line["b"]]} for line in lines
    ]


def build(
    raw: Path,
    cfg: dict,
    crs: str,
    web_crs: str,
    park: BaseGeometry,
    roads: gpd.GeoDataFrame,
    web: Path,
) -> dict:
    """Write patches, connections and figures for each kind of habitat."""
    table = read_map(raw / "habitats", crs)
    reach = park.buffer(cfg["around_m"])
    if not shapely.box(*cfg["window"]).covers(reach):
        raise SystemExit(
            "Data check failed:\n- the habitat window does not cover the park and its surroundings"
        )
    mapped = table[table["sized"]]
    covered = unary_union(mapped.geometry).intersection(park).area / park.area
    if covered < 0.99:
        raise SystemExit(
            f"Data check failed:\n- the habitat map covers only {covered:.0%} of the park"
        )
    main_roads = roads[roads["class"].isin(cfg["main_roads"])]
    walled = mapped[mapped["bt_code"].str.startswith(tuple(cfg["water_barriers"]))]
    barrier = unary_union([*main_roads.geometry, *walled.geometry])

    methods = (
        mapped.assign(m2=mapped.intersection(park).area)
        .groupby(["kart_methode", "kart_jahr"])["m2"]
        .sum()
    )
    stats = {
        "methods": [
            {"method": METHODS[m].format(year=y), "percent": round(100 * a / methods.sum(), 1)}
            for (m, y), a in methods.items()
        ],
        "kinds": {},
    }
    for name, kind in cfg["kinds"].items():
        areas, lines = network(table, kind, cfg, park, barrier)
        stats["kinds"][name] = {
            "reach_m": kind["reach_m"],
            "patches": int(areas["in_park"].sum()),
            "area_ha": round(areas["in_park_m2"].sum() / 1e4, 1),
            "tried": [
                summary(areas, lines, r)
                for r in sorted({kind["reach_m"], *cfg["compare_reach_m"]})
            ],
        }
        areas["n"] = range(len(areas))
        areas["in_park_m2"] = areas["in_park_m2"].round().astype(int)
        areas["geometry"] = areas.simplify(0.5)
        joined = gpd.GeoDataFrame(
            lines,
            geometry="geometry",
            crs=crs,
            columns=["a", "b", "metres", "blocked", "geometry"],
        )
        joined["metres"] = joined["metres"].round(1)
        to_geojson(areas, web / f"habitat_{name}.json", web_crs)
        to_geojson(joined, web / f"habitat_{name}_lines.json", web_crs)
    (web / "habitat_stats.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    return stats
