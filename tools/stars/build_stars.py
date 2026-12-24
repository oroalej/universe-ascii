"""Pack the stars near the Sun, their planets, and the distances of the stars in the sky.

Usage: python3 tools/stars/build_stars.py <ExoCat votable> <hoshi-stars data/stars.js>
           <d3-celestial data folder>
See README.md for where the inputs come from.
"""

import json
import math
import re
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SKY = ROOT / "public" / "data" / "sky"

LIGHT_YEARS_PER_PC = 3.261563777
AU_PER_SOLAR_RADIUS = 695700 / 149597870.7
SUN_TEMPERATURE = 5772
EARTH_PER_SOLAR_MASS = 332946.05
JD_J2000 = 2451545.0
"""Hipparcos positions, and with them ExoCat's, are for this year."""
EXOCAT_EPOCH = 1991.25
"""Radius of a white dwarf of the usual 0.6 solar masses, in solar radii."""
WHITE_DWARF_RADIUS = 0.0125
SUN_ABSOLUTE_MAGNITUDE = 4.74

"""Bright stars that ExoCat lists by number only, and that lie between the two lists."""
BRIGHT = {
    "HIP 24608": {"name": "Capella", "hd": 34029, "rv": 29.9387, "age": 0.62},
    "HIP 36850 A": {"name": "Castor", "rv": 5.40, "age": 0.29},
    "HIP 57632": {"name": "Denebola", "hd": 102647, "rv": -0.2},
    "HIP 67927": {"name": "Muphrid", "hd": 121370, "rv": -5.254, "age": 2.7},
    "HIP 69673 A": {"name": "Arcturus", "hd": 124897, "rv": -5.19, "age": 7.1},
    "HIP 86032": {"name": "Rasalhague", "hd": 159561, "rv": 12.6, "age": 0.77, "rotation": 0.6},
    "HIP 105199": {"name": "Alderamin", "hd": 203280, "rv": -15.8, "age": 0.99, "rotation": 0.505},
}
"""Names under which some stars of the census are better known."""
ALIASES = {"G 254-29": "Gliese 445", "UCAC4 642-113039": "LSPM J2146+3813"}
"""55 Cancri has a planet b as well as a star B, so the star goes by its other name in links."""
IDS = {"55 Cancri B": "rho1-cancri-b"}
"""Pairs so wide that each star has its own entry. Their own parallaxes put them apart by mistake."""
SAME_DISTANCE = {"55 Cancri B": "55 Cancri", "Struve 2398 B": "Struve 2398 A"}

"""Average days between transits: Ducrot et al. 2020, A&A 640, A112, table 4.

The archive pairs the transit times of that paper with the periods of Agol et al. 2021. Those hold
for one moment only, because the planets pull on each other, and drift by days within ten years.
"""
STEADY_PERIODS = {
    "TRAPPIST-1": {
        "b": 1.51088432,
        "c": 2.42179346,
        "d": 4.04978035,
        "e": 6.09956479,
        "f": 9.20659399,
        "g": 12.3535557,
        "h": 18.7672745,
    }
}


def read_table(name):
    header, *rows = [line.split("|") for line in (HERE / name).read_text().split("\n") if line]
    for row in rows:
        assert len(row) == len(header), (name, row)
    return [dict(zip(header, row)) for row in rows]


def number(text):
    return float(text) if text not in ("", None) else None


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "").replace("+", "-")).strip("-")


def direction(ra, dec):
    ra, dec = math.radians(ra), math.radians(dec)
    return (math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec))


def apart(a, b):
    """Angle between two (ra, dec), arcseconds."""
    chord = math.dist(direction(*a), direction(*b))
    return math.degrees(2 * math.asin(min(1, chord / 2))) * 3600


def read_constellations(folder):
    """Outlines of the 88 constellations at J2000, and their names."""
    load = lambda name: json.loads((Path(folder) / name).read_text())["features"]
    names = {f["id"][:3]: f["properties"]["name"] for f in load("constellations.json")}
    # Its two halves share one name.
    names["Ser"] = "Serpens"
    return [(names[f["id"][:3]], f["geometry"]["coordinates"][0]) for f in load("constellations.bounds.json")]


def constellation(outlines, ra, dec):
    """The outline around a direction. The two around the poles are what is left over."""
    found = []
    for name, outline in outlines:
        inside = False
        total = 0
        for (x0, y0), (x1, y1) in zip(outline, outline[1:] + outline[:1]):
            # Right ascension relative to the star, so that the seam at 180 degrees is far away.
            a, b = ((x - ra + 180) % 360 - 180 for x in (x0, x1))
            step = (b - a + 180) % 360 - 180
            total += step
            if abs(b - a) < 180 and (a > 0) != (b > 0) and y0 + (y1 - y0) * a / (a - b) > dec:
                inside = not inside
        if abs(total) < 1 and inside:
            found.append(name)
    if not found:
        found = ["Ursa Minor" if dec > 0 else "Octans"]
    assert len(found) == 1, (ra, dec, found)
    return found[0]


