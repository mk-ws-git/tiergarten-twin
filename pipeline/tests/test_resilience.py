"""Tests for trees and drought: names, classes and shares with known answers."""

import geopandas as gpd
import pytest
from shapely.geometry import Point, box

from tiergarten import resilience

SCORES = {
    "Fagus sylvatica": 2.4,
    "Quercus robur": 2.95,
    "Robinia pseudoacacia": 4.11,
    "Tilia cordata": 2.75,
    "Tilia platyphyllos": 2.52,
    "Platanus occidentalis": 2.25,
    "Platanus orientalis": 3.5,
}
LIMITS = [2.5, 3.5]


@pytest.mark.parametrize(
    "name, plain",
    [
        ("Acer platanoides 'Schwedleri'", "Acer platanoides"),
        ("Populus x canadensis Hybride", "Populus canadensis"),
        ("Prunus Spinosa", "Prunus spinosa"),
        ("Pinus nigra ssp. Nigra", "Pinus nigra"),
        ("Aesculus octandra", "Aesculus flava"),
        ("Ulmus spec.", None),
        ("Ulmus 'Commelin'", None),
        ("Ulmus Resista (R) 'Rebona'", None),
    ],
)
def test_register_names_lose_their_cultivar_but_never_gain_a_species(
    name: str, plain: str | None
) -> None:
    assert resilience.plain_species(name) == plain


def test_a_score_goes_to_the_nearest_name_of_the_scale() -> None:
    assert [resilience.drought_class(s, LIMITS) for s in (1, 2.49, 2.5, 3.49, 3.5, 5)] == [
        "low",
        "low",
        "medium",
        "medium",
        "high",
        "high",
    ]


def test_hybrids_get_a_class_only_if_both_parents_share_it() -> None:
    assert resilience.rate("Tilia intermedia 'Pallida'", SCORES, LIMITS) == {
        "class": "medium",
        "parents": "Tilia cordata and Tilia platyphyllos",
    }
    assert resilience.rate("Platanus acerifolia", SCORES, LIMITS) == {}
    assert resilience.rate("Ginkgo biloba", SCORES, LIMITS) == {}


def test_cells_hold_every_tree_once_and_skip_places_with_few_trees() -> None:
    points = [Point(x, y) for x in range(5, 100, 10) for y in range(5, 100, 10)] + [
        Point(1000, 1000)
    ]
    names = ["Fagus sylvatica"] * 50 + ["Quercus robur"] * 51
    trees = gpd.GeoDataFrame(
        {
            "tree_id": range(101),
            "plain": names,
            "planted": 1950.0,
            "class": ["low"] * 50 + ["medium"] * 51,
        },
        geometry=points,
        crs="EPSG:25833",
    )
    grid = resilience.hexagons(trees.total_bounds, 10000, trees.crs)
    assert grid.area.iloc[0] == pytest.approx(10000)
    assert len(trees.sjoin(grid, predicate="intersects").drop_duplicates("tree_id")) == 101
    cells = resilience.areas(trees, box(0, 0, 2000, 2000), 10000, 1)
    assert cells["trees"].sum() == 101
    assert (cells["low_percent"] * cells["trees"] / 100).sum() == pytest.approx(50, abs=1)
    assert resilience.areas(trees, box(0, 0, 2000, 2000), 10000, 2)["trees"].sum() == 100
