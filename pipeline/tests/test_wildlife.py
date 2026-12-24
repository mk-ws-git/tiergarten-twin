import numpy as np
from shapely.geometry import Point

from tiergarten import phenology, wildlife

CFG = {"plant_cell_m": 50, "min_records": 8, "min_people": 4, "min_places": 5, "false_finds": 0.05}


def sighting(
    species: str, person: int, day: int, here: bool, x: float = 0, group: str = 1
) -> dict:
    return {
        "species": species,
        "person": person,
        "date": str(day),
        "here": here,
        "point": Point(x, 0),
        "group": group,
    }


def birds(duck_people: int = range(20)) -> list[dict]:
    """Ducks always by the water, sparrows half of the time."""
    ducks = [sighting("duck", p, n, True, 100 * n) for n, p in enumerate(duck_people)]
    return ducks + [sighting("sparrow", n % 10, n, n % 2 == 0, 100 * n) for n in range(60)]


def test_a_water_bird_stands_out_and_a_sparrow_does_not() -> None:
    found, tested = wildlife.typical(birds(), lambda r: r["species"], CFG)
    assert [line["name"] for line in found] == ["duck"] and tested == 2
    assert found[0]["others_percent"] == 50


def test_one_keen_person_is_not_enough() -> None:
    found, _ = wildlife.typical(birds([0] * 17 + [1, 2, 3]), lambda r: r["species"], CFG)
    assert found == []


def test_repeats_count_once() -> None:
    many = [sighting("duck", 1, 1, True)] * 10
    assert len(wildlife.units(many, CFG)) == 1
    tree = [sighting("oak", p, p, True, x, group=0) for p in range(5) for x in (0, 10, 60)]
    assert len(wildlife.units(tree, CFG)) == 2


SEASON = {
    "min_birds": 40,
    "min_flowers": 20,
    "middle_birds": 0.9,
    "middle_flowers": 0.8,
    "hardly": 0.03,
    "winter_weeks": [49, 50, 51, 52, 1, 2, 3, 4, 5, 6, 7],
    "summer_weeks": list(range(22, 32)),
}
EVERYONE = [100] * 16 + [500] + [100] * 35  # a competition in week 17


def weeks(first: int, last: int, each: int = 10) -> list[int]:
    return [each if first <= n <= last else 0 for n in range(1, 53)]


def test_summer_and_winter_visitors() -> None:
    summer = phenology.visitor(weeks(16, 30), EVERYONE, SEASON)
    assert (
        summer["kind"] == "summer" and 100 < summer["from"] < 120 and 200 < summer["until"] < 215
    )
    around_new_year = [10 if n >= 44 or n <= 10 else 0 for n in range(1, 53)]
    winter = phenology.visitor(around_new_year, EVERYONE, SEASON)
    assert winter["kind"] == "winter" and winter["from"] > 295 and winter["until"] < 80
    assert phenology.visitor([10] * 52, EVERYONE, SEASON) is None
    assert phenology.visitor(weeks(16, 18), EVERYONE, SEASON) is None  # too few


def test_the_competition_does_not_pull_the_season() -> None:
    counts = np.array(weeks(10, 30)) * np.array(EVERYONE) // 100
    share = phenology.rates(list(counts), EVERYONE)
    assert abs(share[16] - share[20]) < 0.01


def test_a_flower_may_bloom_through_the_new_year() -> None:
    found = phenology.flowering(
        [10 if n >= 50 or n <= 6 else 0 for n in range(1, 53)], EVERYONE, SEASON
    )
    assert found["from"] > 330 and found["until"] < 50
