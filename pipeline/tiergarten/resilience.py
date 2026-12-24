"""How well the registered trees are likely to cope with drought, judged by their species.

Every species gets the drought tolerance score published by Niinemets and Valladares (2006).
The score describes a species in general. Nobody examined these trees, their soil or their water,
so the result is an estimate that shows patterns, not the health of a tree.
"""

import json
import math
import re
from pathlib import Path
from urllib.request import urlopen

import geopandas as gpd
import pandas as pd
from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry

from .export import to_geojson

FILE = "drought_scores.csv"
CLASSES = ("low", "medium", "high")
# Names in the register that the score table spells differently
SYNONYMS = {
    "Aesculus octandra": "Aesculus flava",
    "Gymnocladus dioicus": "Gymnocladus dioica",
    "Sophora japonica": "Styphnolobium japonicum",
}
# Hybrids have no score of their own. They get a class only if both parents share it
PARENTS = {
    "Aesculus carnea": ("Aesculus hippocastanum", "Aesculus pavia"),
    "Platanus acerifolia": ("Platanus occidentalis", "Platanus orientalis"),
    "Platanus hispanica": ("Platanus occidentalis", "Platanus orientalis"),
    "Populus canadensis": ("Populus deltoides", "Populus nigra"),
    "Populus canescens": ("Populus alba", "Populus tremula"),
    "Tilia intermedia": ("Tilia cordata", "Tilia platyphyllos"),
}
# Families that hold more than one of the park's frequent genera; the
# others can't reach the guideline
FAMILIES = {
    "Quercus": "Fagaceae",
    "Fagus": "Fagaceae",
    "Castanea": "Fagaceae",
    "Acer": "Sapindaceae",
    "Aesculus": "Sapindaceae",
    "Koelreuteria": "Sapindaceae",
    "Carpinus": "Betulaceae",
    "Alnus": "Betulaceae",
    "Betula": "Betulaceae",
    "Corylus": "Betulaceae",
}


def download(cfg: dict, folder: Path, force: bool) -> None:
    """Download the table of drought scores."""
    target = folder / FILE
    if target.exists() and not force:
        return
    folder.mkdir(parents=True, exist_ok=True)
    with urlopen(cfg["url"], timeout=60) as response:
        target.write_bytes(response.read())


def read_scores(path: Path) -> dict[str, float]:
    """Read the drought score of each species."""
    table = pd.read_csv(path, sep="§", encoding="latin-1", engine="python")
    return dict(zip(table.iloc[:, 1].str.strip(), table["Tdrought_mean"].astype(float)))


def plain_species(name: str) -> str | None:
    """'Acer platanoides 'Schwedleri'' -> 'Acer platanoides'. None if only the genus is known."""
    words = [w for w in re.sub(r"\(R\)|'.*", "", name).split() if w != "x"]
    if len(words) < 2 or words[1] in ("spec.", "Hybride", "Resista"):
        return None
    plain = f"{words[0]} {words[1].lower()}"
    return SYNONYMS.get(plain, plain)


def drought_class(score: float, limits: list[float]) -> str:
    """Return the class of a score."""
    return CLASSES[sum(score >= limit for limit in limits)]


def rate(name: str, scores: dict[str, float], limits: list[float]) -> dict:
    """Return the class of one register name and what it rests on, or nothing if unknown."""
    species = plain_species(name)
    if species in scores:
        return {
            "class": drought_class(scores[species], limits),
            "score": round(scores[species], 2),
        }
    parents = PARENTS.get(species, ())
    classes = {drought_class(scores[p], limits) for p in parents if p in scores}
    if len(classes) == 1 and all(p in scores for p in parents):
        return {"class": classes.pop(), "parents": " and ".join(parents)}
    return {}


def percent(part: float, whole: float) -> float:
    """Return a share in percent."""
    return round(100 * part / whole, 1)


def hexagons(
    bounds: tuple[float, float, float, float], area_m2: float, crs: str
) -> gpd.GeoDataFrame:
    """Cover the bounds with a honeycomb. Every point lies in a cell or on a shared edge."""
    west, south, east, north = bounds
    side = math.sqrt(2 * area_m2 / (3 * math.sqrt(3)))
    across, up = math.sqrt(3) * side, 1.5 * side
    cells = []
    for row in range(int((north - south) / up) + 2):
        for column in range(-1, int((east - west) / across) + 2):
            x, y = west + (column + (row % 2) / 2) * across, south + row * up
            cells.append(
                Polygon(
                    [
                        (x + side * math.sin(a), y + side * math.cos(a))
                        for a in (math.radians(60 * k) for k in range(6))
                    ]
                )
            )
    return gpd.GeoDataFrame(geometry=cells, crs=crs)


