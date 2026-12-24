"""Carbon stored in the registered trees, and the heat their leaves take up. Both are estimates.

The register gives trunk circumference and height, sometimes crown width. Published formulas turn
these into dry wood; the crown turns into a range of evaporated water. Nothing is filled in where
trunk or height is missing.
"""

import json
from collections.abc import Iterable
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import yaml
from numpy.typing import ArrayLike
from shapely.geometry.base import BaseGeometry

from . import berlin, settings


def load() -> dict:
    """Read the settings and formulas for carbon and cooling."""
    return yaml.safe_load(
        (settings.ROOT / "pipeline" / "benefits.yaml").read_text(encoding="utf-8")
    )


def dry_mass(d: ArrayLike, h: ArrayLike, formula: dict, stump_share: float) -> np.ndarray:
    """Kilograms above ground for trunks of d cm and trees of h m."""
    d, h = np.asarray(d, float), np.asarray(h, float)
    parts = [(a, b, c, e, stump_share * h) for a, b, c, e in formula["stump"]]
    parts += [(a, b, c, e, h) for a, b, c, e in formula["tree"]]
    # A thin trunk can push a part below zero, which no tree has
    return sum(np.maximum(0, a + b * d**c * x**e) for a, b, c, e, x in parts)


def carbon(trees: pd.DataFrame, cfg: dict) -> pd.DataFrame:
    """Carbon in kg per tree.

    `kept` holds thick trunks at the thickest one weighed for the formula, `stretched` does not.
    """
    d, h = trees["trunk_cm"] / np.pi, trees["height_m"]
    out = pd.DataFrame(np.nan, trees.index, ["kept", "stretched"])
    out["thicker"] = False
    for genus, rows in trees.groupby("genus").groups.items():
        conifer = genus in cfg["conifers"]
        formula = cfg["formulas"][cfg["own_formula"].get(genus, "pine" if conifer else "beech")]
        density = (
            formula["density"]
            if genus in cfg["own_formula"]
            else cfg["densities"].get(
                genus, cfg["other_conifer" if conifer else "other_broadleaf"]
            )
        )
        factor = cfg["carbon_share"] * density / formula["density"]
        limit = formula["thickest_cm"]
        out.loc[rows, "kept"] = factor * dry_mass(
            d[rows].clip(upper=limit), h[rows], formula, cfg["stump_share"]
        )
        out.loc[rows, "stretched"] = factor * dry_mass(
            d[rows], h[rows], formula, cfg["stump_share"]
        )
        out.loc[rows, "thicker"] = d[rows] > limit
    return out


def crowns(trees: pd.DataFrame, widest: float) -> tuple[pd.Series, dict]:
    """Return recorded crown widths, and for the rest the usual width for the trunk."""
    both = trees.dropna(subset=["trunk_cm", "crown_m"])
    slope, start = np.polyfit(np.log(both["trunk_cm"]), np.log(both["crown_m"]), 1)
    guess = np.exp(start) * trees["trunk_cm"] ** slope
    low, high = np.percentile(both["crown_m"] / guess[both.index], [10, 90])
    fit = {
        "trees": len(both),
        "low_percent": round(100 * (low - 1)),
        "high_percent": round(100 * (high - 1)),
    }
    return trees["crown_m"].fillna(guess.clip(upper=widest)), fit


def share_of_top(values: pd.Series, percent: float) -> float:
    """Return the percentage of a sum that its largest values hold."""
    ordered = values.dropna().sort_values(ascending=False)
    return 100 * ordered.head(round(len(ordered) * percent / 100)).sum() / ordered.sum()


def classes(values: pd.Series, cfg: dict, unit: str, scale: float = 1) -> list[dict]:
    """Count the values in each class, with a label for the legend."""
    limits, known = cfg["classes"], values.dropna()
    show = [f"{v * scale:g}" for v in limits]
    labels = [
        f"Under {show[1]}{unit}",
        *(f"{a} to {b}{unit}" for a, b in zip(show[1:-1], show[2:])),
        f"{show[-1]}{unit} or more",
    ]
    count = np.bincount(np.searchsorted(limits, known, side="right") - 1, minlength=len(limits))
    return [
        {"from": f, "label": label, "colour": colour, "trees": int(n)}
        for f, label, colour, n in zip(limits, labels, cfg["colours"], count)
    ]


