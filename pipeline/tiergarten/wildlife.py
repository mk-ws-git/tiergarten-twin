"""Plants and animals seen in woodland, meadow or by water more often than elsewhere.

People do not look everywhere equally: they follow paths and like ponds. A plain count would
therefore call almost everything a water animal. So each species is compared with the other
sightings of its own group (birds with birds, plants with plants), which were made by the same kind
of people in the same places.

1. Only confirmed sightings with a stated accuracy of `accuracy_m` or better take part.
2. One person who reports the same animal ten times in a day counts once. A plant stays where it
   is, so it counts once per square of `plant_cell_m`, however many people report it.
3. A species needs enough such records, people and separate places, or it is not tested.
4. A binomial test asks whether its share in the habitat beats that of the rest of its group. Many
   species are tested at once, so Benjamini and Hochberg's rule limits the share of false finds to
   `false_finds`.
5. A result must also hold without the person who reported the species most.

It shows where species were seen, not what they need, and says nothing about species that nobody
reports.
"""

import json
from collections import Counter, defaultdict
from collections.abc import Callable
from pathlib import Path

import geopandas as gpd
import shapely
from scipy.stats import binomtest

from .sightings import GROUPS

PLANTS = GROUPS.index("plants")
PLACE_M = 100  # places count as separate if they lie in different squares of this size


def lineages(records: list[dict]) -> dict[int, dict]:
    """Observation number -> rank -> name, from the records of GBIF."""
    found = {}
    for r in records:
        steps = (r.get("catalogue") or {}).get("classification", [])
        found[int(r["catalogNumber"])] = {"CLASS": r.get("class")} | {
            s["rank"]: s["name"] for s in steps
        }
    return found


