"""Tiny landscapes where anyone can see which way the water must go."""

import numpy as np
import pytest
from rasterio.transform import from_origin

from tiergarten import runoff

LIMITS = {"depth_m": 0.2, "area_m2": 4, "volume_m3": 2, "drains_m2": 50, "edge_m": 0.05}


def slope(rows: int = 20, cols: int = 30) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Falls gently to the west, where the only outlet is."""
    ground = np.tile(np.arange(cols) * 0.1, (rows, 1))
    outlet = np.zeros(ground.shape, dtype=bool)
    outlet[:, 0] = True
    return ground, outlet, np.zeros(ground.shape, dtype=bool)


def test_all_land_drains_to_the_outlet_once() -> None:
    ground, outlet, wall = slope()
    depth, drained, receiver, _ = runoff.model(ground, outlet, wall, 2)
    assert depth.max() == 0
    assert drained[:, 0].sum() == pytest.approx(ground.size * 4)
    assert (receiver.reshape(ground.shape)[:, 0] == -1).all()


def pit() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    ground, outlet, wall = slope()
    ground[8:12, 14:18] = 0.4  # the rim on the low side is the cell at 1.3 m
    return ground, outlet, wall


def test_hollow_fills_to_its_lowest_rim() -> None:
    number, figures, *_ = runoff.catchments(*pit(), 2, LIMITS)
    assert number.max() == 1
    assert figures["depth_m"][0] == pytest.approx(0.9)
    assert figures["area_m2"][0] == 64
    assert figures["volume_m3"][0] == pytest.approx(64 * 0.9)


def test_hollow_keeps_its_water_and_nothing_is_lost() -> None:
    ground, outlet, wall = pit()
    number, figures, drained, receiver, order = runoff.catchments(ground, outlet, wall, 2, LIMITS)
    assert figures["drains_m2"][0] >= 64 + 4 * 12 * 4  # itself and the land uphill
    assert figures["drains_m2"][0] + drained[outlet].sum() == pytest.approx(ground.size * 4)
    end = runoff.destinations(number, outlet, receiver, order)
    assert (end == 1).sum() * 4 == pytest.approx(figures["drains_m2"][0])
    assert end[10, 25] == 1 and end[0, 25] == 2


def test_water_goes_around_a_building() -> None:
    ground, outlet, wall = slope()
    wall[5:15, 10] = True
    _, drained, receiver, _ = runoff.model(ground, outlet, wall, 2)
    assert (drained[wall] == 0).all()
    assert drained[:, 0].sum() == pytest.approx((ground.size - 10) * 4)
    assert not wall.ravel()[receiver[receiver >= 0]].any()


def test_closed_courtyard_is_left_out() -> None:
    ground, outlet, wall = slope()
    wall[5:10, 10:15] = True
    wall[6:9, 11:14] = False
    depth, *_ = runoff.model(ground, outlet, wall, 2)
    assert depth.max() == 0


def test_small_dips_are_not_hollows() -> None:
    ground, outlet, wall = slope()
    ground[8:12, 14:18] = 1.2
    number, *_ = runoff.catchments(ground, outlet, wall, 2, LIMITS)
    assert number.max() == 0


def test_paths_start_with_enough_land_and_run_downhill() -> None:
    ground, outlet, wall = slope()
    ground += np.abs(np.arange(20) - 10)[:, None] * 0.05  # a valley along row 10
    _, drained, receiver, order = runoff.model(ground, outlet, wall, 2)
    lines = runoff.flow_lines(
        drained,
        receiver,
        order,
        np.ones(ground.shape),
        np.ones(ground.shape, dtype=bool),
        from_origin(0, 40, 2, 2),
        200,
    )
    longest = max(lines, key=lambda line: line["geometry"].length)
    first, last = longest["geometry"].coords[0], longest["geometry"].coords[-1]
    assert last[0] < first[0] and longest["drains_m2"] >= 200


def test_height_error_has_the_stated_size() -> None:
    noise = runoff.height_error((200, 200), np.random.default_rng(1), 0.075, 2.5)
    assert noise.std() == pytest.approx(0.075)
    assert np.corrcoef(noise[:, :-1].ravel(), noise[:, 1:].ravel())[0, 1] > 0.8
