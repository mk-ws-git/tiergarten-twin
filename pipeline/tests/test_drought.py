"""Tests for the drought layer: small grids with known answers."""

import numpy as np
import pytest

from tiergarten import drought


def test_greenness_of_a_leaf_a_bare_path_and_an_empty_cell() -> None:
    result = drought.index(np.array([0.45, 0.2, 0.0]), np.array([0.05, 0.2, 0.0]))
    assert result[0] == pytest.approx(0.8) and result[1] == 0 and np.isnan(result[2])


def test_clouds_are_widened_and_plants_stay() -> None:
    classes = np.full((9, 9), 4)
    classes[4, 4] = 9
    clear = drought.clear_sky(classes, 2)
    assert not clear[4, 4] and not clear[4, 6] and clear[4, 7] and clear[0, 0]


def test_the_middle_of_a_summer_ignores_one_hazy_day_and_needs_enough_views() -> None:
    images = [np.array([0.80, 0.8]), np.array([0.82, np.nan]), np.array([0.30, np.nan])]
    result = drought.middle(images, 2)
    assert result[0] == pytest.approx(0.8) and np.isnan(result[1])


def test_a_change_counts_only_when_all_dry_summers_agree() -> None:
    # cells: steady loss, one dry summer disagrees, too small, steady gain
    dry = np.array([[0.6, 0.6, 0.79, 0.9], [0.62, 0.6, 0.79, 0.9], [0.64, 0.85, 0.79, 0.9]])
    wet = np.full((3, 4), 0.8)
    _, less, more = drought.steady_change(dry, wet, 0.03)
    assert less.tolist() == [True, False, False, False]
    assert more.tolist() == [False, False, False, True]


def test_chance_is_rare_for_a_real_pattern() -> None:
    # Six summers, half of them low everywhere: only one of the twenty splits
    # puts all the low ones first
    summers = np.repeat([[0.6], [0.6], [0.6], [0.8], [0.8], [0.8]], 50, axis=1)
    usual, as_large = drought.chance(summers, 3, 0.03, 100)
    assert usual == 0 and as_large == pytest.approx(5)
