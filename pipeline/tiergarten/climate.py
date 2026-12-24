"""Shade and heat together: one step that the full build runs, and that can also run alone."""

import json
import shutil

import geopandas as gpd

from . import canopy, heat, settings, shade


def fetch(cfg: dict, force: bool = False) -> None:
    """Download the vegetation heights and the heat data."""
    canopy.download(
        cfg["vegetation_height"], cfg["berlin"]["window"], settings.RAW / "canopy", force
    )
    heat.download(cfg["heat"], cfg["berlin"]["window"], settings.RAW / "heat", force)


def build(cfg: dict, layers: dict[str, gpd.GeoDataFrame]) -> tuple[dict, dict]:
    """Model shade and heat. Needs buildings_3d.json, so it runs after the buildings."""
    shade_stats, shade_meta, grids = shade.build(
        settings.RAW / "canopy",
        cfg["shade"],
        layers,
        tuple(cfg["scene"]["origin"]),
        settings.WEB_DATA,
    )
    heat_stats, heat_meta = heat.build(
        settings.RAW / "heat",
        cfg["heat"],
        layers["boundary"].geometry.iloc[0],
        layers["water"].union_all(),
        grids,
        settings.WEB_DATA,
    )
    return {"shade": shade_stats, "heat": heat_stats}, shade_meta | heat_meta


def sources(cfg: dict) -> list[dict]:
    """Name the sources of the heat layers with their licences."""
    return [
        {
            "name": "Berlin climate analysis 2022",
            "release": "modelled, published June 2024",
            "licence": cfg["berlin"]["licence"],
            "attribution": cfg["berlin"]["attribution"]
            + ", Klimaanalysekarten 2022 (Umweltatlas)",
        },
        {
            "name": "Landsat 8 thermal band",
            "release": f"{len(cfg['heat']['landsat']['scenes'])} clear summer days, 2018 to 2021",
            "licence": "public domain",
            "attribution": "Landsat 8 courtesy of the U.S. Geological Survey",
        },
    ]


def update(cfg: dict) -> None:
    """Refresh shade and heat in an existing build, without downloading everything else again."""
    package = settings.PROCESSED / "tiergarten.gpkg"
    layers = {
        name: gpd.read_file(package, layer=name)
        for name in ("boundary", "water", "paths", "furniture")
    }
    file = settings.WEB_DATA / "meta.json"
    meta = json.loads(file.read_text(encoding="utf-8"))
    meta["stats"]["climate"], corners = build(cfg, layers)
    meta["rasters"] |= corners
    ours = sources(cfg)
    kept = [s for s in meta["sources"] if s["name"] not in {o["name"] for o in ours}]
    place = next(i for i, s in enumerate(kept) if s["name"].startswith("OpenStreetMap"))
    meta["sources"] = kept[:place] + ours + kept[place:]
    file.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    shutil.copy(file, settings.PROCESSED / "meta.json")
    print(json.dumps(meta["stats"]["climate"], indent=2, ensure_ascii=False))
