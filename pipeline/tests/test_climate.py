"""Tests for shade and heat: a pole, a tree and a clear sky with known answers."""

import base64
import json
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest
from rasterio.transform import from_origin

from tiergarten import heat, shade

EVERYWHERE = (slice(0, 60), slice(0, 60))


def test_sun_matches_the_height_and_direction_known_for_midsummer() -> None:
    elevation, azimuth = shade.sun_position(
        datetime(2026, 6, 21, 13, 8, tzinfo=shade.ZONE)
    )  # solar noon
    assert elevation == pytest.approx(90 - shade.LAT + 23.44, abs=0.05)
    assert azimuth == pytest.approx(180, abs=1)
    assert shade.sun_position(datetime(2026, 6, 21, 8, tzinfo=shade.ZONE))[1] == pytest.approx(
        86, abs=3
    )


def test_a_building_throws_a_shadow_of_the_right_length_away_from_the_sun() -> None:
    buildings, trees = np.zeros((60, 60), "float32"), np.zeros((60, 60), "float32")
    buildings[30, 30] = 10.5
    ground = shade.cast(
        trees, buildings, 45, 180, 0.25, EVERYWHERE
    )  # sun in the south, 45 degrees high
    assert list(np.nonzero(ground[:, 30] == shade.BUILDING)[0]) == list(
        range(20, 30)
    )  # 10 m, to the north
    assert (ground[:, [29, 31]] == shade.OPEN).all()
    ground = shade.cast(
        trees, buildings, 45, 90, 0.25, EVERYWHERE
    )  # sun in the east, shadow to the west
    assert list(np.nonzero(ground[30] == shade.BUILDING)[0]) == list(range(20, 30))


def test_light_passes_below_the_crown() -> None:
    buildings, trees = np.zeros((60, 60), "float32"), np.zeros((60, 60), "float32")
    trees[30, 30] = 20.5
    ground = shade.cast(trees, buildings, 45, 180, 0.5, EVERYWHERE)
    shaded = np.nonzero(ground[:, 30] == shade.TREE)[0]
    assert shaded.min() == 10 and shaded.max() == 19  # the crown spans 10.25 to 20.5 m
    assert (ground[20:30, 30] == shade.OPEN).all()


def test_a_wide_crown_shades_the_ground_below_it() -> None:
    buildings, trees = np.zeros((60, 60), "float32"), np.zeros((60, 60), "float32")
    trees[25:36, 25:36] = 15
    assert shade.cast(trees, buildings, 61, 180, 0.25, EVERYWHERE)[30, 30] == shade.TREE


def test_a_target_window_gives_the_same_answer_as_the_whole_grid() -> None:
    rng = np.random.default_rng(1)
    trees = np.where(rng.random((60, 60)) > 0.97, 12, 0).astype("float32")
    buildings = np.where(rng.random((60, 60)) > 0.99, 20, 0).astype("float32")
    whole = shade.cast(trees, buildings, 30, 230, 0.25, EVERYWHERE)
    part = shade.cast(trees, buildings, 30, 230, 0.25, (slice(15, 40), slice(10, 50)))
    assert (part == whole[15:40, 10:50]).all()


def test_sloping_roof_becomes_heights(tmp_path: Path) -> None:
    # One roof from 4 m in the west to 14 m in the east, on a 10 x 10 m plan
    vertices = np.array(
        [[0, 0, 40, 0], [100, 0, 140, 0], [100, 100, 140, 0], [0, 100, 40, 0]], "<i2"
    )
    file = tmp_path / "buildings.json"
    file.write_text(
        json.dumps(
            {
                "step_m": 0.1,
                "vertices": base64.b64encode(vertices.tobytes()).decode(),
                "triangles": base64.b64encode(
                    np.array([0, 1, 2, 0, 2, 3], "<u4").tobytes()
                ).decode(),
            }
        )
    )
    grid = shade.building_heights(file, (100, 100), (20, 20), from_origin(95, 115, 1, 1))
    assert (grid > 0).sum() == 100
    assert grid[10, 5] == pytest.approx(4.5) and grid[10, 14] == pytest.approx(13.5)


def test_satellite_counts_become_degrees_and_clouds_are_found() -> None:
    facts = (
        "RADIANCE_MULT_BAND_10 = 3.3420E-04\nRADIANCE_ADD_BAND_10 = 0.10000\n"
        "K1_CONSTANT_BAND_10 = 774.8853\nK2_CONSTANT_BAND_10 = 1321.0789\n"
    )
    radiance = 774.8853 / (np.exp(1321.0789 / 300) - 1)  # what a 300 K surface sends out
    counts = np.array([0, round((radiance - 0.1) / 3.342e-4)])
    result = heat.brightness(counts, facts)
    assert np.isnan(result[0]) and result[1] == pytest.approx(26.85, abs=0.01)
    assert list(heat.cloudy(np.array([2720, 2800, 2976]))) == [
        False,
        True,
        True,
    ]  # clear, cloud, cloud shadow


def test_labels_cover_values_below_zero() -> None:
    assert heat.class_labels([-1, 0, 2], " °C") == [
        "Under −1 °C",
        "−1 to 0 °C",
        "0 to 2 °C",
        "Over 2 °C",
    ]