def square(point: shapely.Point, size: float) -> tuple[int, int]:
    """Return the grid cell of a point."""
    return int(point.x // size), int(point.y // size)


def units(rows: list[dict], cfg: dict) -> dict[tuple, list[dict]]:
    """Sightings that count as one, see step 2."""
    found = defaultdict(list)
    for r in rows:
        where = (
            square(r["point"], cfg["plant_cell_m"])
            if r["group"] == PLANTS
            else (r["person"], r["date"])
        )
        found[(r["species"], *where)].append(r)
    return found


def compare(rows: list[dict], name_of: Callable[[dict], str | None], cfg: dict) -> list[dict]:
    """One line per name with enough records.

    `rows` are of one group, `here` says whether each lies in the habitat.
    """
    counted, everything = defaultdict(list), []
    for some in units(rows, cfg).values():
        here = sum(r["here"] for r in some) >= len(some) / 2
        everything.append(here)
        if name_of(some[0]):
            counted[name_of(some[0])].append((here, some))
    lines = []
    for name, own in counted.items():
        members = [r for _, some in own for r in some]
        if (
            len(own) < cfg["min_records"]
            or len({r["person"] for r in members}) < cfg["min_people"]
            or len({square(r["point"], PLACE_M) for r in members}) < cfg["min_places"]
            or len(own) == len(everything)
        ):
            continue
        hits = sum(here for here, _ in own)
        others = (sum(everything) - hits) / (len(everything) - len(own))
        # All or nothing would make the test certain of itself
        chance = min(max(others, 1 / len(everything)), 1 - 1 / len(everything))
        lines.append(
            {
                "name": name,
                "records": len(own),
                "here": hits,
                "others_percent": round(100 * others),
                "p": binomtest(hits, len(own), chance, alternative="greater").pvalue,
            }
        )
    return lines


def convincing(lines: list[dict], false_finds: float) -> list[dict]:
    """Benjamini and Hochberg.

    The longest run of small p-values that keeps the expected share of false finds.
    """
    lines = sorted(lines, key=lambda line: line["p"])
    passed = [n for n, line in enumerate(lines, 1) if line["p"] <= false_finds * n / len(lines)]
    return lines[: max(passed, default=0)]


def holds_without_one(
    rows: list[dict], name: str, name_of: Callable[[dict], str | None], cfg: dict
) -> bool:
    """Tell whether a name still stands out without its keenest reporter (p < 0.05)."""
    keenest = Counter(r["person"] for r in rows if name_of(r) == name).most_common(1)[0][0]
    rest = [r for r in rows if r["person"] != keenest]
    loose = cfg | {"min_records": 1, "min_people": 1, "min_places": 1}
    return any(line["name"] == name and line["p"] < 0.05 for line in compare(rest, name_of, loose))


def typical(
    rows: list[dict], name_of: Callable[[dict], str | None], cfg: dict
) -> tuple[list[dict], int]:
    """Return the names that stand out in the habitat, and how many were tested."""
    groups = {g: [r for r in rows if r["group"] == g] for g in {r["group"] for r in rows}}
    lines = [
        line | {"group": g} for g, some in groups.items() for line in compare(some, name_of, cfg)
    ]
    found = [
        line
        for line in convincing(lines, cfg["false_finds"])
        if holds_without_one(groups[line["group"]], line["name"], name_of, cfg)
    ]
    return found, len(lines)


def build(cfg: dict, crs: str, raw: Path, water: gpd.GeoDataFrame, web: Path) -> dict:
    """Read what the habitat and sightings steps wrote, so both must have run."""
    file = json.loads((web / "sightings.json").read_text(encoding="utf-8"))
    lineage = lineages(json.loads((raw / "records.json").read_text(encoding="utf-8"))["records"])
    orders = cfg["orders"]
    sure = [r for r in file["sightings"] if not r[11]]
    used = [r for r in sure if r[7] is not None and r[7] <= cfg["accuracy_m"]]
    points = gpd.GeoSeries.from_xy(
        [r[0] for r in used], [r[1] for r in used], crs="EPSG:4326"
    ).to_crs(crs)
    rows = []
    for r, point in zip(used, points):
        name, _, _, group, *_ = file["species"][r[2]]
        rows.append(
            {
                "species": name,
                "group": group,
                "person": r[4],
                "date": r[3],
                "point": point,
                "class": lineage[r[6]].get("CLASS"),
                "order": orders.get(lineage[r[6]].get("ORDER")),
            }
        )
    classes = {r["species"]: r["class"] for r in rows}

    result = {}
    for kind, near_m in cfg["near_m"].items():
        patches = gpd.read_file(web / f"habitat_{kind}.json").to_crs(crs)
        # The canal and the Spree draw water birds as well, though they are
        # no patch of the pond network
        ground = patches.geometry.union_all()
        if kind == "ponds":
            ground = ground.union(water.geometry.union_all())
        placed = [r | {"here": bool(r["point"].distance(ground) <= near_m)} for r in rows]
        species, tested = typical(placed, lambda r: r["species"], cfg)
        wider, wider_tested = typical(placed, lambda r: r["order"], cfg)
        for line in species:
            seen = Counter()
            for r in placed:
                if r["species"] == line["name"]:
                    away = patches.distance(r["point"])
                    if away.min() <= near_m:
                        seen[int(away.idxmin())] += 1
            line["patches"] = sorted(seen)
            line["moves"] = (
                "rooted"
                if line["group"] == PLANTS
                else "flies"
                if classes[line["name"]] in cfg["flying"]
                else "on_foot"
            )
        for line in species + wider:
            line.pop("p")
        result[kind] = {
            "near_m": near_m,
            "tested": tested,
            "species": species,
            "orders_tested": wider_tested,
            "orders": wider,
        }
    stats = {
        "confirmed": len(sure),
        "used": len(used),
        "accuracy_m": cfg["accuracy_m"],
        "min_records": cfg["min_records"],
        "min_people": cfg["min_people"],
        "amphibians": sum(steps.get("CLASS") == "Amphibia" for steps in lineage.values()),
    }
    answer = {"stats": stats, "habitats": result}
    (web / "wildlife.json").write_text(
        json.dumps(answer, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return answer