def moved(ra, dec, pmra, pmdec, years):
    """Proper motion in mas per year, as in the lists: the first already times cos(dec)."""
    dec_new = dec + pmdec * years / 3.6e6
    return (ra + pmra * years / 3.6e6 / math.cos(math.radians(dec))) % 360, dec_new


# --- What a star of a spectral type is usually like -------------------------------------------

LETTERS = "AFGKMLTY"
SEQUENCE = [
    (LETTERS.index(row["type"][0]) * 10 + float(row["type"][1:]), number(row["teff"]), number(row["loglum"]))
    for row in read_table("main-sequence.psv")
]


def interpolate(x, column):
    points = [(row[0], row[column]) for row in SEQUENCE]
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return points[-1][1]


def radius_from(teff, loglum):
    return math.sqrt(10**loglum) * (SUN_TEMPERATURE / teff) ** 2


def luminosity_from(teff, radius):
    return math.log10(radius**2 * (teff / SUN_TEMPERATURE) ** 4)


def by_type(kind, magnitude, distance):
    """Temperature, radius and log luminosity."""
    if kind.startswith("D"):
        absolute = magnitude - 5 * math.log10(distance / 10)
        # These stars give off most of their light where the eye sees, so no correction is applied.
        loglum = -0.4 * (absolute - SUN_ABSOLUTE_MAGNITUDE)
        teff = SUN_TEMPERATURE * (10**loglum / WHITE_DWARF_RADIUS**2) ** 0.25
        return teff, WHITE_DWARF_RADIUS, loglum
    if kind == "BD":
        kind = "T8"
    if kind == "M":
        kind = "M4"
    x = LETTERS.index(kind[0]) * 10 + float(kind[1:] or 5)
    teff, loglum = interpolate(x, 1), interpolate(x, 2)
    return teff, radius_from(teff, loglum), loglum


# --- Published lists ---------------------------------------------------------------------------


def read_exocat(path):
    text = Path(path).read_text()
    fields = re.findall(r'<FIELD [^>]*name="([^"]*)"', text)
    rows = re.findall(r"<TR>(.*?)</TR>", text, re.S)
    stars = [dict(zip(fields, re.findall(r"<TD>(.*?)</TD>|<TD/>", row))) for row in rows]
    out = []
    for star in stars:
        ra, dec = float(star["ra"]), float(star["dec"])
        pm = (number(star["st_pmra"]) or 0, number(star["st_pmdec"]) or 0)
        out.append(
            {
                "name": star["hip_name"],
                "here": (ra, dec),
                "j2000": moved(ra, dec, *pm, 2000 - EXOCAT_EPOCH),
                "motion": pm,
                "distance": float(star["st_dist"]),
                "magnitude": number(star["st_vmag"]),
                "type": re.sub(r"\.0", "", star["st_spttype"]),
                "teff": number(star["st_teff"]),
                "radius": number(star["st_rad"]),
            }
        )
    return out


def read_yale(path):
    """Bright stars with a measured parallax at least three times its error."""
    out = []
    for line in Path(path).read_text().split("\n"):
        cells = line.split("|")
        if len(cells) != 15 or not re.search(r"\d+$", cells[0]):
            continue
        parallax, error, origin = float(cells[11]), number(cells[12]), cells[13]
        good = parallax > 0 and (origin == "d" or (error and parallax > 3 * error))
        out.append(
            {
                "j2000": (float(cells[4]) / 36000 * 15, float(cells[5]) / 3600),
                "magnitude": float(cells[8]) / 100,
                "distance": 10000 / parallax if good else None,
            }
        )
    return out


# --- Planets -----------------------------------------------------------------------------------


METHODS = {"R": "velocity", "T": "transit", "I": "image", "A": "sway", "V": "timing"}


def mean_anomaly_at_transit(eccentricity, star_periapsis):
    """The planet is in front of its star when true anomaly + the star's angle is 90 degrees."""
    true = math.radians(90 - star_periapsis)
    e = eccentricity
    eccentric = 2 * math.atan2(math.sqrt(1 - e) * math.sin(true / 2), math.sqrt(1 + e) * math.cos(true / 2))
    return math.degrees(eccentric - e * math.sin(eccentric))


