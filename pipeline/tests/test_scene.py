"""Tests for the 3D data: small shapes with known answers."""

import base64

import numpy as np
import pytest
from pyproj import Transformer

from tiergarten import buildings, scene


def area(triangles: np.ndarray) -> float:
    a, b, c = triangles[:, 0], triangles[:, 1], triangles[:, 2]
    return np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2


def test_wall_and_roof_with_hole_keep_their_area() -> None:
    wall = np.array([[0, 0, 0], [10, 0, 0], [10, 0, 4], [0, 0, 4]], dtype=float)
    assert area(buildings.triangulate([wall])) == pytest.approx(40)
    roof = np.array([[0, 0, 9], [10, 0, 9], [10, 10, 9], [0, 10, 9]], dtype=float)
    yard = np.array([[2, 2, 9], [2, 4, 9], [4, 4, 9], [4, 2, 9]], dtype=float)
    assert area(buildings.triangulate([roof, yard])) == pytest.approx(96)


def test_packed_buildings_start_at_their_own_ground() -> None:
    triangles = np.array([[[100, 200, 33], [110, 200, 33], [100, 200, 45.5]]], dtype=float)
    record = {
        "id": "a",
        "name": None,
        "triangles": triangles,
        "kind": "h",
        "roof": "a09a90",
        "look": 0,
        "estimated": False,
    }
    packed = buildings.pack([record] * 2, (90, 190))
    points = np.frombuffer(base64.b64decode(packed["vertices"]), "<i2").reshape(-1, 4)
    index = np.frombuffer(base64.b64decode(packed["triangles"]), "<u4").reshape(-1, 3)
    second = points[index[1]]
    assert set(second[:, 3]) == {1}
    assert {tuple(p) for p in second[:, :3] * packed["step_m"]} == {
        (10, 10, 0),
        (20, 10, 0),
        (10, 10, 12.5),
    }
    assert packed["buildings"][0] == ["a", 12.5, None, "h", "a09a90", 0, 0]


def test_peaks_find_one_tree_per_crown_and_respect_the_mask() -> None:
    heights = np.full((30, 40), np.nan)
    heights[8:13, 8:13], heights[10, 10] = 9, 12
    heights[20, 30], heights[5, 35] = 15, 3  # the second is too low
    allowed = np.ones(heights.shape, dtype=bool)
    assert list(zip(*scene.peaks(heights, allowed, 5))) == [(10, 10), (20, 30)]
    allowed[20, 30] = False
    assert list(zip(*scene.peaks(heights, allowed, 5))) == [(10, 10)]


def test_placement_puts_far_points_within_half_a_metre() -> None:
    origin = (388300, 5819400)
    place = scene.placement(origin)
    to_web = Transformer.from_crs(25833, 3857, always_xy=True)
    for east, north in [(2000, 900), (-2000, -900)]:
        x, y = to_web.transform(origin[0] + east, origin[1] + north)
        true = np.array([x / scene.EARTH_M + 0.5, 0.5 - y / scene.EARTH_M])
        ours = (
            np.array(place["origin"])
            + east * np.array(place["east"])
            + north * np.array(place["north"])
        )
        assert np.linalg.norm(true - ours) / place["up"] < 0.5
