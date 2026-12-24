"""Plants, animals and fungi that people reported in the park on iNaturalist.

The records come from GBIF, the international register of species records, which republishes one
part of iNaturalist: sightings with a photo or sound, whose species at least two people agree on
("research grade"), and which the observer has put under an open licence.

Sightings that nobody has confirmed yet are not in GBIF. They come from iNaturalist itself and stay
marked as unconfirmed, so that the map can keep them apart.

Left out here:
- records whose position iNaturalist blurred, to protect the species or because the observer asked
  for it
- records whose stated accuracy is worse than `accuracy_m`, because they may lie outside the park
- everything outside the park outline

The result shows where people looked and reported. It is no census: a gap is not an absence.
"""

import gzip
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.parse import urlencode

import geopandas as gpd
from shapely.geometry.base import BaseGeometry

from .leafdates import fetch  # tries again when a connection drops

PAGE = 300  # the most that GBIF gives at once
OFFSET_LIMIT = 100_000  # and the furthest it lets anyone page
CATALOGUE = (
    "7ddf754f-d193-4cc9-b351-99906754a03b"  # Catalogue of Life, newer names than GBIF's own list
)
KEEP = (
    "key",
    "decimalLatitude",
    "decimalLongitude",
    "coordinateUncertaintyInMeters",
    "informationWithheld",
    "eventDate",
    "license",
    "rightsHolder",
    "recordedBy",
    "catalogNumber",
    "media",
    "taxonKey",
    "acceptedTaxonKey",
    "kingdom",
    "class",
    "species",
    "scientificName",
    "taxonRank",
    "lastCrawled",
)
WIDE_RANKS = ("KINGDOM", "PHYLUM", "CLASS", "ORDER", "FAMILY", "GENUS")
GROUPS = ("plants", "birds", "insects", "animals", "fungi")
LICENCES = {
    "zero": "CC0",
    "by": "CC BY",
    "by-nc": "CC BY-NC",
    "by-sa": "CC BY-SA",
    "by-nd": "CC BY-ND",
    "by-nc-sa": "CC BY-NC-SA",
    "by-nc-nd": "CC BY-NC-ND",
}


def _get(url: str) -> dict:
    with fetch(url) as reply:
        body = reply.read()
        if reply.headers.get("Content-Encoding") == "gzip":
            body = gzip.decompress(body)
    return json.loads(body)


def _slim(record: dict) -> dict:
    slim = {k: record[k] for k in KEEP if k in record}
    slim["catalogue"] = record.get("classifications", {}).get(CATALOGUE)
    return slim


