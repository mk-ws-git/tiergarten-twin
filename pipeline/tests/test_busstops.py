"""Tests for the bus stops: made-up stops beside a road that runs east."""

import geopandas as gpd
import pytest
from shapely.geometry import LineString, Point

from tiergarten import busstops


def test_stops_face_the_road_and_keep_only_what_is_recorded() -> None:
    road = gpd.GeoDataFrame({"geometry": [LineString([(0, 0), (100, 0)])]}, crs=25833)
    stops = gpd.GeoDataFrame(
        {
            "class": ["bus_stop", "bus_stop", "bench"],
            "name": ["A", "B", None],
            "osm_id": ["n1", "n2", "n3"],
            "osm_updated": [None] * 3,
            "source_tags": [
                [("shelter", "yes"), ("route_ref", "100;187")],
                [("shelter", "maybe")],
                None,
            ],
            "geometry": [Point(20, -5), Point(40, 5), Point(50, 5)],
        },
        crs=25833,
    )
    found = busstops.select(stops, road, Point(30, 0).buffer(10), 30)
    assert found["turn"].tolist() == [0, 180]
    assert found["shelter"][0] == "yes" and found["lines"][0] == "100, 187"
    assert found[["shelter", "lines"]].loc[1].isna().all()


def test_a_stop_on_the_middle_line_looks_across_the_road() -> None:
    road = gpd.GeoSeries([LineString([(0, 0), (100, 0)])])
    assert busstops.turns(gpd.GeoSeries([Point(20, 0)]), road)[0] % 180 == pytest.approx(0)
