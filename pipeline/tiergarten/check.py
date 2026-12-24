"""Step 3 - refuse to publish data that is broken."""

import geopandas as gpd


def check_layers(layers: dict[str, gpd.GeoDataFrame], cover_m2: dict[str, float]) -> list[str]:
    """List everything that is wrong with the layers."""
    problems = []
    park = layers["boundary"].geometry.iloc[0]
    for name, gdf in layers.items():
        if gdf.empty:
            problems.append(f"{name}: no features")
            continue
        if gdf.crs is None or gdf.crs.to_epsg() != 25833:
            problems.append(f"{name}: wrong CRS {gdf.crs}")
        if gdf.geometry.isna().any() or gdf.is_empty.any():
            problems.append(f"{name}: empty geometry")
        if (~gdf.is_valid).any():
            problems.append(f"{name}: {int((~gdf.is_valid).sum())} invalid geometries")
        if name in ("paths", "water", "vegetation", "furniture", "register_gaps"):
            outside = ~gdf.within(park.buffer(0.01))
            if outside.any():
                problems.append(f"{name}: {int(outside.sum())} features outside the park")
        if "osm_id" in gdf and gdf["osm_id"].isna().any():
            problems.append(f"{name}: features without a source id")
    trees = layers["trees"]
    if trees["tree_id"].duplicated().any():
        problems.append("trees: duplicated ids")
    # Wide limits: they catch a wrong unit or column, not an unusual tree
    for column, high in {"height_m": 60, "crown_m": 40, "trunk_cm": 1500, "planted": 2100}.items():
        if (trees[column] > high).any():
            problems.append(f"trees: {column} above {high}")
    if abs(sum(cover_m2.values()) - park.area) > 1:
        problems.append("land cover classes do not add up to the park area")
    return problems
