"""Tests for the ways between the stops and the park."""

import geopandas as gpd
import numpy as np
import pytest
from rasterio.transform import from_origin
from shapely.geometry import LineString, Point

from tiergarten import walks


@pytest.mark.parametrize(
    "name, plain",
    [
        ("Berlin Potsdamer Platz", "Potsdamer Platz"),
        ("S+U Brandenburger Tor", "Brandenburger Tor"),
        ("U Hansaplatz", "Hansaplatz"),
        ("Hauptbahnhof/ Washingtonplatz", "Hauptbahnhof/Washingtonplatz"),
        ("Unter den Linden", "Unter den Linden"),
    ],
)
def test_names_lose_what_only_says_the_kind(name: str, plain: str) -> None:
    assert walks.plain_name(name) == plain


def test_one_station_mapped_twice_is_one_stop() -> None:
    points = gpd.GeoDataFrame(
        {
            "class": [
                "railway_station",
                "subway_station",
                "bus_stop",
                "bus_stop",
                "bus_stop",
                "bench",
            ],
            "name": [
                "Berlin Potsdamer Platz",
                "U Potsdamer Platz",
                "Philharmonie",
                "Philharmonie",
                "Hier Nur Ausstieg",
                "A bench",
            ],
        },
        geometry=[Point(i, 0) for i in range(6)],
        crs="EPSG:25833",
    )
    found = walks.stops_of(points)
    assert [(stop["name"], stop["kinds"], len(stop["points"])) for stop in found] == [
        ("Potsdamer Platz", ["subway", "train"], 2),
        ("Philharmonie", ["bus"], 2),
    ]


def test_shade_counts_hours_and_length() -> None:
    morning, noon = np.zeros((10, 10), np.uint8), np.zeros((10, 10), np.uint8)
    morning[:, :5] = 1  # trees shade the western half in the morning only
    lines = [
        LineString([(0.5, 5), (4.5, 5)]),
        LineString([(5.5, 5), (9.5, 5)]),
        LineString([(0.5, 5), (9.5, 5)]),
    ]
    assert walks.shade_share(lines, [morning, noon], (0, 0, 10, 10), 1).round() == pytest.approx(
        [50, 0, 25], abs=3
    )


def test_no_slope_where_the_terrain_ends() -> None:
    heights = np.tile(np.arange(100) * 0.05, (100, 1))  # rises 5 cm a metre to the east
    lines = [LineString([(30, 50), (70, 50)]), LineString([(80, 50), (120, 50)])]
    inside, outside = walks.slopes_where_known(
        lines, heights, from_origin(0, 100, 1, 1), (0, 0, 100, 100), 10
    )
    assert inside == pytest.approx(5, abs=0.2)
    assert np.isnan(outside)
