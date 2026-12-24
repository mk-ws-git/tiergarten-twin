"""Run the pipeline: tiergarten fetch | build | all, or one step, such as tiergarten runoff."""

import argparse
import json
import shutil
from collections.abc import Callable

import geopandas as gpd
from shapely.geometry import box

from . import (
    access,
    aerial,
    benefits,
    berlin,
    buildings,
    busstops,
    canopy,
    check,
    climate,
    drought,
    export,
    flowerbeds,
    habitats,
    history,
    kinds,
    lamps,
    overture,
    phenology,
    photos,
    places,
    process,
    railway,
    resilience,
    risk,
    runoff,
    scene,
    sentinel,
    settings,
    sightings,
    since1953,
    terrain,
    walks,
    wildlife,
)


def fetch(cfg: dict, force: bool) -> None:
    """Download all sources that are not there yet."""
    bbox = cfg["area"]["bbox"]
    print("Downloading")
    overture.download(cfg["overture"], bbox, settings.RAW / "overture", force)
    sentinel.download(cfg["sentinel2"], bbox, settings.RAW / "sentinel2", force)
    berlin.download_features(cfg["berlin"], settings.RAW / "berlin", force)
    berlin.download_terrain(cfg["terrain"], settings.RAW / "terrain", force)
    canopy.download(
        cfg["vegetation_height"], cfg["berlin"]["window"], settings.RAW / "canopy", force
    )
    buildings.download(cfg["buildings"], settings.RAW / "buildings", force)
    buildings.download_roof_photo(
        cfg["buildings"]["roof_photo"], cfg["aerial"], settings.RAW / "buildings", force
    )
    aerial.download(cfg["aerial"], settings.RAW / "aerial", force)
    climate.fetch(cfg, force)
    fetch_runoff(cfg, force)
    fetch_habitats(cfg, force)
    benefits.fetch(cfg, force)
    railway.download(cfg["railway"], settings.RAW / "railway", force)
    history.download(history.load(), settings.RAW / "history", force)
    photos.download(photos.load(), settings.RAW / "photos", force)
    resilience.download(cfg["resilience"], settings.RAW / "resilience", force)
    lamps.download(cfg, force)


def fetch_runoff(cfg: dict, force: bool) -> None:
    """Download what the rain model needs."""
    berlin.download_terrain(cfg["terrain"], settings.RAW / "terrain", force)
    berlin.download_features(
        cfg["berlin"] | {"layers": cfg["runoff"]["layers"]}, settings.RAW / "runoff", force
    )
    canopy.download(
        cfg["runoff"]["official"],
        cfg["berlin"]["window"],
        settings.RAW / "runoff",
        force,
        "official rain map",
        "official_depth.tif",
    )


def run_climate(cfg: dict, force: bool = False) -> None:
    """Redo shade and heat."""
    climate.fetch(cfg, force)
    climate.update(cfg)


def run_runoff(cfg: dict, force: bool = False) -> None:
    """Redo the rain model."""
    fetch_runoff(cfg, force)
    package = settings.PROCESSED / "tiergarten.gpkg"
    park, water, houses = (
        gpd.read_file(package, layer=name)
        for name in ("boundary", "context_water", "context_buildings")
    )
    runoff.build(
        settings.RAW,
        cfg["terrain"],
        cfg["runoff"],
        cfg["berlin"]["window"],
        park.geometry.iloc[0],
        water,
        houses,
        settings.WEB_DATA,
    )


def run_access(cfg: dict, force: bool = False) -> None:
    """Redo the network of ways."""
    access.fetch(cfg, force)
    access.update(cfg)


def run_walks(cfg: dict, force: bool = False) -> None:
    """Redo the ways from the stops into the park."""
    access.fetch(cfg, force)
    walks.run(cfg)


def run_resilience(cfg: dict, force: bool = False) -> None:
    """Redo the drought tolerance of the trees."""
    resilience.download(cfg["resilience"], settings.RAW / "resilience", force)
    package = settings.PROCESSED / "tiergarten.gpkg"
    trees, park = (gpd.read_file(package, layer=name) for name in ("trees", "boundary"))
    stats = resilience.build(
        cfg["resilience"],
        trees,
        park.geometry.iloc[0],
        settings.RAW / "resilience",
        settings.WEB_DATA,
        cfg["area"]["web_crs"],
    )
    print(
        json.dumps(
            {k: v for k, v in stats.items() if k != "ratings"}, indent=2, ensure_ascii=False
        )
    )