def planet(row, host, star_id):
    stellar = float(host["mass"])
    mass = float(row["mass"])
    total = stellar + mass / EARTH_PER_SOLAR_MASS
    axis, period = number(row["axis"]), number(row["period"])
    period = STEADY_PERIODS.get(row["host"], {}).get(row["planet"], period)
    if period:
        # Kepler's third law, also where the archive took the two numbers from papers that disagree.
        lawful = (total * (period / 365.25) ** 2) ** (1 / 3)
        if axis is None or (period < 36525 and abs(axis / lawful - 1) > 0.15):
            axis = lawful
    if period is None:
        period = 365.25 * math.sqrt(axis**3 / total)
    eccentricity = number(row["ecc"]) or 0
    periapsis = number(row["omega"]) or 0
    phase = None
    if row["epoch"]:
        kind, day = row["epoch"][0], float(row["epoch"][1:])
        start = mean_anomaly_at_transit(eccentricity, periapsis) if kind == "c" else 0
        phase = (start + 360 * (JD_J2000 - 2400000 - day) / period) % 360
    flags = row["flags"]
    return {
        "id": f"{star_id}-{row['planet']}",
        "letter": row["planet"],
        "period": round(period, 9),
        "axis": round(axis, 6),
        "radius": round(float(row["radius"]), 3),
        "mass": round(mass, 3),
        "eccentricity": eccentricity,
        # The lists give the direction of the star's own small orbit; the planet is opposite.
        "periapsis": round((periapsis + 180) % 360, 4),
        "inclination": number(row["incl"]),
        "phase": None if phase is None else round(phase, 4),
        "leastMass": "m" in flags,
        "mostMass": "u" in flags,
        # Worked out from the size, because nobody has weighed it.
        "massFromSize": "r" in flags,
        "transits": "T" in flags,
        "disputed": "C" in flags,
        "year": int(row["year"]),
        "method": METHODS[row["method"]],
        "where": row["where"],
    }


# --- Put together ------------------------------------------------------------------------------


