"""Tests for the walking network: small shapes with known lengths, slopes and rules."""

import geopandas as gpd
import numpy as np
import pytest
import shapely
from rasterio.transform import from_origin
from shapely.geometry import LineString, box

from tiergarten import access


def way(
    name: str, line: LineString, joints: dict[float, str], kind: str = "footway", **more: object
) -> dict:
    row = {
        "id": name,
        "kind": kind,
        "road_surface": None,
        "road_flags": None,
        "access_restrictions": None,
        "connectors": [{"connector_id": c, "at": at} for c, at in joints],
        "geometry": LineString(line),
    }
    return row | more


def denied(mode: list[str] = None, **when: object) -> dict:
    return {"access_type": "denied", "when": {"mode": mode, **when}}


def test_ways_join_where_the_map_says_they_meet() -> None:
    ways = gpd.GeoDataFrame(
        [
            way("a", [(0, 0), (100, 0)], [("p", 0), ("q", 0.5), ("r", 1)]),
            way("b", [(50, 0), (50, 30)], [("q", 0), ("s", 1)]),
        ],
        crs="EPSG:25833",
    )
    pieces, places = access.cut(ways, 1000)
    assert [round(p["geometry"].length) for p in pieces] == [50, 50, 30]
    assert pieces[0]["b"] == pieces[1]["a"] == pieces[2]["a"]
    edges = gpd.GeoDataFrame(pieces, crs="EPSG:25833")
    edges["length"] = edges.length
    assert sorted(access.from_nodes(edges, len(places), [0]).round()) == [0, 50, 80, 100]


def test_a_crossing_without_a_shared_point_is_no_junction() -> None:
    ways = gpd.GeoDataFrame(
        [
            way("a", [(0, 0), (100, 0)], [("p", 0), ("r", 1)]),
            way("b", [(50, -10), (50, 10)], [("s", 0), ("t", 1)]),
        ],
        crs="EPSG:25833",
    )
    pieces, places = access.cut(ways, 1000)
    edges = gpd.GeoDataFrame(pieces, crs="EPSG:25833").assign(length=1.0)
    assert np.isinf(access.from_nodes(edges, len(places), [0])).sum() == 2


def test_surface_and_bridge_change_along_a_way() -> None:
    ways = gpd.GeoDataFrame(
        [
            way(
                "a",
                [(0, 0), (100, 0)],
                [("p", 0), ("r", 1)],
                road_surface=[
                    {"value": "gravel", "between": [0, 0.4]},
                    {"value": "paved", "between": [0.4, 1]},
                ],
                road_flags=[{"values": ["is_bridge"], "between": [0.6, 0.7]}],
            )
        ],
        crs="EPSG:25833",
    )
    pieces, _ = access.cut(ways, 1000)
    assert [(round(p["geometry"].length), p["surface"], p["raised"]) for p in pieces] == [
        (40, "gravel", False),
        (20, "paved", False),
        (10, "paved", True),
        (30, "paved", False),
    ]


@pytest.mark.parametrize(
    "rules, expected",
    [
        (None, True),
        ([denied()], False),
        ([denied(["bicycle"])], True),
        ([denied(heading="backward")], True),
        ([denied(), {"access_type": "allowed", "when": {"mode": ["foot"]}}], True),
        ([{"access_type": "allowed", "when": {"mode": ["foot"]}}, denied()], True),
        (
            [{"access_type": "allowed", "when": {"mode": None, "recognized": ["as_private"]}}],
            False,
        ),
        ([{"access_type": "allowed", "when": {"mode": None, "using": ["as_customer"]}}], False),
    ],
)
def test_who_may_walk(rules: list[dict], expected: bool) -> None:
    assert access.open_on_foot(rules, 0.5) is expected


def test_slope_of_a_plane() -> None:
    transform = from_origin(0, 100, 1, 1)
    heights = np.tile((np.arange(100) + 0.5) * 0.04, (100, 1))  # rises 4 % to the east
    lines = np.array(
        [
            LineString([(20, 50), (40, 50)]),
            LineString([(50, 20), (50, 40)]),
            LineString([(30, 50), (32, 50)]),
        ]
    )
    assert access.slopes(lines, heights, transform, 10) == pytest.approx([4, 0, 4], abs=0.01)


def test_classes() -> None:
    got = access.classify(
        np.array([1, 5, 5, 8, 1, 1, 1]),
        np.array(["paved", "paving_stones", "gravel", "paved", "paved", "unknown", "paved"]),
        np.array([0, 0, 0, 0, 1, 0, 0], bool),
        np.array([0, 0, 0, 0, 0, 0, 1], bool),
        [3, 6],
    )
    assert list(got) == [
        access.EASY,
        access.MIDDLE,
        access.LOOSE_WAY,
        access.HARD,
        access.HARD,
        access.UNCLEAR,
        access.UNCLEAR,
    ]


def test_a_street_through_the_park_is_not_an_edge() -> None:
    park = shapely.union_all([box(0, 0, 300, 300), box(340, 0, 700, 300)])
    edge = access.edge_of(park, 45)
    assert edge.contains(shapely.Point(320, 150)) and not edge.contains(shapely.Point(320, 400))


def test_entrances_close_together_are_one() -> None:
    groups = access.group(np.array([[0, 0], [20, 0], [40, 0], [200, 0]]), 25)
    assert len(set(groups)) == 2 and groups[0] == groups[2]
