"""Step 2 - turn raw downloads into clean, clipped, documented park layers.

All measuring happens in EPSG:25833, where one unit is one metre. Lengths and
areas must never be calculated in longitude/latitude.
"""

from collections.abc import Iterable
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyarrow.parquet as pq
import shapely
from shapely.geometry.base import BaseGeometry
from shapely.ops import substring

PATH_CLASSES = {"footway", "path", "steps", "cycleway", "pedestrian", "track", "bridleway"}
ROAD_CLASSES = {
    "motorway",
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "residential",
    "unclassified",
    "living_street",
    "service",
}
# Order matters: where mapped areas overlap, the first class wins, so that no
# square metre is counted twice.
COVER_ORDER = ["water", "woodland", "shrubs", "grass"]
COVER_CLASSES = {
    "wood": "woodland",
    "forest": "woodland",
    "scrub": "shrubs",
    "shrub": "shrubs",
    "shrubbery": "shrubs",
    "grass": "grass",
    "meadow": "grass",
    "grassland": "grass",
}
FURNITURE = {
    "bench": "Bench",
    "street_lamp": "Lamp",
    "artwork": "Artwork",
    "information": "Information board",
    "waste_basket": "Waste basket",
    "toilets": "Toilets",
    "drinking_water": "Drinking water",
}
# Attribute in the official register -> our name. Zero means "not measured" there.
TREE_FIELDS = {
    "pitid": "tree_id",
    "standortnr": "number",
    "art_dtsch": "species_de",
    "art_bot": "species",
    "gattung": "genus",
    "pflanzjahr": "planted",
    "baumhoehe": "height_m",
    "kronedurch": "crown_m",
    "stammumfg": "trunk_cm",
}
GAP_DISTANCE_M = 30


def read_raw(path: Path, crs: str) -> gpd.GeoDataFrame:
    """Read a downloaded layer and take names and record numbers from it."""
    frame = pq.read_table(path).to_pandas()
    gdf = gpd.GeoDataFrame(frame, geometry=shapely.from_wkb(frame["geometry"]), crs="EPSG:4326")
    gdf["name"] = [n.get("primary") if isinstance(n, dict) else None for n in gdf["names"]]
    # A few buildings come from machine-learning datasets and have no OSM record
    gdf["osm_id"] = [(s[0]["record_id"] or "").split("@")[0] or None for s in gdf["sources"]]
    gdf["osm_updated"] = [(s[0]["update_time"] or "")[:10] or None for s in gdf["sources"]]
    return gdf.to_crs(crs)


def park_boundary(land_use: gpd.GeoDataFrame, osm_id: str) -> gpd.GeoDataFrame:
    """Return the outline of the park."""
    match = land_use[land_use["osm_id"] == osm_id]
    if len(match) != 1:
        raise ValueError(f"Expected exactly one boundary for {osm_id}, found {len(match)}")
    return match[["name", "osm_id", "osm_updated", "geometry"]].reset_index(drop=True)


def clip(gdf: gpd.GeoDataFrame, mask: BaseGeometry, kinds: tuple[str, ...]) -> gpd.GeoDataFrame:
    """Cut features at the boundary and keep only the wanted geometry type."""
    out = gdf[gdf.intersects(mask)].copy()
    out["geometry"] = shapely.make_valid(out.geometry.values)
    out["geometry"] = out.intersection(mask)
    out = out.explode(ignore_index=True)
    return out[out.geom_type.isin(kinds) & ~out.is_empty].reset_index(drop=True)


