"""The planted beds: outlines from three sources, plants from flowerbeds.yaml.

The outlines are facts, each with its source. The plants are documented for a garden or
illustrative, and every one carries that mark into the file, so that the map can tell the two
apart.
"""

import json
from pathlib import Path

import geopandas as gpd
import shapely
import yaml
from shapely.geometry import Point, Polygon
from shapely.geometry.base import BaseGeometry

from . import berlin, overture, process, settings
from .settings import ROOT, WEB_DATA

HABITS = {"perennial", "grass", "bulb", "evergreen", "rose", "shrub", "bedding"}
FORMS = {
    "rose",
    "iris",
    "spike",
    "daisy",
    "umbel",
    "grass",
    "tulip",
    "daffodil",
    "low",
    "mound",
    "pelargonium",
    "poppy",
    "allium",
    "candle",
    "leafy",
    "shrub",
}
BASIS = {
    "osm": "OpenStreetMap",
    "habitat": "Habitat map Berlin 2024",
    "trace": "Drawn from the aerial photo, summer 2025",
    "bushes": "Places of sightings",
}

BESIDE_M = 5  # the park's outline leaves out small islands, such as the lawn by the teahouse


def load() -> dict:
    """Read the list of gardens, beds and plants."""
    return yaml.safe_load((ROOT / "pipeline" / "flowerbeds.yaml").read_text(encoding="utf-8"))


def day(position: float) -> int:
    """5 is 1 May and 5.5 the middle of May, as a day of a year with 365 days.

    13 is the year's end.
    """
    starts = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366]
    month = int(position)
    if month >= 13:
        return 366
    return round(starts[month - 1] + (position - month) * (starts[month] - starts[month - 1]))


def entry(row: list | dict) -> dict:
    """[plant, share, source] or the long form."""
    return dict(zip(("plant", "share", "source"), row)) if isinstance(row, list) else row


def check(plan: dict) -> list[str]:
    """Mistakes in the hand-written file, so that none of them reaches the map."""
    problems = []
    for key, plant in plan["plants"].items():
        if plant["form"] not in FORMS or plant["habit"] not in HABITS:
            problems.append(f"{key}: unknown form or habit")
        if not plant["bloom"][0] <= plant["bloom"][1]:
            problems.append(f"{key}: flowers end before they begin")
    for garden in plan["gardens"]:
        for bed in garden["beds"]:
            for item in map(entry, bed["plants"]):
                if item["plant"] not in plan["plants"]:
                    problems.append(f"{garden['id']}: no plant {item['plant']}")
                elif (plan["plants"][item["plant"]]["habit"] == "bedding") and "from" not in item:
                    problems.append(
                        f"{garden['id']}: {item['plant']} is bedding, so it needs dates"
                    )
                if item.get("source") and item["source"] not in plan["sources"]:
                    problems.append(f"{garden['id']}: no source {item['source']}")
            for name in bed["outline"].get("trace", []) + bed["outline"].get("free", []):
                if name not in plan["traces"]:
                    problems.append(f"{garden['id']}: no trace {name}")
    return problems


def outlines(
    outline: dict, plan: dict, osm: dict, habitat: dict, paths: BaseGeometry
) -> list[tuple[str, str, object]]:
    """(source, reference, shape) for every bed of one entry."""
    found = [("osm", name, osm[name]) for name in outline.get("osm", [])]
    found += [
        ("habitat", name, habitat[name].difference(paths)) for name in outline.get("habitat", [])
    ]
    free = shapely.union_all([Polygon(plan["traces"][name]) for name in outline.get("free", [])])
    for name in outline.get("trace", []):
        shape = Polygon(plan["traces"][name]).difference(free)
        found.append(
            ("trace", name, shape.difference(paths) if outline.get("paths_inside") else shape)
        )
    for record, east, north, _ in plan["bushes"].get(outline.get("bushes"), []):
        found.append(("bushes", str(record), Point(east, north).buffer(1.3, quad_segs=3)))
    return found


def arrange(
    plan: dict, osm: dict, habitat: dict, paths: BaseGeometry, park: BaseGeometry, crs: str
) -> gpd.GeoDataFrame:
    """One row for each bed. Where outlines overlap, the bed listed first keeps the ground."""
    rows, taken = [], Polygon()
    for garden in plan["gardens"]:
        for number, bed in enumerate(garden["beds"]):
            for source, reference, shape in outlines(bed["outline"], plan, osm, habitat, paths):
                if source != "bushes":
                    shape = shape.difference(taken)
                    # Slivers along a path are no beds
                    parts = [
                        p
                        for p in shapely.get_parts(shape)
                        if p.geom_type == "Polygon" and p.area > 0.5
                    ]
                    shape = shapely.union_all(parts)
                    taken = taken.union(shape)
                if shape.is_empty or park.distance(shape) > BESIDE_M:
                    raise ValueError(f"{garden['id']}: {reference} is empty or outside the park")
                rows.append(
                    {
                        "garden": garden["id"],
                        "bed": number,
                        "name": bed.get("name", garden["name"]),
                        "basis": BASIS[source],
                        "reference": reference,
                        "area_m2": round(shape.area),
                        "geometry": shape,
                    }
                )
    return gpd.GeoDataFrame(rows, geometry="geometry", crs=crs)