def run_kinds(cfg: dict, force: bool = False) -> None:
    """Redo the genera and species of the trees."""
    package = settings.PROCESSED / "tiergarten.gpkg"
    layers = {
        name: gpd.read_file(package, layer=name)
        for name in ("trees", "boundary", "water", "context_water", "vegetation")
    }
    stats = kinds.build(cfg["kinds"], layers, settings.WEB_DATA, cfg["area"]["web_crs"])
    print(
        json.dumps(
            {k: v for k, v in stats.items() if k not in ("genera", "names")},
            indent=2,
            ensure_ascii=False,
        )
    )


def fetch_habitats(cfg: dict, force: bool) -> None:
    """Download the city's habitat map."""
    berlin.download_features(cfg["berlin"] | cfg["habitats"], settings.RAW / "habitats", force)


def run_habitats(cfg: dict, force: bool = False) -> None:
    """Redo the connections between habitats."""
    fetch_habitats(cfg, force)
    package = settings.PROCESSED / "tiergarten.gpkg"
    park, roads = (gpd.read_file(package, layer=name) for name in ("boundary", "context_roads"))
    stats = habitats.build(
        settings.RAW,
        cfg["habitats"],
        cfg["area"]["work_crs"],
        cfg["area"]["web_crs"],
        park.geometry.iloc[0],
        roads,
        settings.WEB_DATA,
    )
    print(json.dumps(stats, indent=1, ensure_ascii=False))


def run_benefits(cfg: dict, force: bool = False) -> None:
    """Redo carbon and cooling."""
    benefits.fetch(cfg, force)
    benefits.build(cfg)


def run_flowerbeds(cfg: dict, force: bool = False) -> None:
    """Redo the planted beds."""
    flowerbeds.fetch(cfg, force)
    flowerbeds.build(cfg)


def run_busstops(cfg: dict, force: bool = False) -> None:
    """Redo the bus stops."""
    overture.download(
        cfg["overture"] | {"layers": busstops.NEEDS},
        cfg["area"]["bbox"],
        settings.RAW / "overture",
        force,
    )
    print(busstops.build(cfg))


def run_railway(cfg: dict, force: bool = False) -> None:
    """Redo the Stadtbahn."""
    railway.download(cfg["railway"], settings.RAW / "railway", force)
    print(json.dumps(railway.build(cfg)))


def run_history(cfg: dict, force: bool = False) -> None:
    """Redo the old maps and aerial photos."""
    maps, raw = history.load(), settings.RAW / "history"
    history.download(maps, raw, force)
    history.build(maps, raw, settings.WEB_DATA)


def run_sightings(cfg: dict, force: bool = False) -> None:
    """Needs the park outline from the GeoPackage, so it also downloads here."""
    park = gpd.read_file(settings.PROCESSED / "tiergarten.gpkg", layer="boundary")
    box = tuple(park.to_crs(cfg["area"]["web_crs"]).total_bounds)
    sightings.download(cfg["sightings"], box, settings.RAW / "sightings", force)
    sightings.download_unconfirmed(cfg["sightings"], box, settings.RAW / "sightings", force)
    sightings.download_portraits(cfg["sightings"], box, settings.RAW / "sightings", force)
    stats = sightings.build(
        cfg["sightings"],
        park.geometry.iloc[0],
        cfg["area"]["work_crs"],
        settings.RAW / "sightings",
        settings.WEB_DATA,
    )
    print(json.dumps(stats, indent=1, ensure_ascii=False))


def run_wildlife(cfg: dict, force: bool = False) -> None:
    """Needs the results of the habitat and the sightings step."""
    raw = settings.RAW / "sightings"
    phenology.download(
        cfg["phenology"], cfg["sightings"]["inaturalist_url"], settings.WEB_DATA, raw, force
    )
    seasons = phenology.build(cfg["phenology"], raw, settings.WEB_DATA)
    water = gpd.read_file(settings.PROCESSED / "tiergarten.gpkg", layer="context_water")
    found = wildlife.build(cfg["wildlife"], cfg["area"]["work_crs"], raw, water, settings.WEB_DATA)
    print(json.dumps({"seasons": seasons, "wildlife": found}, indent=1, ensure_ascii=False))


def run_since1953(cfg: dict, force: bool = False) -> None:
    """Redo the comparison of today's trees with 1953."""
    since1953.run(cfg)


