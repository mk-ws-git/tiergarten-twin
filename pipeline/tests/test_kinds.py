"""Tests for the kinds of trees: names, counts and mixtures with known answers."""

import geopandas as gpd
import pytest
from shapely.geometry import Point, box

from tiergarten import kinds

CFG = {"most_percent": 75, "few_trees": 1, "recent_from": 2000, "water_m": 20}


def park_trees() -> gpd.GeoDataFrame:
    rows = [("Quercus robur", "Sommer-Eiche, Stiel-Eiche", "Quercus", 1950, 20)] * 5 + [
        ("Quercus robur 'Fastigiata'", "Pyramiden-Eiche", "Quercus", 2005, 10),
        ("Ulmus 'Commelin'", "Ulme 'Commelin'", "Ulmus", 2010, None),
        ("Fagus sylvatica 'Pendula'", "Hänge-Buche", "Fagus", None, 15),
    ]
    table = {
        key: [row[i] for row in rows]
        for i, key in enumerate(("species", "species_de", "genus", "planted", "height_m"))
    }
    trees = gpd.GeoDataFrame(
        table | {"tree_id": range(8)},
        geometry=[Point(10 * i, 0) for i in range(8)],
        crs="EPSG:25833",
    )
    return trees.assign(
        plain=[kinds.species_of(n) for n in trees["species"]], near_water=False, in_woodland=True
    )


@pytest.mark.parametrize(
    "name, species",
    [
        ("Platanus acerifolia", "Platanus hispanica"),
        ("Platanus x hispanica 'Tremonia'", "Platanus hispanica"),
        ("Tilia intermedia 'Pallida'", "Tilia intermedia"),
        ("Ulmus 'Commelin'", None),
    ],
)
def test_two_names_for_one_tree_count_as_one_species(name: str, species: str | None) -> None:
    assert kinds.species_of(name) == species


def test_garden_forms_join_their_species_and_every_tree_counts_once() -> None:
    stats = kinds.summary(park_trees(), CFG)
    oak, beech, elm = stats["genera"]
    assert (oak["genus"], oak["trees"], oak["percent"]) == ("Quercus", 6, 75.0)
    assert [(k["species"], k["de"], k["trees"]) for k in oak["species"]] == [
        ("Quercus robur", "Sommer-Eiche", 6)
    ]
    assert "de" not in beech["species"][0]
    assert (elm["genus"], elm["unnamed"], elm["species"]) == ("Ulmus", 1, [])
    assert "planted" not in beech and "height_m" not in elm
    assert (
        stats["species"],
        stats["unnamed"],
        stats["most"]["species"],
        stats["up_to"]["species"],
    ) == (2, 1, 1, 1)
    assert stats["recent"]["trees"] == 2
    assert "Ulmus 'Commelin'" not in stats["names"]


def test_a_cell_tells_its_mixture_and_places_with_few_trees_stay_empty() -> None:
    trees = park_trees()
    trees["geometry"] = Point(0, 0)  # all in one place, so in one cell
    cells = kinds.areas(trees, box(-500, -500, 500, 500), 10_000, 8)
    assert cells[["trees", "genus_1", "percent_1", "genera", "species"]].values.tolist() == [
        [8, "Quercus", 75, 3, 2]
    ]
    trees["geometry"] = [Point(300 * i, 0) for i in range(8)]
    with pytest.raises(ValueError):  # nothing to show is an error, not an empty layer on the map
        kinds.areas(trees, box(-500, -500, 5000, 500), 10_000, 2)
