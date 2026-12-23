"""Builds the data for "Your birthday in space": borders of the constellations, and cities.

See README.md for where the input comes from.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BORDERS = ROOT / "src/core/birthday/constellations.json"
CITIES = ROOT / "public/data/birthday/cities.json"
MIN_PEOPLE = 100_000
# Spelled wrong in the file from astropy. The right names are those of the IAU.
SPELLING = {"Cha": "Chamaeleon", "Oph": "Ophiuchus", "PsA": "Piscis Austrinus"}


def lines(path):
    text = Path(path).read_text(encoding="utf-8")
    return [line for line in text.splitlines() if line.strip() and not line.startswith("#")]


def build_borders(folder):
    names = dict(line.strip().split(maxsplit=1) for line in lines(folder / "constellation_names.dat"))
    names.update(SPELLING)
    borders = []
    for line in lines(folder / "constellation_data_roman87.dat"):
        low, high, south, short = line.split()
        borders.append([float(low), float(high), float(south), short])
    assert len(names) == 88 and len(borders) == 357
    BORDERS.write_text(
        json.dumps({"names": names, "borders": borders}, ensure_ascii=False, separators=(",", ":"))
        + "\n",
        encoding="utf-8",
    )


def build_cities(folder):
    cities = sorted(
        json.loads((folder / "cities15000.json").read_text(encoding="utf-8")).values(),
        key=lambda city: (-city["population"], city["geonameid"]),
    )
    countries = json.loads((folder / "countries.json").read_text(encoding="utf-8"))
    kept, seen = [], set()
    for city in cities:
        # Every country and every time zone has at least its largest city.
        place = (city["countrycode"], city["timezone"])
        if city["population"] >= MIN_PEOPLE or place not in seen:
            kept.append(city)
        seen.add(place)
    zones = sorted({city["timezone"] for city in kept})
    index = {zone: i for i, zone in enumerate(zones)}
    used = sorted({city["countrycode"] for city in kept})
    CITIES.parent.mkdir(parents=True, exist_ok=True)
    CITIES.write_text(
        json.dumps(
            {
                "zones": zones,
                "countries": {code: countries[code]["name"] for code in used if code in countries},
                "cities": [
                    [
                        city["geonameid"],
                        city["name"],
                        city["countrycode"],
                        index[city["timezone"]],
                        round(city["latitude"], 2),
                        round(city["longitude"], 2),
                    ]
                    for city in kept
                ],
            },
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(kept)} cities, {len(zones)} time zones, {len(used)} countries")


if __name__ == "__main__":
    build_borders(Path(sys.argv[1]))
    build_cities(Path(sys.argv[2]))
