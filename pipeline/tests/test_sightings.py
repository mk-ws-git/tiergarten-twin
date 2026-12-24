from shapely.geometry import box

from tiergarten import sightings

CRS = "EPSG:25833"
PARK = box(388000, 5819000, 389000, 5820000)  # around 13.36 E, 52.514 N
BY_NC = "http://creativecommons.org/licenses/by-nc/4.0/legalcode"


def record(key: int = 1, lon: float = 13.36, lat: float = 52.514, **more: object) -> dict:
    return {
        "key": key,
        "decimalLongitude": lon,
        "decimalLatitude": lat,
        "license": BY_NC,
        "taxonKey": 7,
        "kingdom": "Animalia",
        "class": "Aves",
        "species": "Aix galericulata",
        "scientificName": "Aix galericulata (L.)",
        "taxonRank": "SPECIES",
        "eventDate": "2025-05-01T10:00:00",
        "rightsHolder": "Ada",
        "catalogNumber": "99",
    } | more


def test_licences_are_read_from_their_address() -> None:
    assert sightings.licence(BY_NC) == "CC BY-NC"
    assert sightings.licence("http://creativecommons.org/publicdomain/zero/1.0/legalcode") == "CC0"
    assert sightings.licence("All rights reserved") is None
    assert sightings.licence(None) is None


def test_only_sure_positions_inside_the_park_stay() -> None:
    records = [
        record(1),
        record(2, coordinateUncertaintyInMeters=100.0),
        record(3, coordinateUncertaintyInMeters=101.0),
        record(4, informationWithheld="Coordinate uncertainty increased to 26036m"),
        record(5, lon=13.40),
        record(6, license="All rights reserved"),
        record(8, license=BY_NC.replace("by-nc", "by-nc-nd")),
        record(7, kingdom="Protozoa"),
    ]
    kept, left_out = sightings.select(records, PARK, CRS, 100)
    assert [r["key"] for r in kept] == [1, 2]
    assert left_out == {
        "blurred": 1,
        "inaccurate": 1,
        "no_licence": 1,
        "no_changes": 1,
        "other_kingdom": 1,
    }


def test_the_newer_catalogue_names_the_species_and_its_group() -> None:
    lineage = [
        {"rank": "KINGDOM", "name": "Animalia"},
        {"rank": "CLASS", "name": "Aves"},
        {"rank": "SPECIES", "name": "Astur gentilis"},
    ]
    hawk = record(
        species=None,
        scientificName="Astur",
        taxonRank="GENUS",
        catalogue={
            "usage": {"name": "Astur gentilis (Linnaeus, 1758)"},
            "classification": lineage,
        },
    )
    assert sightings.taxon(hawk) == ("Astur gentilis", "birds")
    # The common name of the genus would be wrong for the species, unless the settings give one
    names = {"7": {"en": "Goshawks and Allies"}}
    assert sightings.compact([hawk], names, {})["species"] == [["Astur gentilis", None, None, 1]]
    assert (
        sightings.compact([hawk], names, {"Astur gentilis": {"en": "Goshawk"}})["species"][0][1]
        == "Goshawk"
    )


def test_rows_run_by_date_and_name_everyone_once() -> None:
    photo = {
        "type": "StillImage",
        "license": BY_NC,
        "rightsHolder": "Ada",
        "identifier": "https://inaturalist-open-data.s3.amazonaws.com/photos/123/original.jpeg",
    }
    closed = photo | {"license": "All rights reserved"}
    result = sightings.compact(
        [record(2, eventDate="2026-01-02", media=[closed, photo]), record(1)],
        {"7": {"en": "Mandarin Duck"}},
        {},
    )
    assert [row[3] for row in result["sightings"]] == ["2025-05-01", "2026-01-02"]
    assert result["people"] == ["Ada"] and len(result["species"]) == 1
    assert result["sightings"][0][7:] == [None, None, None, None, 0]
    assert result["sightings"][1][8:] == ["123.jpeg", 0, 0, 0]


def test_unconfirmed_records_are_translated_and_marked() -> None:
    person = {"login": "ada", "name": None}
    kind = {
        "name": "Aix",
        "rank_level": 20,
        "iconic_taxon_name": "Aves",
        "preferred_common_name": "Wood Ducks",
    }
    raw = {
        "id": 5,
        "geojson": {"coordinates": [13.36, 52.514]},
        "observed_on": "2026-02-03",
        "license_code": "cc-by-nc",
        "user": person,
        "taxon": kind,
        "positional_accuracy": 12,
        "obscured": False,
        "photos": [
            {
                "license_code": "cc0",
                "url": "https://inaturalist-open-data.s3.amazonaws.com/photos/9/square.jpg",
            }
        ],
    }
    both = [
        sightings.unconfirmed(raw, "Glanzenten"),
        sightings.unconfirmed(raw | {"obscured": True}, None),
    ]
    kept, _ = sightings.select(both, PARK, CRS, 100)
    result = sightings.compact(kept + [record(1)], {"7": {"en": "Mandarin Duck"}}, {})
    assert result["species"] == [
        ["Aix galericulata", "Mandarin Duck", None, 1],
        ["Aix", "Wood Ducks", "Glanzenten", 1],
    ]
    assert [row[-1] for row in result["sightings"]] == [0, 1]
    assert result["sightings"][1][7:9] == [12, "9.jpg"] and "ada" in result["people"]


def test_each_kind_gets_a_photo_that_may_be_cut_out() -> None:
    own = {
        "type": "StillImage",
        "license": BY_NC,
        "rightsHolder": "Ada",
        "identifier": "https://inaturalist-open-data.s3.amazonaws.com/photos/123/original.jpeg",
    }
    usual = {
        "url": "https://inaturalist-open-data.s3.amazonaws.com/photos/9/square.jpg",
        "license_code": "cc-by",
        "attribution_name": "Bo",
    }
    result = sightings.compact([record(1, media=[own])], {}, {})
    sightings.add_portraits(result, {"Aix galericulata": usual})
    photo, terms, person = result["species"][0][4]
    assert (photo, result["licences"][terms], result["people"][person]) == ("9.jpg", "CC BY", "Bo")
    for closed in ({"license_code": "cc-by-nc-nd"}, {"license_code": None}):
        result = sightings.compact([record(1, media=[own])], {}, {})
        sightings.add_portraits(result, {"Aix galericulata": usual | closed})
        assert result["species"][0][4] == ["123.jpeg", 0, 0]
    result = sightings.compact([record(1)], {}, {})
    sightings.add_portraits(result, {})
    assert result["species"][0][4] is None
