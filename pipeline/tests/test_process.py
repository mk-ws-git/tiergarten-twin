"""Small hand-made shapes with known answers, so a wrong calculation is obvious."""

from pathlib import Path

import geopandas as gpd
import pytest
from shapely.geometry import LineString, Point, Polygon, box

from tiergarten import check, export, process

CRS = "EPSG:25833"


def frame(rows: list[dict]) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(rows, geometry="geometry", crs=CRS)


def trees(points: list[tuple[float, float]]) -> gpd.GeoDataFrame:
    return frame(
        [
            {
                "tree_id": str(i),
                "height_m": 20.0,
                "crown_m": 8.0,
                "trunk_cm": 150.0,
                "planted": 1960.0,
                "geometry": p,
            }
            for i, p in enumerate(points)
        ]
    )


def layers(**extra: gpd.GeoDataFrame) -> dict[str, gpd.GeoDataFrame]:
    x, y = 388000, 5819000
    park = box(x, y, x + 100, y + 100)
    base = {
        "boundary": frame([{"name": "Park", "osm_id": "r1", "geometry": park}]),
        "water": frame([{"osm_id": "w1", "geometry": box(x, y, x + 50, y + 100)}]),
        # overlaps the water by 10 x 100 m, which must not be counted twice
        "vegetation": frame(
            [{"osm_id": "w2", "cover": "woodland", "geometry": box(x + 40, y, x + 80, y + 100)}]
        ),
        "trees": trees([Point(x + 5, y + 5)]),
    }
    return base | extra


def test_land_cover_does_not_double_count() -> None:
    cover = process.land_cover(layers())
    assert cover["water"] == pytest.approx(5000)
    assert cover["woodland"] == pytest.approx(3000)
    assert cover["other"] == pytest.approx(2000)
    assert sum(cover.values()) == pytest.approx(10000)


def test_clip_cuts_lines_at_the_boundary() -> None:
    line = frame([{"osm_id": "w1", "geometry": LineString([(-50, 5), (50, 5)])}])
    out = process.clip(line, box(0, 0, 100, 10), ("LineString",))
    assert out.length.sum() == pytest.approx(50)


def test_surface_is_split_and_gaps_stay_unknown() -> None:
    segment = frame(
        [
            {
                "name": None,
                "kind": "footway",
                "osm_id": "w1",
                "osm_updated": "2026-01-01",
                "road_surface": [{"value": "paved", "between": [0.0, 0.25]}],
                "geometry": LineString([(0, 0), (100, 0)]),
            }
        ]
    )
    out = process.split_by_surface(segment)
    lengths = dict(zip(out["surface"].where(out["surface"].notna(), "unknown"), out.length))
    assert lengths == pytest.approx({"paved": 25, "unknown": 75})


def test_checks_accept_good_data_and_reject_bad() -> None:
    good = layers()
    assert check.check_layers(good, process.land_cover(good)) == []
    outside = frame([{"osm_id": "w2", "cover": "woodland", "geometry": box(0, 0, 10, 10)}])
    bowtie = frame(
        [
            {
                "osm_id": "w1",
                "geometry": Polygon(
                    [(388000, 5819000), (388010, 5819010), (388010, 5819000), (388000, 5819010)]
                ),
            }
        ]
    )
    bad = layers(vegetation=outside, water=bowtie)
    problems = " ".join(check.check_layers(bad, process.land_cover(good)))
    assert "outside the park" in problems and "invalid" in problems


def test_geojson_is_lon_lat_and_omits_missing_values(tmp_path: Path) -> None:
    import json

    trees = frame([{"osm_id": "n1", "species": None, "geometry": Point(388000, 5819500)}])
    export.to_geojson(trees, tmp_path / "t.json", "EPSG:4326")
    feature = json.loads((tmp_path / "t.json").read_text())["features"][0]
    lon, lat = feature["geometry"]["coordinates"]
    assert 13.3 < lon < 13.4 and 52.5 < lat < 52.53
    assert "species" not in feature["properties"]


def test_register_zero_becomes_missing_and_outside_trees_are_dropped() -> None:
    row = {
        "pitid": "a",
        "standortnr": "1",
        "art_dtsch": "Eiche",
        "art_bot": "Quercus robur",
        "gattung": "Quercus",
        "pflanzjahr": "1950",
        "baumhoehe": 20.0,
        "kronedurch": 0.0,
        "stammumfg": 100,
    }
    raw = frame([row | {"geometry": Point(5, 5)}, row | {"pitid": "b", "geometry": Point(50, 50)}])
    out = process.register_trees(raw, box(0, 0, 10, 10))
    assert list(out["tree_id"]) == ["a"]
    assert out["planted"].iloc[0] == 1950 and out["crown_m"].isna().all()


def test_gap_is_woodland_far_from_every_registered_tree() -> None:
    wood = frame([{"cover": "woodland", "geometry": box(0, 0, 200, 100)}])
    gaps = process.register_gaps(wood, trees([Point(0, y) for y in range(0, 101, 10)]))
    assert gaps.area.sum() == pytest.approx(170 * 100, rel=0.02)


def test_terrain_grid_slope_and_encoding() -> None:
    import numpy as np

    from tiergarten import terrain

    y, x = np.mgrid[0.5:20, 0.5:20]
    order = np.random.default_rng(1).permutation(x.size)  # file order must not matter
    z = 30 + 0.10 * x  # rises 10 cm per metre
    grid = terrain.points_to_grid(x.ravel()[order], y.ravel()[order], z.ravel()[order], 0, 20, 20)
    assert grid[0, -1] == pytest.approx(31.95) and grid[0, 0] == pytest.approx(30.05)
    assert terrain.slope_percent(grid, 5) == pytest.approx(10, abs=0.01)
    r, g, b = terrain.encode_terrarium(grid).astype(float)
    assert (r * 256 + g + b / 256 - 32768) == pytest.approx(grid, abs=1 / 64)


def test_canopy_counts_missing_cells_as_no_vegetation() -> None:
    import numpy as np

    from tiergarten import canopy

    heights = np.array([[np.nan, 2.0], [5.0, 20.0]])
    everywhere = np.ones((2, 2), dtype=bool)
    assert canopy.share_at_least(heights, everywhere, 5) == 50
    assert canopy.share_at_least(heights, everywhere, 1) == 75


def test_canopy_build_reads_decimetres(tmp_path: Path) -> None:
    import numpy as np
    import rasterio
    from rasterio.transform import from_origin

    from tiergarten import canopy

    raw = np.full((100, 100), 65535, dtype="uint16")
    raw[:, :30], raw[:, 30:50] = 180, 30  # 18 m trees, 3 m shrubs, rest empty
    with rasterio.open(
        tmp_path / "vegetation_height_dm.tif",
        "w",
        driver="GTiff",
        count=1,
        height=100,
        width=100,
        dtype="uint16",
        nodata=65535,
        crs=CRS,
        transform=from_origin(388000, 5819100, 1, 1),
    ) as dst:
        dst.write(raw, 1)
    park = box(388000, 5819000, 388100, 5819100)
    gaps = frame([{"geometry": box(388000, 5819000, 388060, 5819100)}])
    cfg = {"canopy_from_m": 5, "compare_from_m": 3, "flown": "August 2020"}
    stats, _ = canopy.build(tmp_path, cfg, park, gaps, tmp_path)
    assert (stats["canopy_percent"], stats["compare_percent"], stats["gap_canopy_percent"]) == (
        30,
        50,
        50,
    )
    assert [c["percent"] for c in stats["height_classes"]] == [0, 20, 0, 30, 0]