def main():
    exocat = read_exocat(sys.argv[1])
    yale = read_yale(sys.argv[2])
    outlines = read_constellations(sys.argv[3])
    hosts = read_table("hosts.psv")
    doubles = json.loads((HERE / "double-stars.json").read_text())
    worlds = {}
    for row in read_table("planets.psv"):
        worlds.setdefault(row["host"], []).append(row)

    entries = []
    host_of = {host["nb"]: host for host in hosts if host["nb"]}
    for row in read_table("ten-parsec.psv"):
        entries.append((row, host_of.pop(row["nb"], None), float(row["epoch"]), int(row["others"])))
    assert not host_of, host_of
    for host in hosts:
        if not host["nb"]:
            entries.append(({**host, "name": host["name"] or host["host"]}, host, 2015.5, 0))
    for star in exocat:
        if star["name"] in BRIGHT:
            row = {
                **BRIGHT[star["name"]],
                "hip": star["name"].split()[1],
                "type": re.match(r"[A-Z]\d*\.?\d*", star["type"])[0],
                "mag": star["magnitude"],
                "ra": star["here"][0],
                "dec": star["here"][1],
                "plx": 1000 / star["distance"],
                "pmra": star["motion"][0],
                "pmdec": star["motion"][1],
            }
            others = 0
            if row["name"] == "Capella":
                # ExoCat gives the type of a faint companion. Bright Star Catalogue: G5IIIe+G0III.
                row["type"], others = "G5", 1
            entries.append((row, None, EXOCAT_EPOCH, others))

    stars = []
    counts = {"archive": 0, "exocat": 0, "type": 0, "paper": 0}
    for row, host, epoch, others in entries:
        name = row["name"]
        star_id = IDS.get(name) or slug(name)
        double = doubles.pop(star_id, None)
        motion = double.get("motion") if double else None
        motion = motion or [float(row["pmra"]), float(row["pmdec"])]
        ra, dec = moved(float(row["ra"]), float(row["dec"]), *motion, 2000 - epoch)
        parallax = double["parallax"] if double else float(row["plx"])
        distance = 1000 / parallax
        text = str(row["mag"])
        magnitude = number(text.rstrip("G"))

        then = moved(ra, dec, *motion, EXOCAT_EPOCH - 2000)
        near = [
            other
            for other in exocat
            if apart(other["here"], then) < 25
            and abs(other["distance"] / distance - 1) < 0.12
            and other["radius"]
        ]
        near.sort(key=lambda other: abs((other["magnitude"] or 99) - (magnitude or 0)))
        if double:
            source = "paper"
            teff, radius = double["stars"][0]["temperature"], double["stars"][0]["radius"]
            loglum = luminosity_from(teff, radius)
        elif host:
            source, teff, loglum = "archive", float(host["teff"]), float(host["loglum"])
            radius = number(host["radius"]) or radius_from(teff, loglum)
        elif near and not row["type"].startswith("D"):
            source, teff, radius = "exocat", near[0]["teff"], near[0]["radius"]
            loglum = luminosity_from(teff, radius)
        else:
            source = "type"
            teff, radius, loglum = by_type(row["type"], magnitude, distance)
        counts[source] += 1

        star = {
            "id": star_id,
            "name": name,
            "type": row["type"],
            "magnitude": magnitude,
            "gaia": text.endswith("G"),
            "ra": round(ra, 7),
            "dec": round(dec, 7),
            "parallax": round(parallax, 4),
            "motion": motion,
            "temperature": round(teff),
            "radius": round(radius, 4),
            "luminosity": float(f"{10**loglum:.3g}"),
            "source": source,
            "others": others,
        }
        star["constellation"] = constellation(outlines, ra, dec)
        radial = number(row.get("rv")) if number(row.get("rv")) is not None else number((host or {}).get("rv"))
        if double:
            radial = double.get("radial", radial)  # of the pair, and not of the bright star on its way around the other
        star["radial"] = None if radial is None else round(radial, 2)
        if host and slug(host["host"]) != star_id:
            star["alias"] = host["host"]
        elif name in ALIASES:
            star["alias"] = ALIASES[name]
        for key in ("hd", "hip"):
            known_as = f"{key.upper()} {row.get(key)}"
            if row.get(key) and known_as not in (name, star.get("alias")):
                star[key] = int(row[key])
        for key in ("age", "rotation", "metals"):
            value = number({**row, **(host or {})}.get(key))
            if value is not None:
                star[key] = value
        if host and host["mass"]:
            star["mass"] = float(host["mass"])
        if host:
            star["planets"] = [planet(p, host, star_id) for p in worlds.pop(host["host"])]
            star["planets"].sort(key=lambda p: p["axis"])
        if double:
            star["mass"] = double["stars"][0]["mass"]
            star["double"] = {
                key: double[key] for key in ("primary", "name", "type", "orbit", "source")
            } | {"star": double["stars"][1]}
        stars.append(star)
    assert not worlds and not doubles, (worlds, doubles)

    known = {star["name"]: star for star in stars}
    for name, other in SAME_DISTANCE.items():
        known[name]["parallax"] = known[other]["parallax"]
        # Their speeds differ by the motion around each other, which would part them over time.
        known[name]["with"] = known[other]["id"]
    stars.sort(key=lambda star: -star["parallax"])
    ids = [star["id"] for star in stars] + [p["id"] for s in stars for p in s.get("planets", [])]
    assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
    lines = ",\n".join(json.dumps(star, separators=(",", ":"), ensure_ascii=False) for star in stars)
    (ROOT / "src" / "core" / "stars" / "stars.json").write_text(f"[\n{lines}\n]\n")

    # Distances of the stars in stars.bin, in the same order: light-years, or 0 where not known.
    raw = (SKY / "stars.bin").read_bytes()
    sky = list(struct.iter_unpack("<4f", raw))
    mine = [
        {
            "j2000": (star["ra"], star["dec"]),
            "magnitude": star["magnitude"],
            "distance": 1000 / star["parallax"],
        }
        for star in stars
        if star["magnitude"] is not None
    ]
    found = [0, 0, 0]
    distances = []
    for ra, dec, magnitude, _ in sky:
        best = 0
        for index, (catalogue, reach) in enumerate(((mine, 40), (exocat, 40), (yale, 60))):
            matches = [
                other
                for other in catalogue
                if other["distance"]
                and abs(other["j2000"][1] - dec) < 0.03
                and abs((other["magnitude"] if other["magnitude"] is not None else 99) - magnitude) < 1.4
                and apart(other["j2000"], (ra, dec)) < reach
            ]
            if matches:
                matches.sort(key=lambda other: apart(other["j2000"], (ra, dec)))
                best = matches[0]["distance"] * LIGHT_YEARS_PER_PC
                found[index] += 1
                break
        distances.append(best)
    (SKY / "star-distances.bin").write_bytes(struct.pack(f"<{len(distances)}f", *distances))
    planets = sum(len(star.get("planets", [])) for star in stars)
    print(len(stars), "stars,", planets, "planets; sizes from", counts)
    print(f"{len(sky)} stars in the sky, distances from this list, ExoCat, Yale: {found}")


if __name__ == "__main__":
    main()