def water_balance(file: Path, park: BaseGeometry, days: int) -> dict:
    """Return what the city's own model says evaporates in the park, averaged over its blocks."""
    blocks = gpd.read_file(file).set_crs(park.crs, allow_override=True).clip(park)
    # Slivers of the surrounding streets are not the park
    blocks = blocks[(blocks.area > 5000)]
    return {
        "evaporates_mm_year": round(float(np.average(blocks["evapor"], weights=blocks.area))),
        "possible_mm_day": round(
            float(np.average(blocks["epot_s"], weights=blocks.area)) / days, 1
        ),
    }


def fetch(cfg: dict, force: bool = False) -> None:
    """Download the city's water balance."""
    berlin.download_features(
        cfg["berlin"] | {"layers": load()["cooling"]["layers"]}, settings.RAW / "benefits", force
    )


def build(cfg: dict) -> dict:
    """Needs the GeoPackage and meta.json of a build.

    The lists follow the order of web/public/data/trees.json.
    """
    ours, package = load(), settings.PROCESSED / "tiergarten.gpkg"
    trees, park = gpd.read_file(package, layer="trees"), gpd.read_file(package, layer="boundary")
    meta = json.loads((settings.WEB_DATA / "meta.json").read_text(encoding="utf-8"))
    how, cool = ours["carbon"], ours["cooling"]

    kg = carbon(trees, how)
    known = kg["kept"].notna()
    d = trees["trunk_cm"] / np.pi
    a, b = how["second_formula"]
    second = (
        how["carbon_share"]
        * np.exp(a + b * np.log(d.clip(upper=how["formulas"]["beech"]["thickest_cm"])))[
            known
        ].sum()
    )
    middle = kg["kept"].sum()
    genus = kg["kept"].groupby(trees["genus"]).sum().sort_values(ascending=False)

    crown, fit = crowns(trees, cool["widest_crown_m"])
    area = np.pi / 4 * crown**2
    canopy_m2 = meta["stats"]["canopy"]["canopy_percent"] / 100 * park.area.iloc[0]
    litres = [canopy_m2 * rate for rate in cool["litres_per_m2"]]

    stats = {
        "carbon": {
            "trees": int(known.sum()),
            "without": int((~known).sum()),
            "tonnes": round(middle / 1000),
            "least_tonnes": round(how["open_grown"] * middle / 1000),
            "most_tonnes": round(kg["stretched"].sum() / 1000),
            "second_tonnes": round(second / 1000),
            "thick_trunks": int((kg["thicker"] & known).sum()),
            "thickest_tenth_percent": round(share_of_top(kg["kept"], 10)),
            "young": {
                "since": 1995,
                "trees_percent": round(100 * float((trees["planted"][known] >= 1995).mean())),
                "carbon_percent": round(
                    100 * kg["kept"][trees["planted"] >= 1995].sum() / middle, 1
                ),
            },
            "genera": [
                {
                    "genus": g,
                    "percent": round(100 * v / middle),
                    "trees_percent": round(100 * float((trees["genus"][known] == g).mean())),
                }
                for g, v in genus.head(4).items()
            ],
            "classes": classes(kg["kept"], how, " t", 0.001),
            "open_grown": how["open_grown"],
            "co2_per_carbon": how["co2_per_carbon"],
        },
        "cooling": {
            "canopy_ha": round(canopy_m2 / 1e4),
            "litres_per_m2": cool["litres_per_m2"],
            "kwh_per_litre": cool["kwh_per_litre"],
            "m3_day": [round(v / 1000) for v in litres],
            "mwh_day": [round(v * cool["kwh_per_litre"] / 1000) for v in litres],
            "crown_fit": fit,
            "crowns_ha": round(float(area.sum()) / 1e4),
            "classes": classes(area, cool, " m²"),
            "official": water_balance(
                settings.RAW / "benefits" / "water_balance.geojson", park, cool["summer_days"]
            ),
        },
    }

    def whole(values: Iterable[float]) -> list[int | None]:
        return [None if np.isnan(v) else round(v) for v in values]

    result = {
        "stats": stats,
        "first_tree": trees["tree_id"].iloc[0],
        "last_tree": trees["tree_id"].iloc[-1],
        "carbon_kg": whole(kg["kept"]),
        "stretched_kg": whole(kg["stretched"]),
        "crown_m": [None if np.isnan(v) else round(v, 1) for v in crown],
    }
    (settings.WEB_DATA / "tree_benefits.json").write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    return stats
