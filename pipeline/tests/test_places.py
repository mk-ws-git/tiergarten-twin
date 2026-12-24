"""Tests for the ponds and gardens.

Outlines, trees near them, heat and the small pictures, with known answers.
"""

import base64

import geopandas as gpd
import pytest
from PIL import Image
from shapely.geometry import Point, box

from tiergarten import places


def test_every_place_is_complete_and_names_its_source() -> None:
    plan = places.load()
    ids = [place["id"] for place in plan["places"]]
    assert len(ids) == len(set(ids))
    for place in plan["places"]:
        assert place["kind"] in ("pond", "garden")
        assert place.get("named") or place.get("name_de"), f"{place['id']}: needs a German name"
        assert set(place["seen"]) <= {1765, 1835, 1910, 1928, 1953}
        assert "fact" not in place or place["fact"]["source"] in plan["sources"]


def test_a_number_missing_from_the_map_data_stops_the_build() -> None:
    with pytest.raises(ValueError, match="gone"):
        places.outlines([{"id": "pond", "water": ["w1", "gone"]}], {"w1": box(0, 0, 1, 1)}, {})


def test_trees_count_garden_forms_with_their_species_and_report_the_gap() -> None:
    rows = [
        ("Quercus robur", 1950, 20),
        ("Quercus robur 'Fastigiata'", 1960, None),
        ("Ulmus 'Commelin'", None, 31),
        ("Tilia cordata", 1900, 9),
    ]
    trees = gpd.GeoDataFrame(
        {
            key: [row[i] for row in rows]
            for i, key in enumerate(("species", "planted", "height_m"))
        },
        geometry=[Point(1, 1), Point(2, 2), Point(3, 3), Point(50, 50)],
        crs="EPSG:25833",
    )
    facts = places.tree_facts(trees, box(0, 0, 10, 10), box(5, 0, 10, 10), 5)
    assert facts == {
        "count": 3,
        "species": 1,
        "top": [["Quercus robur", 2]],
        "gap_percent": 50,
        "planted_median": 1955,
        "planted_known": 2,
        "tallest_m": 31,
    }


def test_heat_is_the_mean_of_the_cells_with_a_value() -> None:
    grid = {
        "bounds": [0, 0, 20, 20],
        "columns": 2,
        "rows": 2,
        "nothing": 255,
        "layers": {
            "measured": {
                "low": -10,
                "step": 0.1,
                "values": base64.b64encode(bytes([90, 110, 255, 255])).decode(),
            }
        },
    }
    assert (
        places.average(grid, "measured", box(1, 1, 9, 19)) == -1.0
    )  # the west: one value above, none below
    assert places.average(grid, "measured", box(1, 11, 19, 19)) == 0.0  # the north: both values
    assert places.average(grid, "measured", box(1, 1, 19, 9)) is None  # the south: nothing known


def test_small_pictures_show_the_right_spot() -> None:
    source = Image.new("RGB", (100, 100), "white")
    source.paste("red", (60, 20, 70, 30))  # 60 to 70 m east, 70 to 80 m north
    cfg = {"width_px": 40, "height_px": 30, "margin_m": 0, "least_m": 8}
    shape = box(61, 71, 69, 77)
    small = places.picture(source, [0, 0, 100, 100], places.view(shape, cfg), shape, cfg)
    assert small.size == (40, 30)
    assert small.getpixel((20, 15)) == (255, 0, 0)
