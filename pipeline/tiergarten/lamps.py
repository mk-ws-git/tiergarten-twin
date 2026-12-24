"""Street and park lamps from the city's register, and from OpenStreetMap where it has none.

Position, type and direction are recorded. No dataset gives a height, so every lamp gets a usual
one for its type and place.
"""

import json
from pathlib import Path

import geopandas as gpd
import pandas as pd

from . import berlin, export, settings

WORKS = ("In Betrieb", "Sanierung (in Betrieb)")  # register states of a lamp that burns
GONE = "zeitw. Demontiert"


def english(state: str) -> str:
    """Say in English whether a lamp is in use."""
    return "In use" if state.startswith(WORKS) else "Out of use"


def register(raw: gpd.GeoDataFrame, cfg: dict) -> gpd.GeoDataFrame:
    """Return the lamps of the register that stand on a post in the open, with our names."""
    types = raw["symbolnr"].map(cfg["types"])
    posts = raw[
        types.notna()
        & (raw["status"] != GONE)
        & ~raw["strasse"].fillna("").str.startswith("Tunnel")
    ].copy()
    types = types[posts.index]
    lamps = gpd.GeoDataFrame(
        {
            "kind": types.str[1],
            "design": types.str[0],
            "turn": posts["rotation"].fillna(0).round().astype(int) % 360,
            "power": posts["betriebsart"].map({"Strom": "Electric", "Gas": "Gas"}),
            "state": posts["status"].map(english),
            "street": posts["strasse"],
            "number": posts["leuchtstelle"],
            "source": "Berlin lighting register",
        },
        geometry=posts.geometry.map(lambda g: g.geoms[0] if g.geom_type == "MultiPoint" else g),
        crs=raw.crs,
    )
    axis = cfg["axis"]
    lamps.loc[
        (lamps["street"] == axis["street"])
        & (lamps["design"] == "twin")
        & (lamps.geometry.x < axis["west_of"]),
        ["design", "kind"],
    ] = ["axis", axis["kind"]]
    return lamps.reset_index(drop=True)


def combine(lamps: gpd.GeoDataFrame, mapped: gpd.GeoDataFrame, apart_m: float) -> gpd.GeoDataFrame:
    """Add the lamps of OpenStreetMap that are no second drawing of one in the register."""
    near = gpd.sjoin_nearest(
        mapped[["osm_id", "geometry"]], lamps[["geometry"]], distance_col="metres"
    )
    alone = near[near["metres"] > apart_m].drop_duplicates("osm_id")
    extra = gpd.GeoDataFrame(
        {
            "kind": "Lamp, type not recorded",
            "design": "top",
            "turn": 0,
            "state": "In use",
            "source": "OpenStreetMap",
        },
        geometry=alone.geometry,
        crs=lamps.crs,
        index=alone.index,
    )
    return pd.concat([lamps, extra], ignore_index=True)


def heights(
    lamps: gpd.GeoDataFrame, roads: gpd.GeoDataFrame, usual: dict, street_m: float
) -> pd.Series:
    """Usual height in metres: [beside a path, beside a street]."""
    by_street = lamps.geometry.distance(roads.union_all()) <= street_m
    return pd.Series(
        [usual[design][int(street)] for design, street in zip(lamps["design"], by_street)],
        index=lamps.index,
    )


def download(cfg: dict, force: bool = False) -> None:
    """Download the city's lighting register."""
    berlin.download_features(
        cfg["berlin"] | {"layers": cfg["lamps"]["layers"]}, settings.RAW / "lamps", force
    )


def build(cfg: dict, raw_dir: Path = settings.RAW, web: Path = settings.WEB_DATA) -> dict:
    """Needs the GeoPackage from an earlier build."""
    crs, own = cfg["area"]["work_crs"], cfg["lamps"]
    furniture, roads = (
        gpd.read_file(settings.PROCESSED / "tiergarten.gpkg", layer=name)
        for name in ("furniture", "context_roads")
    )
    raw = gpd.read_file(raw_dir / "lamps" / "lamps.geojson").set_crs(crs, allow_override=True)
    lamps = combine(register(raw, own), furniture[furniture["kind"] == "Lamp"], own["apart_m"])
    streets = roads[roads["class"].isin(own["streets"])]
    lamps["height_m"] = heights(lamps, streets, own["heights_m"], own["street_m"])
    export.to_geojson(lamps, web / "lamps.json", cfg["area"]["web_crs"])
    return {
        "lamps": len(lamps),
        "designs": lamps["design"].value_counts().to_dict(),
        "sources": lamps["source"].value_counts().to_dict(),
        "states": lamps["state"].value_counts().to_dict(),
    }


def run(cfg: dict, force: bool = False) -> None:
    """Redo the lamps."""
    download(cfg, force)
    print(json.dumps(build(cfg), indent=1, ensure_ascii=False))
