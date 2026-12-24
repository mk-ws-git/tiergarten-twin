import geopandas as gpd
import pytest
from shapely.geometry import LineString, Point, box

from tiergarten import habitats

CFG = {"join_m": 2, "min_area_m2": 100, "draw_width_m": 2, "around_m": 100, "longest_reach_m": 300}


def table(*rows: tuple) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        [
            {
                "bt_code": code,
                "bt_name": code,
                "kart_jahr": "2023",
                "kart_methode": "T->L",
                "sized": shape.geom_type == "Polygon",
                "geometry": shape,
            }
            for code, shape in rows
        ],
        geometry="geometry",
        crs="EPSG:25833",
    )


def test_touching_areas_become_one_patch_and_slivers_go() -> None:
    found = habitats.patches(
        table(
            ("081", box(0, 0, 50, 50)),
            ("083", box(51, 0, 100, 50)),
            ("081", box(200, 0, 201, 50)),
            ("051", box(0, 60, 50, 90)),
        ),
        ["08"],
        CFG,
    )
    assert found["area_m2"].tolist() == [50 * 50 + 49 * 50]
    assert found["mapped_parts"].tolist() == [2]


def test_points_and_strips_stay_but_have_no_area() -> None:
    found = habitats.patches(
        table(("02", Point(0, 0)), ("02", LineString([(50, 0), (90, 0)]))), ["02"], CFG
    )
    assert len(found) == 2 and found["area_m2"].isna().all()


def test_links_grow_with_the_distance() -> None:
    shapes = [box(0, 0, 10, 10), box(30, 0, 40, 10), box(100, 0, 110, 10)]
    lines = habitats.shortest_lines(shapes, None, 300)
    assert sorted(line["metres"] for line in lines) == [20, 60]
    assert len(set(habitats.groups(3, lines, 19))) == 3
    assert len(set(habitats.groups(3, lines, 20))) == 2
    assert len(set(habitats.groups(3, lines, 60))) == 1


def test_a_road_is_no_link_and_a_way_around_wins() -> None:
    shapes = [box(0, 0, 10, 10), box(30, 0, 40, 10), box(0, 80, 40, 90)]
    lines = habitats.shortest_lines(shapes, box(18, -50, 22, 20), 300)
    assert [line["blocked"] for line in lines] == [
        False,
        False,
    ]  # both reach the third patch instead
    far = habitats.shortest_lines(shapes[:2], box(18, -50, 22, 20), 300)
    assert far[0]["blocked"] and len(set(habitats.groups(2, far, 300))) == 2


def test_outside_patches_stay_only_as_stepping_stones() -> None:
    chain = [{"a": 0, "b": 1}, {"a": 1, "b": 2}, {"a": 2, "b": 3}]
    assert habitats.prune(chain, {0, 2}) == chain[:2]


def test_area_outside_the_park_is_not_counted() -> None:
    park = box(0, 0, 100, 100)
    kind = {"codes": ["08"], "on_foot": False}
    found, lines = habitats.network(
        table(("08", box(80, 0, 120, 50)), ("08", box(0, 0, 20, 50))), kind, CFG, park, None
    )
    assert found["in_park_m2"].sum() == pytest.approx(2000)
    result = habitats.summary(found, lines, 60)
    assert result["groups"] == 1 and result["largest_percent"] == 100
