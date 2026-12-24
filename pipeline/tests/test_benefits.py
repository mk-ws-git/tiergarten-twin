"""Tests for carbon and cooling: trees small enough to work out by hand."""

import numpy as np
import pandas as pd
import pytest

from tiergarten import benefits

CFG = benefits.load()["carbon"]


def forest(*trees: tuple) -> pd.DataFrame:
    table = pd.DataFrame(trees, columns=["genus", "trunk_cm", "height_m", "crown_m"])
    return table.astype({"trunk_cm": float, "height_m": float, "crown_m": float})


def test_beech_formula_matches_a_sum_by_hand() -> None:
    # d = 46 cm, h = 22 m, stump 0.22 m: coarse wood, its bark, small wood, stump wood and bark
    by_hand = (
        (-4.6332 + 0.0190 * 46**2.0861 * 22**0.9502)
        + 0.0013 * 46**1.9596 * 22**1.0990
        + 0.4006 * 46**2.3211 * 22**-0.7636
        + 0.0315 * 46**2.1447 * 0.22**0.7980
        + 0.0040 * 46**1.9184 * 0.22**0.8076
    )
    assert by_hand == pytest.approx(1430, abs=5)
    assert benefits.dry_mass(
        46, 22, CFG["formulas"]["beech"], CFG["stump_share"]
    ) == pytest.approx(by_hand)


def test_every_formula_stays_within_the_heaviest_tree_weighed_for_it() -> None:
    # Heaviest trees in table 3 of the paper; ours is the thickest trunk at a common height
    for name, heaviest in {"beech": 7803, "oak": 6517, "pine": 2751}.items():
        formula = CFG["formulas"][name]
        assert (
            0.4 * heaviest
            < benefits.dry_mass(formula["thickest_cm"], 28, formula, 0.01)
            < 1.25 * heaviest
        )


def test_lighter_wood_scales_and_missing_values_stay_missing() -> None:
    kg = benefits.carbon(
        forest(
            ("Fagus", 144, 22, None),
            ("Tilia", 144, 22, None),
            ("Fagus", None, 22, None),
            ("Fagus", 144, None, None),
        ),
        CFG,
    )
    assert kg["kept"][1] / kg["kept"][0] == pytest.approx(0.43 / 0.58)
    assert kg["kept"].isna().tolist() == [False, False, True, True]


def test_a_trunk_beyond_the_formula_counts_as_the_thickest_one() -> None:
    kg = benefits.carbon(forest(("Fagus", 85 * np.pi, 25, None), ("Fagus", 848, 25, None)), CFG)
    assert kg["kept"][1] == pytest.approx(kg["kept"][0])
    assert kg["stretched"][1] > 5 * kg["kept"][1] and kg["thicker"][1]


def test_recorded_crowns_are_kept_and_others_follow_the_trunk() -> None:
    rows = [("Acer", c, 10, c / 20) for c in (40, 80, 160, 240)] + [
        ("Acer", 100, 10, None),
        ("Acer", 900, 10, None),
    ]
    crown, _ = benefits.crowns(forest(*rows), 25)
    assert crown[:4].tolist() == [2, 4, 8, 12]
    assert crown[4] == pytest.approx(5) and crown[5] == 25
