"""When birds come and go and when plants flower, from iNaturalist sightings in all Berlin.

The park alone has too few sightings: one swift, three chiffchaffs. Berlin has hundreds, and a bird
that reaches Berlin in April reaches the park in April. So the dates are Berlin's, for the species
seen in the park.

How often people report depends on the season itself. In the last days of April a worldwide
competition, the City Nature Challenge, triples the numbers. So each week's count is divided by all
reports of that week (all birds, or all plants photographed in flower) before the season is
measured.

iNaturalist counts by calendar week, so no date here is better than about a week.
"""

import json
import time
from datetime import date
from pathlib import Path
from urllib.parse import urlencode

import numpy as np

from .sightings import GROUPS, _get

WEEKS = 52
FLOWERS = {"term_id": 12, "term_value_id": 13}  # iNaturalist's mark "Flowers and Fruits: Flowers"


def _weekly(url: str, where: dict) -> list[int]:
    answer = _get(
        f"{url}observations/histogram?"
        + urlencode(where | {"interval": "week_of_year", "date_field": "observed"})
    )
    time.sleep(1)  # as iNaturalist wishes
    weeks = answer["results"]["week_of_year"]
    counts = [weeks.get(str(n), 0) for n in range(1, WEEKS + 2)]
    return counts[: WEEKS - 1] + [counts[WEEKS - 1] + counts[WEEKS]]  # few years have a week 53


def download(cfg: dict, url: str, web: Path, out_dir: Path, force: bool = False) -> None:
    """Weekly counts for each bird and each plant that is confirmed in the park."""
    target = out_dir / "berlin_weeks.json"
    if target.exists() and not force:
        print("  seasons: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    file = json.loads((web / "sightings.json").read_text(encoding="utf-8"))
    wanted = {"birds": GROUPS.index("birds"), "plants": GROUPS.index("plants")}
    # One sighting of each species leads to the number that iNaturalist gives the species
    example = {
        row[2]: row[6]
        for row in file["sightings"]
        if not row[11] and file["species"][row[2]][3] in wanted.values()
    }
    ids, taxa = list(example.values()), {}
    for start in range(0, len(ids), 100):
        answer = _get(
            f"{url}observations?"
            + urlencode({"id": ",".join(map(str, ids[start : start + 100])), "per_page": 100})
        )
        taxa |= {r["id"]: r["taxon"] for r in answer["results"]}
        time.sleep(1)
    place = {"place_id": cfg["place_id"], "quality_grade": "research"}
    extra = {"birds": {}, "plants": FLOWERS}
    result = {"downloaded": date.today().isoformat()}
    for name, iconic in (("birds", "Aves"), ("plants", "Plantae")):
        result[name] = {
            "all": _weekly(url, place | extra[name] | {"iconic_taxa": iconic}),
            "species": {},
        }
        for index, observation in example.items():
            scientific, _, _, group, *_ = file["species"][index]
            kind = taxa.get(observation)
            if (
                group == wanted[name] and kind and kind["rank_level"] <= 10
            ):  # a species or something narrower
                result[name]["species"][scientific] = _weekly(
                    url, place | extra[name] | {"taxon_id": kind["id"]}
                )
    target.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    print(
        f"  seasons: {len(result['birds']['species'])} birds, "
        f"{len(result['plants']['species'])} plants"
    )


def rates(counts: list[int], total: list[int]) -> np.ndarray:
    """Share of all reports, week by week, averaged over three weeks. Adds up to 1."""

    def around(values: list[int]) -> np.ndarray:
        return sum(np.roll(np.asarray(values, float), n) for n in (-1, 0, 1)) / 3

    everyone = around(total)
    # In weeks with fewer reports than usual a single one would weigh too much, so quiet weeks are
    # not scaled up
    share = around(counts) / np.maximum(everyone, np.median(everyone))
    return share / share.sum()


def window(share: np.ndarray, middle: float, start: int = 0) -> tuple[int, int]:
    """Return the first and last day of the middle part of a year that begins in week `start`."""
    grown = np.concatenate([[0], np.cumsum(np.roll(share, -start))])
    edges = np.interp([(1 - middle) / 2, (1 + middle) / 2], grown, np.arange(WEEKS + 1) * 7)
    first, last = ((edges + start * 7) % 364).round().astype(int) + 1
    return int(first), int(last)


def visitor(counts: list[int], total: list[int], cfg: dict) -> dict | None:
    """Return the season of a bird that is hardly ever reported in winter or in summer."""
    if sum(counts) < cfg["min_birds"]:
        return None
    share = rates(counts, total)
    for kind, absent, start in (
        ("summer", cfg["winter_weeks"], 0),
        ("winter", cfg["summer_weeks"], WEEKS // 2),
    ):
        if sum(share[week - 1] for week in absent) < cfg["hardly"]:
            first, last = window(share, cfg["middle_birds"], start)
            return {"kind": kind, "from": first, "until": last, "records": sum(counts)}
    return None


def flowering(counts: list[int], total: list[int], cfg: dict) -> dict | None:
    """Return the weeks in which a plant is mostly seen in flower."""
    if sum(counts) < cfg["min_flowers"]:
        return None
    # The year is cut where the plant flowers least, so that a flowering
    # through the new year stays whole
    share = rates(counts, total)
    quiet = np.array([np.roll(share, -week)[:8].sum() for week in range(WEEKS)])
    first, last = window(share, cfg["middle_flowers"], int(quiet.argmin()) + 4)
    return {"from": first, "until": last, "records": sum(counts)}


def build(cfg: dict, raw: Path, web: Path) -> dict:
    """Write the seasons of birds and flowering plants."""
    data = json.loads((raw / "berlin_weeks.json").read_text(encoding="utf-8"))
    result = {
        "stats": {
            "downloaded": data["downloaded"],
            "min_birds": cfg["min_birds"],
            "min_flowers": cfg["min_flowers"],
            "birds": len(data["birds"]["species"]),
            "plants": len(data["plants"]["species"]),
        }
    }
    for name, season in (("birds", visitor), ("plants", flowering)):
        found = {
            species: season(counts, data[name]["all"], cfg)
            for species, counts in data[name]["species"].items()
        }
        result[name] = {species: line for species, line in sorted(found.items()) if line}
    (web / "wild_seasons.json").write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return result