def describe(plan: dict) -> dict:
    """Return gardens and plants for the browser, with days of the year instead of months."""
    used = {
        entry(row)["plant"]
        for garden in plan["gardens"]
        for bed in garden["beds"]
        for row in bed["plants"]
    }
    plants = {
        key: plant | {"bloom": [day(p) for p in plant["bloom"]]}
        for key, plant in plan["plants"].items()
        if key in used
    }
    gardens = {}
    for garden in plan["gardens"]:
        beds = []
        for bed in garden["beds"]:
            beds.append(
                [
                    {
                        k: day(v) if k in ("from", "to") else v
                        for k, v in entry(row).items()
                        if v is not None
                    }
                    for row in bed["plants"]
                ]
            )
        gardens[garden["id"]] = {"name": garden["name"], "note": garden["note"], "beds": beds}
    return {"plants": plants, "gardens": gardens, "sources": plan["sources"]}


def write(beds: gpd.GeoDataFrame, plan: dict, lawns: list, target: Path, web_crs: str) -> None:
    """Write the beds, yews and lawns for the map."""
    web = beds.to_crs(web_crs)
    web["geometry"] = web.geometry.set_precision(
        1e-7, mode="pointwise"
    )  # about 1 cm: small beds need it
    collection = json.loads(web.to_json(drop_id=True))
    collection.pop("crs", None)
    yews = gpd.GeoSeries(gpd.points_from_xy(*zip(*plan["yews"]["places"])), crs=beds.crs).to_crs(
        web_crs
    )
    collection |= describe(plan)
    collection["yews"] = {
        "width_m": plan["yews"]["width_m"],
        "height_m": plan["yews"]["height_m"],
        "places": [[round(p.x, 7), round(p.y, 7)] for p in yews],
    }
    ground = (
        gpd.GeoSeries(lawns, crs=beds.crs).to_crs(web_crs).set_precision(1e-7, mode="pointwise")
    )
    collection["lawns"] = [shapely.geometry.mapping(shape)["coordinates"] for shape in ground]
    target.write_text(
        json.dumps(collection, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )


def fetch(cfg: dict, force: bool = False) -> None:
    """Download the layers from which the beds are taken."""
    layers = {name: cfg["overture"]["layers"][name] for name in load()["osm_release_layers"]}
    overture.download(
        cfg["overture"] | {"layers": layers}, cfg["area"]["bbox"], settings.RAW / "overture", force
    )
    berlin.download_features(cfg["berlin"] | cfg["habitats"], settings.RAW / "habitats", force)


def read_osm(folder: Path, wanted: set[str], crs: str) -> dict:
    """Outlines of the wanted OpenStreetMap ways, by their number."""
    found = {}
    for name in load()["osm_release_layers"]:
        raw = process.read_raw(folder / f"{name}.parquet", crs)
        for key, shape in zip(raw["osm_id"], raw.geometry):
            if key in wanted and shape.geom_type in ("Polygon", "MultiPolygon"):
                found[key] = shape
    if wanted - set(found):
        raise ValueError(f"Not in this OpenStreetMap release: {sorted(wanted - set(found))}")
    return found


def build(cfg: dict) -> gpd.GeoDataFrame:
    """Needs the GeoPackage from an earlier build for the park and its paths."""
    plan = load()
    problems = check(plan)
    if problems:
        raise SystemExit("flowerbeds.yaml:\n- " + "\n- ".join(problems))
    crs = cfg["area"]["work_crs"]
    package = settings.PROCESSED / "tiergarten.gpkg"
    park, ways = (gpd.read_file(package, layer=name) for name in ("boundary", "paths"))
    listed = [bed["outline"] for garden in plan["gardens"] for bed in garden["beds"]]
    osm = read_osm(
        settings.RAW / "overture" / cfg["overture"]["release"],
        {name for outline in listed for name in outline.get("osm", [])} | set(plan["lawns"]),
        crs,
    )
    table = gpd.read_file(settings.RAW / "habitats" / "habitat_areas.geojson").set_crs(
        crs, allow_override=True
    )
    habitat = dict(zip(table["biotop_id"], shapely.make_valid(table.geometry.values)))
    beds = arrange(
        plan,
        osm,
        habitat,
        ways.buffer(plan["path_half_width_m"]).union_all(),
        park.geometry.iloc[0],
        crs,
    )
    write(
        beds,
        plan,
        [osm[name] for name in plan["lawns"]],
        WEB_DATA / "flower_beds.json",
        cfg["area"]["web_crs"],
    )
    print(beds.groupby("garden", sort=False)["area_m2"].agg(["count", "sum"]).to_string())
    return beds
