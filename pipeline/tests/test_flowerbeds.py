import pytest
from shapely.geometry import Polygon, box

from tiergarten import flowerbeds


def plan(**changes: object) -> dict:
    return {
        "plants": {
            "rose": {"form": "rose", "habit": "rose", "bloom": [6, 9]},
            "begonia": {"form": "mound", "habit": "bedding", "bloom": [5, 10]},
        },
        "sources": {"walk": {"name": "A walk"}},
        "traces": {
            "ring": [[0, 0], [10, 0], [10, 10], [0, 10]],
            "lawn": [[2, 2], [8, 2], [8, 8], [2, 8]],
        },
        "bushes": {},
        "gardens": [
            {
                "id": "g",
                "name": "Garden",
                "note": "",
                "beds": [
                    {
                        "outline": {"osm": ["w1"]},
                        "plants": [["rose", 1, "walk"], ["rose", 1, None]],
                    },
                    {"outline": {"trace": ["ring"], "free": ["lawn"]}, "plants": [["rose", 1]]},
                ],
            }
        ],
    } | changes


def test_months_become_days() -> None:
    assert [flowerbeds.day(p) for p in (1, 5, 5.5, 12, 13)] == [1, 121, 136, 335, 366]


def test_mistakes_in_the_file_are_found() -> None:
    assert flowerbeds.check(plan()) == []
    bad = plan(sources={}, traces={})
    bad["gardens"][0]["beds"][0]["plants"].append(["begonia", 1])
    bad["gardens"][0]["beds"][0]["plants"].append(["cactus", 1])
    assert len(flowerbeds.check(bad)) == 5


def test_first_bed_keeps_the_ground_and_the_lawn_stays_free() -> None:
    beds = flowerbeds.arrange(
        plan(), {"w1": box(0, 0, 10, 1)}, {}, Polygon(), box(0, 0, 50, 50), "EPSG:25833"
    )
    assert beds["area_m2"].tolist() == [10, 100 - 36 - 10]
    assert beds["basis"].tolist() == ["OpenStreetMap", "Drawn from the aerial photo, summer 2025"]


def test_a_bed_far_from_the_park_stops_the_build() -> None:
    with pytest.raises(ValueError):
        flowerbeds.arrange(
            plan(), {"w1": box(0, 0, 10, 1)}, {}, Polygon(), box(100, 100, 150, 150), "EPSG:25833"
        )


def test_only_plants_with_a_source_count_as_documented() -> None:
    first, second = flowerbeds.describe(plan())["gardens"]["g"]["beds"][0]
    assert first["source"] == "walk" and "source" not in second


def test_the_real_file_is_sound() -> None:
    assert flowerbeds.check(flowerbeds.load()) == []
