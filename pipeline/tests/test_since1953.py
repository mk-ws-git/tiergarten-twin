"""Tests for the comparison with the 1953 photo, on a small invented picture."""

import numpy as np

from tiergarten import since1953


def picture() -> np.ndarray:
    photo = np.full((120, 160), 120.0)
    photo[:, 80:] = 90  # a darker field, not a tree
    photo[40:46, 30:36] = 70  # a crown
    photo[80, 30] = 20  # a scratch
    return photo


def test_only_crown_sized_dark_places_count() -> None:
    photo = picture()
    dark = since1953.spots(
        since1953.darker_than_around(photo, np.zeros(photo.shape, bool), 1, 48), 16, 15
    )
    assert dark[42, 32] and dark[:, :70].sum() == 36
    assert not dark[80, 30]  # the scratch
    assert not dark[60, 150]  # the middle of the dark field is as dark as its surroundings


def test_trees_near_something_dark_or_water_stay_undecided() -> None:
    dark, water = np.zeros((60, 60), bool), np.zeros((60, 60), bool)
    dark[10:14, 10:14] = True
    water[50:, :] = True
    letters = since1953.judge(
        dark, water, np.array([11, 20, 30, 55]), np.array([11, 11, 11, 11]), 1, clear_m=10
    )
    assert letters.tolist() == ["u", "u", "o", "w"]
