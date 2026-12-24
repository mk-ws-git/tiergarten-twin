import geopandas as gpd
from shapely.geometry import LineString, MultiPoint, Point

from tiergarten import lamps, settings

CFG = settings.load()["lamps"]


def raw(*rows: tuple) -> gpd.GeoDataFrame:
    names = (
        "symbolnr",
        "status",
        "strasse",
        "rotation",
        "betriebsart",
        "leuchtstelle",
        "geometry",
    )
    return gpd.GeoDataFrame(
        [dict(zip(names, row)) for row in rows], geometry="geometry", crs="EPSG:25833"
    )


def lamp(
    symbol: int = 1003,
    state: str = "In Betrieb",
    street: str = "Bremer Weg",
    x: float = 388000,
    power: str = "Strom",
) -> tuple:
    return symbol, state, street, 85.4, power, f"{symbol}-{x}", MultiPoint([(x, 5819500)])


def test_only_posts_in_the_open_stay() -> None:
    found = lamps.register(
        raw(
            lamp(),
            lamp(1101),
            lamp(1013),
            lamp(state="zeitw. Demontiert"),
            lamp(street="Tunnel Tiergarten"),
        ),
        CFG,
    )
    assert found["kind"].tolist() == ["Lamp on top of a post"]
    assert found.geometry.iloc[0] == Point(388000, 5819500) and found["turn"].iloc[0] == 85


def test_state_and_the_twin_lamps_of_the_axis() -> None:
    street = "Straße des 17. Juni"
    found = lamps.register(
        raw(
            lamp(1006, street=street, x=386500),
            lamp(1006, street=street),
            lamp(1055, "Ausser Betrieb", power="Gas"),
            lamp(state="In Betrieb (VS)"),
        ),
        CFG,
    )
    assert found["design"].tolist() == ["axis", "twin", "gas", "top"]
    assert found["state"].tolist() == ["In use", "In use", "Out of use", "In use"]


def test_a_lamp_in_both_sources_counts_once_and_height_follows_the_place() -> None:
    known = lamps.register(raw(lamp()), CFG)
    mapped = gpd.GeoDataFrame(
        {"osm_id": ["n1", "n2"]},
        geometry=[Point(388003, 5819500), Point(388040, 5819500)],
        crs="EPSG:25833",
    )
    both = lamps.combine(known, mapped, 6)
    assert both["source"].tolist() == ["Berlin lighting register", "OpenStreetMap"]
    road = gpd.GeoDataFrame(
        geometry=[LineString([(388045, 5819400), (388045, 5819600)])], crs="EPSG:25833"
    )
    assert lamps.heights(both, road, {"top": [4, 5]}, 14).tolist() == [4, 5]