def areas(
    trees: gpd.GeoDataFrame, park: BaseGeometry, cell_m2: float, least: int
) -> gpd.GeoDataFrame:
    """Shares per cell, only where enough rated trees stand to speak of a share."""
    cells = hexagons(trees.total_bounds, cell_m2, trees.crs)
    # A tree exactly on a shared edge touches two cells and counts in the first
    placed = trees.sjoin(cells, predicate="intersects").drop_duplicates("tree_id")
    rows = []
    for cell, group in placed.groupby("index_right"):
        rated = group[group["class"].notna()]
        shape = cells.geometry[cell].intersection(park)
        if len(rated) < least or shape.is_empty:
            continue
        kinds = group["plain"].value_counts()
        years = group["planted"].dropna()
        row = {
            "trees": len(group),
            "rated": len(rated),
            "low_percent": round(100 * (rated["class"] == "low").mean()),
            "kind": kinds.index[0],
            "kind_percent": round(100 * kinds.iloc[0] / len(group)),
        }
        if len(years):
            row["planted_median"] = int(years.median())
        rows.append(row | {"geometry": shape})
    return gpd.GeoDataFrame(rows, crs=trees.crs)


def summary(
    trees: gpd.GeoDataFrame, ratings: dict[str, dict], cfg: dict, scores: dict[str, float]
) -> dict:
    """Return the figures on drought tolerance, kinds and planting years."""
    total = len(trees)
    known = trees["planted"].notna()
    decade = (trees["planted"] // 10 * 10).clip(lower=cfg["first_decade"])
    by_decade = pd.crosstab(decade[known], trees["class"].fillna("none")[known])
    kinds = trees["plain"].value_counts()
    families = trees["genus"].map(FAMILIES).value_counts()
    start, end = cfg["postwar"]
    low = trees["class"] == "low"
    exact = trees["plain"].map(scores)
    return {
        "trees": total,
        "classes": {
            key: int(n) for key, n in trees["class"].fillna("none").value_counts().items()
        },
        "limits": cfg["limits"],
        # The same count with the lower limit moved: shows how much
        # hangs on where the line is drawn
        "low_if_limit": [
            {"limit": limit, "percent": percent((exact < limit).sum(), total)}
            for limit in cfg["compare_limits"]
        ],
        "kinds": [
            {
                "species": k,
                "trees": int(n),
                "percent": percent(n, total),
                **ratings_of(k, trees, ratings),
            }
            for k, n in kinds.head(cfg["list_kinds"]).items()
        ],
        "low_kinds": [
            {"species": k, "percent": percent(n, low.sum())}
            for k, n in trees["plain"][low].value_counts().head(4).items()
        ],
        "largest": {
            "species": {"name": kinds.index[0], "percent": percent(kinds.iloc[0], total)},
            "genus": {
                "name": (g := trees["genus"].value_counts()).index[0],
                "percent": percent(g.iloc[0], total),
            },
            "family": {"name": families.index[0], "percent": percent(families.iloc[0], total)},
        },
        "decades": [
            {"from": int(d), **{c: int(by_decade.loc[d].get(c, 0)) for c in (*CLASSES, "none")}}
            for d in by_decade.index
        ],
        "postwar": {
            "from": start,
            "to": end,
            "percent": percent(trees["planted"].between(start, end).sum(), known.sum()),
            "low_percent": percent(
                trees["planted"][low].between(start, end).sum(), (low & known).sum()
            ),
        },
        "before_1945": int((trees["planted"] < 1945).sum()),
        "cell_m2": cfg["cell_m2"],
        "least_trees": cfg["least_trees"],
        "ratings": ratings,
    }


def ratings_of(plain: str, trees: gpd.GeoDataFrame, ratings: dict[str, dict]) -> dict:
    """Return the rating of a species through any of its register names."""
    return ratings[trees.loc[trees["plain"] == plain, "species"].iloc[0]]


def build(
    cfg: dict, trees: gpd.GeoDataFrame, park: BaseGeometry, raw: Path, web: Path, web_crs: str
) -> dict:
    """Rate the trees and write figures, classes and areas."""
    scores = read_scores(raw / FILE)
    ratings = {
        name: rate(name, scores, cfg["limits"]) for name in sorted(trees["species"].unique())
    }
    trees = trees.assign(
        plain=[plain_species(name) or name for name in trees["species"]],
        **{"class": [ratings[name].get("class") for name in trees["species"]]},
    )
    cells = areas(trees, park, cfg["cell_m2"], cfg["least_trees"])
    stats = summary(trees, ratings, cfg, scores)
    stats["cells"] = {"count": len(cells), "half_low": int((cells["low_percent"] >= 50).sum())}
    to_geojson(cells, web / "resilience_areas.json", web_crs)
    (web / "resilience.json").write_text(
        json.dumps(stats, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return stats
