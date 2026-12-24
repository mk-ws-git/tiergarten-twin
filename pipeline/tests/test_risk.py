"""Tests for trees at risk: crowns, planting years, path pieces and signs with known answers."""

import geopandas as gpd
import numpy as np
import pytest
from shapely.geometry import LineString

from tiergarten import risk


def test_canopy_goes_to_the_tree_whose_crown_reaches_it() -> None:
    trunks, crowns = np.array([[0.0, 0.0], [10.0, 0.0]]), np.array([4.0, 16.0])
    # 4 m from the small tree is two of its radii, but 6 m from the wide one
    # is less than one of its own
    owner = risk.crown_owner(
        np.array([[1.0, 0.0], [4.0, 0.0], [60.0, 0.0]]), trunks, crowns, reach=2
    )
    assert owner.tolist() == [0, 1, -1]


@pytest.mark.parametrize(
    "years, share",
    [([1950, 1955, 1964, 1990], 0.75), ([1950, 1965], 0.5), ([1960.0] * 3, 1.0), ([], 0.0)],
)
def test_largest_share_planted_close_in_time(years: list[float], share: float) -> None:
    assert risk.close_in_time(np.array(years), 15) == share


def test_paths_are_cut_into_even_pieces_without_losing_length() -> None:
    parts = risk.pieces(
        gpd.GeoDataFrame(
            geometry=[LineString([(0, 0), (60, 0)]), LineString([(0, 5), (3, 5)])],
            crs="EPSG:25833",
        ),
        25,
    )
    assert [round(p.length) for p in parts] == [30, 30, 3]


def test_a_sign_applies_from_its_limit_on() -> None:
    limits = {"low": 33, "age": 50, "dry": 10}
    assert risk.count_signs({"low_percent": 33, "age_percent": 49, "dry_percent": 10}, limits) == 2
    trees = gpd.GeoDataFrame(
        {
            "class": ["low", "medium", None],
            "dry": [None, None, None],
            "planted": [1950, 1951, 1999],
        }
    )
    config = {"age_span": 15, "from_percent": limits}
    assert risk.signs_of(trees, config) == {
        "low_percent": 50,
        "age_percent": 67,
        "dry_percent": 0,
        "signs": 2,
    }
