"""Step 4 - write a GeoPackage for QGIS and compact files for the browser."""

import json
import shutil
from datetime import date
from pathlib import Path

import geopandas as gpd
import rasterio
from rasterio.warp import transform_bounds

from . import climate


def to_geojson(gdf: gpd.GeoDataFrame, path: Path, web_crs: str) -> None:
    """Write a layer in longitude and latitude, without empty values."""
    web = gdf.to_crs(web_crs)
    # 6 decimals is about 10 cm: finer than the data, and it halves the file size
    web["geometry"] = web.geometry.set_precision(1e-6, mode="pointwise")
    collection = json.loads(web.to_json(drop_id=True))
    collection.pop("crs", None)
    for feature in collection["features"]:
        feature["properties"] = {k: v for k, v in feature["properties"].items() if v is not None}
    path.write_text(
        json.dumps(collection, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )


def export(
    layers: dict[str, gpd.GeoDataFrame],
    stats: dict,
    raster_meta: dict,
    cfg: dict,
    raw_dir: Path,
    processed: Path,
    web: Path,
) -> None:
    """Write all layers for QGIS and for the browser, with their sources."""
    processed.mkdir(parents=True, exist_ok=True)
    web.mkdir(parents=True, exist_ok=True)
    package = processed / "tiergarten.gpkg"
    package.unlink(missing_ok=True)
    for name, gdf in layers.items():
        gdf.to_file(package, layer=name, driver="GPKG")
        # The lamps have a file of their own, see lamps.py
        to_geojson(
            gdf[gdf["kind"] != "Lamp"] if name == "furniture" else gdf,
            web / f"{name}.json",
            cfg["area"]["web_crs"],
        )

    with rasterio.open(raw_dir / "sentinel2" / "true_colour.tif") as src:
        west, south, east, north = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
        with rasterio.open(
            web / "sentinel2.png",
            "w",
            driver="PNG",
            width=src.width,
            height=src.height,
            count=3,
            dtype="uint8",
        ) as dst:
            dst.write(src.read())
    (web / "sentinel2.png.aux.xml").unlink(missing_ok=True)
    scene = json.loads((raw_dir / "sentinel2" / "true_colour.json").read_text())

    meta = {
        "built": date.today().isoformat(),
        "stats": stats,
        "bbox": cfg["area"]["bbox"],
        "rasters": raster_meta,
        "trees_revised": str(cfg["berlin"]["trees_revised"]),
        "satellite": {
            "id": scene["id"],
            "date": scene["datetime"][:10],
            "corners": [[west, north], [east, north], [east, south], [west, south]],
        },
        "sources": [
            {
                "name": "Berlin tree register",
                "release": f"revised {cfg['berlin']['trees_revised']}",
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"] + ", Baumbestand Berlin",
            },
            {
                "name": "Berlin terrain model",
                "release": f"revised {cfg['terrain']['revised']}",
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"] + ", ATKIS DGM",
            },
            {
                "name": "Berlin vegetation heights",
                "release": f"flown {cfg['vegetation_height']['flown']}",
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"]
                + ", Vegetationshöhen 2020 (Umweltatlas)",
            },
            {
                "name": "Berlin 3D buildings (LoD2)",
                "release": f"revised {cfg['buildings']['revised']}",
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"] + ", 3D-Gebäudemodelle LoD2",
            },
            {
                "name": "Berlin aerial photo",
                "release": cfg["aerial"]["taken"],
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"] + ", TrueDOP20RGB 2025",
            },
            {
                "name": "Berlin public lighting",
                "release": f"downloaded {cfg['lamps']['downloaded']}",
                "licence": cfg["berlin"]["licence"],
                "attribution": cfg["berlin"]["attribution"] + ", Öffentliche Beleuchtung",
            },
            *climate.sources(cfg),
            {
                "name": "OpenStreetMap via Overture Maps",
                "release": f"release {cfg['overture']['release']}",
                "licence": cfg["overture"]["licence"],
                "attribution": cfg["overture"]["attribution"],
            },
            {
                "name": "Sentinel-2 L2A",
                "release": f"scene {scene['id']}",
                "licence": "Copernicus open licence",
                "attribution": cfg["sentinel2"]["attribution"],
            },
        ],
    }
    text = json.dumps(meta, ensure_ascii=False, indent=2)
    (web / "meta.json").write_text(text, encoding="utf-8")
    shutil.copy(web / "meta.json", processed / "meta.json")
