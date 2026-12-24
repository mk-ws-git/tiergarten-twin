"""Typical leaf dates near the park, observed for the German Weather Service (DWD).

Prints the median day of the year per species and phase for web/src/live/seasons.ts. Run: python -m
tiergarten.leafdates The files are large (about 600 MB unpacked), so they are read as a stream and
not kept.
"""

import gzip
import math
import statistics
import time
import urllib.error
import urllib.request
from collections.abc import Iterator
from http.client import HTTPResponse

CDC = "https://opendata.dwd.de/climate_environment/CDC"
STATIONS = f"{CDC}/help/PH_Beschreibung_Phaenologie_Stationen_Jahresmelder.txt"
PLANTS = (
    f"{CDC}/observations_germany/phenology/annual_reporters/wild/historical/"
    "PH_Jahresmelder_Wildwachsende_Pflanze_"
)
SPECIES = {
    "Pedunculate oak": "Stiel-Eiche_1925_2024",
    "Beech": "Rotbuche_1925_2024",
    "Silver birch": "Haenge-Birke_1930_2024",
    "Horse chestnut": "Rosskastanie_1925_2024",
    "European larch": "Europaeische-Laerche_1928_2024",
    "Ash": "Esche_1940_2024",
    "Black alder": "Schwarz-Erle_1936_2024",
}
# DWD phase numbers; larch needles have their own
PHASES = {4: "unfold", 61: "unfold", 31: "coloured", 63: "coloured", 32: "fallen", 64: "fallen"}
PARK = (52.5145, 13.35)
RADIUS_KM = 75
YEARS = range(2009, 2024)
SOUND = "1"  # quality byte of values without objection


def fetch(url: str) -> HTTPResponse:
    """Open an address, with a few tries, because the server now and then drops a connection."""
    request = urllib.request.Request(url, headers={"Accept-Encoding": "gzip"})
    for wait in (1, 2, 4, 8):
        try:
            return urllib.request.urlopen(request, timeout=120)
        except urllib.error.HTTPError:
            raise
        except urllib.error.URLError:
            time.sleep(wait)
    return urllib.request.urlopen(request, timeout=120)


def rows(url: str) -> Iterator[list[str]]:
    """Read a table of the weather service line by line."""
    with fetch(url) as reply:
        stream = (
            gzip.GzipFile(fileobj=reply)
            if reply.headers.get("Content-Encoding") == "gzip"
            else reply
        )
        for line in stream:
            yield [cell.strip() for cell in line.decode("latin-1").split(";")]


def near(lat: float, lon: float) -> bool:
    """Tell whether a station is close enough to the park."""
    north = (lat - PARK[0]) * 111.2
    east = (lon - PARK[1]) * 111.2 * math.cos(math.radians(PARK[0]))
    return math.hypot(north, east) <= RADIUS_KM


def main() -> None:
    """Print the usual leaf dates of each kind of tree."""
    stations = {
        int(r[0]) for r in rows(STATIONS) if r[0].isdigit() and near(float(r[2]), float(r[3]))
    }
    for species, name in SPECIES.items():
        days: dict[str, list[int]] = {"unfold": [], "coloured": [], "fallen": []}
        for r in rows(f"{PLANTS}{name}_hist.txt"):
            if (
                not r[0].isdigit()
                or int(r[0]) not in stations
                or int(r[1]) not in YEARS
                or r[6] != SOUND
            ):
                continue
            if phase := PHASES.get(int(r[4])):
                days[phase].append(int(r[7]))
        print(
            species,
            {phase: (round(statistics.median(d)), len(d)) for phase, d in days.items() if d},
        )


if __name__ == "__main__":
    main()