def download(cfg: dict, box: tuple, out_dir: Path, force: bool = False) -> None:
    """All records in the box around the park, then the common names of their species."""
    target = out_dir / "records.json"
    if target.exists() and not force:
        print("  sightings: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    west, south, east, north = box
    where = {
        "datasetKey": cfg["dataset"],
        "decimalLatitude": f"{south:.5f},{north:.5f}",
        "decimalLongitude": f"{west:.5f},{east:.5f}",
    }

    def page(offset: int, size: int = PAGE) -> dict:
        answer = _get(
            f"{cfg['url']}occurrence/search?{urlencode(where | {'limit': size, 'offset': offset})}"
        )
        answer["results"] = [_slim(r) for r in answer["results"]]
        return answer

    total = page(0, 0)["count"]
    if total > OFFSET_LIMIT:
        raise RuntimeError(
            f"sightings: {total} records are more than GBIF lets anyone page through"
        )
    with ThreadPoolExecutor(6) as pool:
        records = [
            r for answer in pool.map(page, range(0, total, PAGE)) for r in answer["results"]
        ]
        if len({r["key"] for r in records}) != total:
            raise RuntimeError(
                f"sightings: GBIF has {total} records, received {len({r['key'] for r in records})}"
            )
        taxa = sorted({taxon_key(r) for r in records})
        names = dict(zip(taxa, pool.map(lambda key: common_names(cfg["url"], key), taxa)))
    target.write_text(
        json.dumps(
            {"downloaded": date.today().isoformat(), "records": records, "names": names},
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print(f"  sightings: {total} records, {len(taxa)} kinds")


def taxon_key(record: dict) -> int:
    """Names hang on the accepted name. A synonym has none of its own."""
    return record.get("acceptedTaxonKey", record["taxonKey"])


def download_unconfirmed(cfg: dict, box: tuple, out_dir: Path, force: bool = False) -> None:
    """Download openly licensed records that still need a second opinion, page by page."""
    target = out_dir / "unconfirmed.json"
    if target.exists() and not force:
        print("  unconfirmed sightings: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    west, south, east, north = box
    where = {
        "swlng": west,
        "swlat": south,
        "nelng": east,
        "nelat": north,
        "quality_grade": "needs_id",
        "license": ",".join(["cc0", *(f"cc-{code}" for code in LICENCES if code != "zero")]),
        "order_by": "id",
        "order": "asc",
        "per_page": 200,
    }

    def everything(locale: str) -> list[dict]:
        found, last, total = [], 0, None
        while True:
            answer = _get(
                f"{cfg['inaturalist_url']}observations?"
                + urlencode(where | {"id_above": last, "locale": locale})
            )
            total = answer["total_results"] if total is None else total
            if not answer["results"]:
                break
            found += answer["results"]
            last = answer["results"][-1]["id"]
            time.sleep(1)
        # Someone may add or confirm a sighting in the meantime, so a few more or less are no error
        if abs(len(found) - total) > 0.01 * total + 5:
            raise RuntimeError(
                f"sightings: iNaturalist has {total} unconfirmed records, received {len(found)}"
            )
        return found

    german = {
        r["id"]: (r.get("taxon") or {}).get("preferred_common_name") for r in everything("de")
    }
    records = [unconfirmed(r, german.get(r["id"])) for r in everything("en") if r.get("taxon")]
    target.write_text(
        json.dumps(
            {"downloaded": date.today().isoformat(), "records": records}, ensure_ascii=False
        ),
        encoding="utf-8",
    )
    print(f"  unconfirmed sightings: {len(records)} records")


def download_portraits(cfg: dict, box: tuple, out_dir: Path, force: bool = False) -> None:
    """Download the photo that iNaturalist's members chose for each kind."""
    target = out_dir / "portraits.json"
    if target.exists() and not force:
        print("  species photos: already downloaded")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    west, south, east, north = box
    where = {"swlng": west, "swlat": south, "nelng": east, "nelat": north, "per_page": 500}
    found, page, total = {}, 1, None
    while total is None or len(found) < total:
        answer = _get(
            f"{cfg['inaturalist_url']}observations/species_counts?"
            + urlencode(where | {"page": page})
        )
        total = answer["total_results"]
        if not answer["results"]:
            break
        for r in answer["results"]:
            photo = r["taxon"].get("default_photo") or {}
            found[r["taxon"]["name"]] = {
                k: photo.get(k) for k in ("url", "license_code", "attribution_name", "attribution")
            }
        page += 1
        time.sleep(1)
    target.write_text(json.dumps(found, ensure_ascii=False), encoding="utf-8")
    print(f"  species photos: {len(found)} kinds")


def unconfirmed(r: dict, german: str | None) -> dict:
    """Put a record of iNaturalist into the words that GBIF uses."""
    kind, person = r["taxon"], r["user"].get("name") or r["user"]["login"]
    iconic = kind.get("iconic_taxon_name")
    lon, lat = r["geojson"]["coordinates"]
    record = {
        "key": r["id"],
        "catalogNumber": str(r["id"]),
        "decimalLongitude": lon,
        "decimalLatitude": lat,
        "eventDate": r.get("observed_on") or "",
        "license": address(r.get("license_code")),
        "rightsHolder": person,
        "scientificName": kind["name"],
        "rank_level": kind["rank_level"],
        "unconfirmed": True,
        "kingdom": iconic
        if iconic in ("Plantae", "Fungi", "Protozoa", "Chromista", None)
        else "Animalia",
        "class": iconic,
        "common": {"en": kind.get("preferred_common_name"), "de": german},
        "media": [
            {
                "type": "StillImage",
                "license": address(p.get("license_code")),
                "rightsHolder": person,
                "identifier": p["url"],
            }
            for p in r.get("photos", [])
        ],
    }
    if r.get("positional_accuracy") is not None:
        record["coordinateUncertaintyInMeters"] = r["positional_accuracy"]
    if r.get("obscured"):
        record["informationWithheld"] = "blurred"
    return record


def address(code: str | None) -> str | None:
    """Turn iNaturalist's licence code into the address that GBIF gives."""
    if code == "cc0":
        return "https://creativecommons.org/publicdomain/zero/1.0/"
    return (
        f"https://creativecommons.org/licenses/{code.removeprefix('cc-')}/4.0/"
        if code and code.startswith("cc-")
        else None
    )


def common_names(url: str, taxon: int) -> dict:
    """Return the English and German name in most of GBIF's checklists. ß wins over Swiss ss."""
    entries = _get(f"{url}species/{taxon}/vernacularNames?limit=300")["results"]
    found = {}
    for code, short in (("eng", "en"), ("deu", "de")):
        names = [e["vernacularName"].strip() for e in entries if e.get("language") == code]
        if names:
            best = Counter(n.casefold() for n in names).most_common(1)[0][0]
            found[short] = max((n for n in names if n.casefold() == best), key=lambda n: "ß" in n)
    return found


def licence(url: str | None) -> str | None:
    """'http://creativecommons.org/licenses/by-nc/4.0/' -> 'CC BY-NC'.

    Anything else counts as not open.
    """
    if not url or "creativecommons.org" not in url:
        return None
    part = url.split("creativecommons.org/")[1].split("/")
    return LICENCES.get(part[1]) if len(part) > 1 else None


def changeable(terms: str | None) -> bool:
    """Tell whether a licence allows cut-out photos and shortened records."""
    return terms is not None and "ND" not in terms


def group_of(kingdom: str | None, class_name: str | None) -> str | None:
    """Return our group for a kingdom and class."""
    if kingdom == "Plantae":
        return "plants"
    if kingdom == "Fungi":
        return "fungi"
    if kingdom == "Animalia":
        return {"Aves": "birds", "Insecta": "insects"}.get(class_name, "animals")
    return None


def taxon(record: dict) -> tuple[str, str | None]:
    """Scientific name without author, and the group. Prefers the newer catalogue."""
    usage = (record.get("catalogue") or {}).get("acceptedUsage") or (
        record.get("catalogue") or {}
    ).get("usage")
    if usage:
        lineage = {
            step["rank"]: step["name"] for step in record["catalogue"].get("classification", [])
        }
        name = (
            lineage.get("SPECIES")
            or usage["name"].removesuffix(usage.get("authorship") or "").strip()
        )
        return name, group_of(lineage.get("KINGDOM"), lineage.get("CLASS"))
    return record.get("species") or record["scientificName"], group_of(
        record.get("kingdom"), record.get("class")
    )


def select(
    records: list[dict], park: BaseGeometry, crs: str, accuracy_m: float
) -> tuple[list[dict], dict]:
    """Return the records that surely lie in the park, and why others were left out."""
    points = gpd.GeoSeries.from_xy(
        [r["decimalLongitude"] for r in records],
        [r["decimalLatitude"] for r in records],
        crs="EPSG:4326",
    ).to_crs(crs)
    kept, left_out = (
        [],
        Counter(blurred=0, inaccurate=0, no_licence=0, no_changes=0, other_kingdom=0),
    )
    for record, inside in zip(records, points.within(park)):
        if not inside:
            continue
        if record.get("informationWithheld"):
            left_out["blurred"] += 1
        elif record.get("coordinateUncertaintyInMeters", 0) > accuracy_m:
            left_out["inaccurate"] += 1
        elif licence(record.get("license")) is None:
            left_out["no_licence"] += 1
        elif not changeable(licence(record["license"])):
            left_out["no_changes"] += 1
        elif taxon(record)[1] is None:
            left_out["other_kingdom"] += 1
        else:
            kept.append(record)
    return kept, dict(left_out)


def photo_of(record: dict) -> tuple[str, str, str] | None:
    """Return the first openly licensed photo, its licence and its author."""
    for item in record.get("media", []):
        terms, address = licence(item.get("license")), item.get("identifier", "")
        if item.get("type") == "StillImage" and terms and "inaturalist-open-data" in address:
            number, file = address.split("/")[-2:]
            return (
                f"{number}.{file.rsplit('.', 1)[1]}",
                terms,
                item.get("rightsHolder") or item.get("creator") or "",
            )
    return None


def compact(records: list[dict], names: dict, own_names: dict) -> dict:
    """List species, people and licences once each, and one short row per sighting.

    web/src/sightings/sightings.ts reads the rows.
    """
    species, species_index, people, licences = {}, {}, {}, {}
    records = sorted(records, key=lambda r: "unconfirmed" in r)  # confirmed names win

    def number(table: dict, key: str) -> int:
        return table.setdefault(key, len(table))

    for r in records:
        name, group = taxon(r)
        if name not in species:
            # GBIF's own list sometimes knows only the genus. Its common
            # name would then be too wide
            exact = r.get("taxonRank") not in WIDE_RANKS
            common = (
                own_names.get(name)
                or r.get("common")
                or (names.get(str(taxon_key(r)), {}) if exact else {})
            )
            species_index[name] = len(species)
            species[name] = [name, common.get("en"), common.get("de"), GROUPS.index(group)]

    rows = []
    for r in sorted(records, key=lambda r: (r.get("eventDate", ""), r["key"])):
        name = taxon(r)[0]
        photo = photo_of(r)
        accuracy = r.get("coordinateUncertaintyInMeters")
        rows.append(
            [
                round(r["decimalLongitude"], 6),
                round(r["decimalLatitude"], 6),
                species_index[name],
                r.get("eventDate", "")[:10],
                number(people, r.get("rightsHolder") or r.get("recordedBy") or ""),
                number(licences, licence(r["license"])),
                int(r["catalogNumber"]),
                None if accuracy is None else round(accuracy),
                photo and photo[0],
                photo and number(licences, photo[1]),
                photo and number(people, photo[2]),
                int("unconfirmed" in r),
            ]
        )
    return {
        "species": list(species.values()),
        "people": list(people),
        "licences": list(licences),
        "sightings": rows,
    }


def add_portraits(result: dict, portraits: dict) -> None:
    """Give each kind a photo for its pin: [photo, licence, author], or None.

    Pins show a round cutout, which a "no derivatives" licence does not allow. Where the usual
    photo has such a licence or none, the newest confirmed photo from the park takes its place.
    """

    def number(table: list, value: str) -> int:
        if value not in table:
            table.append(value)
        return table.index(value)

    newest = {
        row[2]: [row[8], row[9], row[10]]
        for row in result["sightings"]
        if row[8] and not row[-1] and changeable(result["licences"][row[9]])
    }
    for index, kind in enumerate(result["species"]):
        photo = portraits.get(kind[0]) or {}
        terms = licence(address(photo.get("license_code")))
        if changeable(terms) and "inaturalist-open-data" in (photo.get("url") or ""):
            number_and_file = photo["url"].split("/")[-2:]
            kind.append(
                [
                    f"{number_and_file[0]}.{number_and_file[1].rsplit('.', 1)[1]}",
                    number(result["licences"], terms),
                    number(
                        result["people"], photo.get("attribution_name") or photo["attribution"]
                    ),
                ]
            )
        else:
            kind.append(newest.get(index))


def build(cfg: dict, park: BaseGeometry, crs: str, raw_dir: Path, web: Path) -> dict:
    """Write all sightings in the park with their figures."""
    raw = json.loads((raw_dir / "records.json").read_text(encoding="utf-8"))
    kept, left_out = select(raw["records"], park, crs, cfg["accuracy_m"])
    more = json.loads((raw_dir / "unconfirmed.json").read_text(encoding="utf-8"))
    known = {r["catalogNumber"] for r in raw["records"]}  # confirmed since, or the other way round
    named = [
        r
        for r in more["records"]
        if r["catalogNumber"] not in known
        and r["eventDate"]
        and r["rank_level"] <= cfg["widest_rank_level"]
    ]
    extra, extra_left_out = select(named, park, crs, cfg["accuracy_m"])
    result = compact(kept + extra, raw["names"], cfg["names"])
    add_portraits(result, json.loads((raw_dir / "portraits.json").read_text(encoding="utf-8")))
    sure = [row for row in result["sightings"] if not row[-1]]
    kinds_seen = {row[2] for row in sure}
    counts = Counter(GROUPS[result["species"][row[2]][3]] for row in sure)
    kinds = Counter(GROUPS[result["species"][i][3]] for i in kinds_seen)
    stats = {
        "downloaded": raw["downloaded"],
        "register_updated": max(r["lastCrawled"] for r in raw["records"])[:10],
        "accuracy_m": cfg["accuracy_m"],
        "sightings": len(kept),
        "species": len(kinds_seen),
        "observers": len({row[4] for row in sure}),
        "accuracy_unknown": sum(row[7] is None for row in sure),
        "groups": {g: {"sightings": counts[g], "species": kinds[g]} for g in GROUPS},
        "left_out": left_out,
        "unconfirmed": {
            "downloaded": more["downloaded"],
            "sightings": len(extra),
            "left_out": extra_left_out,
        },
    }
    (web / "sightings.json").write_text(
        json.dumps({"stats": stats} | result, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return stats
