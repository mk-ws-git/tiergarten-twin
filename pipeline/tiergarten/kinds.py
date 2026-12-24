"""Genera and species of the trees in the park, how many of each, and where they stand.

Everything is counted from the city's tree register. The register has gaps, so the counts describe
the registered trees and are not totals for the park.
"""

import json
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry.base import BaseGeometry

from .export import to_geojson
from .resilience import hexagons, percent, plain_species

# Two names for the same tree. The drought analysis can keep both, a list of species can't
SAME = {"Platanus acerifolia": "Platanus hispanica"}


def species_of(name: str) -> str | None:
    """Return the species or hybrid without its cultivar, or None if only the genus is known."""
    plain = plain_species(name)
    return SAME.get(plain, plain)


def german_name(rows: pd.DataFrame) -> dict:
    """Return the register's German name, or None if only garden forms are listed."""
    names = rows["species_de"][~rows["species"].str.contains("'")].value_counts()
    return {"de": names.index[0].split(",")[0]} if len(names) else {}


def facts(rows: pd.DataFrame, total: int) -> dict:
    """Return number, middle height and year, and how many stand near water or in woodland."""
    return {
        "trees": len(rows),
        "percent": percent(len(rows), total),
        **{
            key: int(values.median())
            for key in ("height_m", "planted")
            if len(values := rows[key].dropna())
        },
        "near_water": round(100 * rows["near_water"].mean()),
        "in_woodland": round(100 * rows["in_woodland"].mean()),
    }


def summary(trees: pd.DataFrame, cfg: dict) -> dict:
    """Count genera and species, and trees near water."""
    total = len(trees)
    named = trees[trees["plain"].notna()]
    counts = named["plain"].value_counts()
    # How many of the most frequent species it takes to reach most of the trees
    reach = int((counts.cumsum() < total * cfg["most_percent"] / 100).sum()) + 1
    genera = []
    for genus, rows in trees.groupby("genus"):
        kinds = [
            {"species": species, **german_name(group), **facts(group, total)}
            for species, group in rows.groupby("plain")
        ]
        genera.append(
            {
                "genus": genus,
                **facts(rows, total),
                "unnamed": int(rows["plain"].isna().sum()),
                "species": sorted(kinds, key=lambda k: (-k["trees"], k["species"])),
            }
        )
    recent = trees[trees["planted"] >= cfg["recent_from"]]
    return {
        "trees": total,
        "species": len(counts),
        "unnamed": total - len(named),
        "most": {"percent": cfg["most_percent"], "species": reach},
        "up_to": {"trees": cfg["few_trees"], "species": int((counts <= cfg["few_trees"]).sum())},
        "all": facts(trees, total),
        "water_m": cfg["water_m"],
        "recent": {
            "from": cfg["recent_from"],
            "trees": len(recent),
            "genera": [
                {"genus": g, "percent": percent(n, len(recent))}
                for g, n in recent["genus"].value_counts().head(3).items()
            ],
        },
        "genera": sorted(genera, key=lambda g: (-g["trees"], g["genus"])),
        # Register name -> species, so that the map can find the trees. Names
        # without a species are left out
        "names": dict(
            sorted(named.drop_duplicates("species").set_index("species")["plain"].items())
        ),
    }


def areas(
    trees: gpd.GeoDataFrame, park: BaseGeometry, cell_m2: float, least: int
) -> gpd.GeoDataFrame:
    """Describe the mixture in each cell, only where enough trees stand to speak of one."""
    cells = hexagons(trees.total_bounds, cell_m2, trees.crs)
    # A tree exactly on a shared edge touches two cells and counts in the first
    placed = trees.sjoin(cells, predicate="intersects").drop_duplicates("tree_id")
    rows = []
    for cell, group in placed.groupby("index_right"):
        shape = cells.geometry[cell].intersection(park)
        if len(group) < least or shape.is_empty:
            continue
        genera = (
            group["genus"].value_counts().sort_index().sort_values(ascending=False, kind="stable")
        )
        row = {"trees": len(group), "genera": len(genera), "species": group["plain"].nunique()}
        for place, (genus, n) in enumerate(genera.head(3).items(), 1):
            row |= {f"genus_{place}": genus, f"percent_{place}": round(100 * n / len(group))}
        rows.append(row | {"geometry": shape})
    if not rows:
        raise ValueError(f"No cell has {least} trees")
    return gpd.GeoDataFrame(rows, crs=trees.crs)


def build(cfg: dict, layers: dict[str, gpd.GeoDataFrame], web: Path, web_crs: str) -> dict:
    """Write the figures on tree kinds and the areas where they prevail."""
    trees, park = layers["trees"], layers["boundary"].geometry.iloc[0]
    # Water beside the park counts too, because the canal and the Spree run along its edge
    water = pd.concat([layers["water"].geometry, layers["context_water"].geometry]).union_all()
    vegetation = layers["vegetation"]
    woodland = vegetation[vegetation["cover"] == "woodland"].union_all()
    trees = trees.assign(
        plain=[species_of(name) for name in trees["species"]],
        near_water=trees.distance(water) <= cfg["water_m"],
        in_woodland=trees.intersects(woodland),
    )
    stats = summary(trees, cfg)
    cells = areas(trees, park, cfg["cell_m2"], cfg["least_trees"])
    leading = cells["genus_1"].value_counts()
    stats |= {
        "cells": {
            "count": len(cells),
            "leading": {g: int(n) for g, n in leading.items()},
            "middle_species": int(cells["species"].median()),
        },
        "least_trees": cfg["least_trees"],
    }
    to_geojson(cells, web / "tree_kind_areas.json", web_crs)
    (web / "tree_kinds.json").write_text(
        json.dumps(stats, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return stats
