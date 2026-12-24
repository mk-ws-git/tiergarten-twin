import numpy as np
from affine import Affine

from tiergarten.buildings import kind_of, treetop_roofs


def block(function: str, height: float, kind: str = "s", size: float = 6.0) -> dict:
    """Two roof triangles and one wall triangle of a plain box."""
    a, b, c, d = [0.5, 0.5, height], [size, 0.5, height], [size, size, height], [0.5, size, height]
    foot = [0.5, 0.5, 0.0]
    return {
        "function": function,
        "kind": kind,
        "triangles": np.array([[a, b, c], [a, c, d], [foot, b, a]], dtype=float),
    }


def plants(height: float) -> tuple[np.ndarray, Affine]:
    from rasterio.transform import from_origin

    return np.full((1, 20, 20), float(height)), from_origin(-5, 15, 1, 1)


def test_kinds_follow_the_function_code() -> None:
    assert kind_of("31001_1010", None) == "h"
    assert kind_of("51009_1750", None) == "m"
    assert kind_of("51009_1750", "Stadtbahnviadukt") == "b"
    assert kind_of("31001_2463", None) == "s"


def test_a_garage_as_high_as_a_house_gets_a_usual_height() -> None:
    garage = block("31001_2463", 20)
    assert treetop_roofs([garage], plants(0)) == 1
    assert garage["estimated"] and garage["triangles"][:, :, 2].max() == 3


def test_a_canopy_is_lowered_only_where_trees_are_as_high_as_its_roof() -> None:
    under_tree, beside_house, under_shrub = (block("51009_1610", 18, "c") for _ in range(3))
    assert treetop_roofs([under_tree], plants(17)) == 1
    assert treetop_roofs([beside_house], plants(0)) == 0
    assert treetop_roofs([under_shrub], plants(4)) == 0
    assert beside_house["triangles"][:, :, 2].max() == 18


def test_houses_keep_their_roofs() -> None:
    house = block("31001_1010", 18, "h", 12)
    assert treetop_roofs([house], plants(6)) == 0