# What each step makes and how. They work from the GeoPackage of the last build, so each
# can be redone alone. A full build runs all but the first, in this order: later steps
# read what earlier ones wrote.
STEPS: dict[str, tuple[str, Callable[[dict, bool], object]]] = {
    "climate": ("shade and heat", run_climate),
    "runoff": ("the rain layer", run_runoff),
    "access": ("walking and benches", run_access),
    "walks": ("ways from the stops into the park", run_walks),
    "resilience": ("drought tolerance of the trees", run_resilience),
    "kinds": ("genera and species of the trees", run_kinds),
    "habitats": ("habitat connections", run_habitats),
    "benefits": ("carbon and cooling", run_benefits),
    "flowerbeds": ("the planted beds", run_flowerbeds),
    "busstops": ("the bus stops", run_busstops),
    "lamps": ("street and park lamps", lamps.run),
    "railway": ("the Stadtbahn viaduct and its tracks", run_railway),
    "history": ("old maps and aerial photos", run_history),
    "photos": ("old photographs and where they were taken", photos.run),
    "drought": ("greenness by summer", drought.run),
    "risk": ("where losing trees would matter most", risk.run),
    "since1953": ("today's trees on open ground of 1953", run_since1953),
    "sightings": ("plants and animals from iNaturalist", run_sightings),
    "wildlife": ("species by habitat and by season", run_wildlife),
    "places": ("trees, history and heat of each pond and garden", places.run),
}


def build(cfg: dict) -> None:
    """Process, check and export everything from the downloaded files."""
    crs = cfg["area"]["work_crs"]
    folder = settings.RAW / "overture" / cfg["overture"]["release"]
    raw = {
        name: process.read_raw(folder / f"{name}.parquet", crs)
        for name in cfg["overture"]["layers"]
    }
    for name in cfg["berlin"]["layers"]:
        official = gpd.read_file(settings.RAW / "berlin" / f"{name}.geojson")
        # GeoJSON readers assume lon/lat; the service was asked for EPSG:25833
        raw[name] = official.set_crs(crs, allow_override=True)
    window = gpd.GeoSeries([box(*cfg["area"]["bbox"])], crs="EPSG:4326").to_crs(crs).iloc[0]
    layers = process.build_layers(
        raw, cfg["overture"]["boundary_osm_id"], window, cfg["berlin"]["park_name"]
    )
    problems = check.check_layers(layers, process.land_cover(layers))
    if problems:
        raise SystemExit("Data check failed:\n- " + "\n- ".join(problems))
    park = layers["boundary"].geometry.iloc[0]
    stats = process.summary(layers)
    settings.PROCESSED.mkdir(parents=True, exist_ok=True)
    stats["terrain"], terrain_meta = terrain.build(
        settings.RAW / "terrain",
        cfg["terrain"],
        park,
        cfg["area"]["bbox"],
        settings.PROCESSED,
        settings.WEB_DATA,
    )
    stats["canopy"], canopy_meta = canopy.build(
        settings.RAW / "canopy",
        cfg["vegetation_height"],
        park,
        layers["register_gaps"],
        settings.WEB_DATA,
    )
    origin = tuple(cfg["scene"]["origin"])
    stats["buildings"] = buildings.build(
        settings.RAW / "buildings",
        settings.RAW / "canopy" / canopy.WIDE,
        cfg["buildings"],
        park,
        origin,
        settings.WEB_DATA,
    )
    stats["scene"] = scene.build(
        settings.RAW / "canopy",
        park,
        layers["register_gaps"],
        layers["trees"],
        origin,
        cfg["scene"],
        settings.WEB_DATA,
    )
    aerial_meta = {"aerial": aerial.pictures(cfg["aerial"])}
    for picture in aerial_meta["aerial"]:
        shutil.copy(settings.RAW / "aerial" / picture["file"], settings.WEB_DATA)
    stats["climate"], climate_meta = climate.build(cfg, layers)
    export.export(
        layers,
        stats,
        terrain_meta | canopy_meta | aerial_meta | climate_meta,
        cfg,
        settings.RAW,
        settings.PROCESSED,
        settings.WEB_DATA,
    )
    for name, (_, run) in STEPS.items():
        if name != "climate":  # done above, before the export
            print(f"Step: {name}")
            run(cfg, False)
    print("Layers:", {name: len(gdf) for name, gdf in layers.items()})
    print(json.dumps(stats, indent=2, ensure_ascii=False))


def main() -> None:
    """Run the step named on the command line."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "step",
        choices=["fetch", "build", "all", *STEPS],
        help="redo only one part: "
        + ", ".join(f"{step} for {what}" for step, (what, _) in STEPS.items()),
    )
    parser.add_argument("--force", action="store_true", help="download again")
    args = parser.parse_args()
    cfg = settings.load()
    if args.step in STEPS:
        STEPS[args.step][1](cfg, args.force)
        return
    if args.step in ("fetch", "all"):
        fetch(cfg, args.force)
    if args.step in ("build", "all"):
        build(cfg)


if __name__ == "__main__":
    main()