def split_by_surface(segments: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Overture stores surfaces as stretches of a line (0 to 1). Cut the line there."""
    rows = []
    for row in segments.itertuples():
        spans = []
        for item in row.road_surface if row.road_surface is not None else []:
            between = item.get("between")
            start, end = (0.0, 1.0) if between is None else map(float, between)
            value = None if item["value"] == "unknown" else item["value"]
            spans.append((start, end, value))
        spans.sort()
        cursor, pieces = 0.0, []
        for start, end, value in spans:
            if start > cursor + 1e-6:
                pieces.append((cursor, start, None))
            pieces.append((max(start, cursor), end, value))
            cursor = max(cursor, end)
        if cursor < 1 - 1e-6:
            pieces.append((cursor, 1.0, None))
        for start, end, value in pieces:
            if end - start > 1e-9:
                line = (
                    row.geometry
                    if (start, end) == (0.0, 1.0)
                    else substring(row.geometry, start, end, normalized=True)
                )
                rows.append(
                    {
                        "name": row.name,
                        "class": row.kind,
                        "surface": value,
                        "osm_id": row.osm_id,
                        "osm_updated": row.osm_updated,
                        "geometry": line,
                    }
                )
    return gpd.GeoDataFrame(rows, geometry="geometry", crs=segments.crs)


def green_spaces(gdf: gpd.GeoDataFrame, park_name: str) -> gpd.GeoDataFrame:
    """Return the city's parcels of the park, which leave out the ponds and some gardens."""
    own = gdf[gdf["namenr"].str.startswith(park_name)].reset_index(drop=True)
    return own[["pitid", "namenr", "namezusatz", "katasterfl", "geometry"]]


def register_trees(gdf: gpd.GeoDataFrame, area: BaseGeometry) -> gpd.GeoDataFrame:
    """Return the registered trees in the area, with our field names."""
    trees = gdf[gdf.within(area)].rename(columns=TREE_FIELDS)
    trees = trees[[*TREE_FIELDS.values(), "geometry"]].reset_index(drop=True)
    for column in ("planted", "height_m", "crown_m", "trunk_cm"):
        values = pd.to_numeric(trees[column], errors="coerce")
        trees[column] = values.where(values > 0)  # missing stays missing
    return trees


def register_gaps(vegetation: gpd.GeoDataFrame, trees: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Return mapped woodland with no registered tree nearby, where the register is silent."""
    woodland = vegetation[vegetation["cover"] == "woodland"].union_all()
    covered = shapely.union_all(trees.buffer(GAP_DISTANCE_M, quad_segs=4).values)
    gaps = gpd.GeoDataFrame(geometry=[woodland.difference(covered)], crs=vegetation.crs)
    gaps = gaps.explode(ignore_index=True)
    gaps = gaps[(gaps.geom_type == "Polygon") & (gaps.area >= 500)].reset_index(drop=True)
    gaps["area_m2"] = gaps.area.round()
    return gaps


def is_tunnel(flags: Iterable[dict] | None) -> bool:
    """Tell whether any flag marks a tunnel."""
    return any(
        "is_tunnel" in (f.get("values") if f.get("values") is not None else [])
        for f in (flags if flags is not None else [])
    )


def build_layers(
    raw: dict[str, gpd.GeoDataFrame], boundary_id: str, window: BaseGeometry, park_name: str
) -> dict[str, gpd.GeoDataFrame]:
    """Build all layers of the park and its surroundings."""
    boundary = park_boundary(raw["land_use"], boundary_id)
    park = shapely.make_valid(boundary.geometry.iloc[0])
    base = ["name", "class", "osm_id", "osm_updated", "geometry"]
    polygons, lines = ("Polygon", "MultiPolygon"), ("LineString", "MultiLineString")
    layers = {"boundary": boundary}

    segments = raw["segment"]
    roads_only = segments[(segments["subtype"] == "road") & ~segments["road_flags"].map(is_tunnel)]
    paths = roads_only[roads_only["class"].isin(PATH_CLASSES | {"service"})].copy()
    paths["kind"] = paths["class"]
    paths = clip(split_by_surface(paths[paths.intersects(park)]), park, lines)
    paths["length_m"] = paths.length.round(1)
    layers["paths"] = paths

    water = clip(raw["water"], park, polygons)[base]
    water["area_m2"] = water.area.round()
    layers["water"] = water

    candidates = pd.concat([raw["land"], raw["land_use"]], ignore_index=True)
    candidates = candidates[candidates["class"].isin(COVER_CLASSES)]
    vegetation = clip(candidates, park, polygons)[base]
    vegetation["cover"] = vegetation["class"].map(COVER_CLASSES)
    vegetation["area_m2"] = vegetation.area.round()
    layers["vegetation"] = vegetation

    official = green_spaces(raw["green_spaces"], park_name)
    layers["official_parcels"] = official
    layers["trees"] = register_trees(raw["trees"], park.union(official.union_all()))
    layers["register_gaps"] = register_gaps(vegetation, layers["trees"])

    furniture = raw["infrastructure"]
    furniture = furniture[furniture["class"].isin(FURNITURE) & (furniture.geom_type == "Point")]
    furniture = furniture[furniture.within(park)].reset_index(drop=True)
    furniture["kind"] = furniture["class"].map(FURNITURE)
    layers["furniture"] = furniture[["name", "kind", "osm_id", "osm_updated", "geometry"]]

    # The surroundings are only a backdrop: small sheds go, outlines are simplified to
    # 1 m. Park layers above are never simplified, because we measure them.
    buildings = clip(raw["building"], window, polygons)[["geometry"]]
    buildings = buildings[buildings.area >= 60].reset_index(drop=True)
    buildings["geometry"] = buildings.simplify(1)
    layers["context_buildings"] = buildings
    roads = roads_only[roads_only["class"].isin(ROAD_CLASSES)]
    roads = clip(roads, window, lines)[["class", "geometry"]]
    roads["geometry"] = roads.simplify(1)
    layers["context_roads"] = roads
    layers["context_water"] = clip(raw["water"], window, polygons)[["name", "geometry"]]
    layers["context_green"] = context_green(candidates, window, park)
    return layers


def context_green(
    candidates: gpd.GeoDataFrame, window: BaseGeometry, park: BaseGeometry
) -> gpd.GeoDataFrame:
    """Lawns outside the park, such as the Platz der Republik.

    A backdrop like the streets, so simplified too.
    """
    lawns = candidates[candidates["class"].map(COVER_CLASSES) == "grass"]
    lawns = clip(lawns, window.difference(park), ("Polygon", "MultiPolygon"))[["geometry"]]
    lawns = lawns[lawns.area >= 60].reset_index(drop=True)
    lawns["geometry"] = lawns.simplify(0.5)
    return lawns


def land_cover(layers: dict[str, gpd.GeoDataFrame]) -> dict[str, float]:
    """Square metres per cover class without double counting."""
    park = layers["boundary"].geometry.iloc[0]
    veg = layers["vegetation"]
    shapes = {"water": layers["water"].union_all()}
    for cover in COVER_ORDER[1:]:
        shapes[cover] = veg[veg["cover"] == cover].union_all()
    left, result = park, {}
    for cover in COVER_ORDER:
        part = left.intersection(shapes[cover])
        result[cover] = part.area
        left = left.difference(shapes[cover])
    result["other"] = left.area
    return result


def summary(layers: dict[str, gpd.GeoDataFrame]) -> dict:
    """Return the key figures of the park."""
    park = layers["boundary"].geometry.iloc[0]
    paths, trees = layers["paths"], layers["trees"]
    cover = land_cover(layers)
    surface = paths.assign(surface=paths["surface"].fillna("not recorded"))
    return {
        "park_area_ha": round(park.area / 1e4, 1),
        "cover_ha": {k: round(v / 1e4, 1) for k, v in cover.items()},
        "cover_percent": {k: round(100 * v / park.area, 1) for k, v in cover.items()},
        "path_km": round(paths.length.sum() / 1000, 1),
        "path_km_by_surface": {
            k: round(v / 1000, 2)
            for k, v in surface.groupby("surface")["length_m"]
            .sum()
            .sort_values(ascending=False)
            .items()
        },
        "trees_mapped": len(trees),
        "trees_by_genus": trees["genus"].value_counts().to_dict(),
        "trees_with": {
            k: int(trees[k].notna().sum())
            for k in ("species", "planted", "height_m", "trunk_cm", "crown_m")
        },
        "tree_height_median_m": float(trees["height_m"].median()),
        "official_parcels_ha": round(layers["official_parcels"].area.sum() / 1e4, 1),
        "woodland_without_register_ha": round(layers["register_gaps"].area.sum() / 1e4, 1),
        "furniture": layers["furniture"]["kind"].value_counts().to_dict(),
    }
