import numpy as np
import pytest
from affine import Affine

from tiergarten import history


def test_fit_recovers_a_known_turn_and_stretch() -> None:
    true = Affine.translation(388000, 5819000) * Affine.rotation(90) * Affine.scale(2, -2)
    pixels = np.array([[0, 0], [100, 0], [0, 100], [80, 60], [30, 90]], float)
    world = np.array([true * tuple(p) for p in pixels])
    assert history.fit(pixels, world).almost_equals(true, precision=1e-6)
    assert max(history.errors(pixels, world)) < 1e-6


def test_one_wrong_place_shows_in_the_error() -> None:
    pixels = np.array([[0, 0], [100, 0], [0, 100], [100, 100], [50, 50]], float)
    world = pixels * [1, -1] + [388000, 5819000]
    world[4] += [30, 0]
    assert history.errors(pixels, world)[4] == pytest.approx(30)


def test_every_plan_uses_known_places_and_complete_credits() -> None:
    cfg = history.load()
    for sheet in cfg["sheets"].values():
        assert set(sheet["points"]) <= set(cfg["places"]) and len(sheet["points"]) >= 7
    for period in cfg["periods"]:
        assert all(
            period[key]
            for key in ("label", "title", "kind", "note", "credit", "licence", "source")
        )
        assert history.accuracy(period, cfg) or period is cfg["periods"][-1]
