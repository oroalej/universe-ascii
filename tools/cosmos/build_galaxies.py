"""Pack the galaxies of the OpenNGC catalogue with their places in space.

Usage: python3 tools/cosmos/build_galaxies.py <ongc.db from the package pyongc>
See README.md for where the inputs come from.
"""

import json
import math
import re
import sqlite3
import struct
import sys
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public" / "data" / "cosmos"
CLUSTERS = HERE.parents[1] / "src" / "core" / "cosmos" / "galaxyClusters.json"

MPC_PER_MLY = 0.306601394
LIGHT = 299792.458
"""Planck Collaboration 2020, A&A 641, A6, table 2, last column."""
H0, MATTER, RADIATION = 67.66, 0.3111, 9.182e-5
"""Motion of the Sun against the cosmic background: Planck Collaboration 2020, A&A 641, A1."""
BACKGROUND = (369.82, 264.021, 48.253)
"""Motion of the Sun against the Local Group: Karachentsev & Makarov 1996, AJ 111, 794."""
LOCAL_GROUP = (316.0, 93.0, -4.0)
"""Radius of a cluster of galaxies, 1.5 / h Mpc: Abell 1958, ApJS 3, 211."""
CLUSTER_RADIUS = 1.5 / 0.6766
"""Below this speed the galaxies around us move along with the Local Group, km/s."""
NEARBY, FAR = 1500, 3000
"""Own motions hide the distance of galaxies that are slower than this, km/s."""
SLOWEST = 250
GALACTIC_TO_ICRF = (
    (-0.0548755604, 0.4941094279, -0.867666149),
    (-0.8734370902, -0.44482963, -0.1980763734),
    (-0.4838350155, 0.7469822445, 0.4559837762),
)

"""Nothing in this list gives off more light. If a galaxy seems to, its redshift is a mistake."""
BRIGHTEST = -23.3

"""Names in the catalogue that hardly anybody uses, and better ones for some."""
RENAMED = {
    "Browning": "", "the Guitar": "", "Eyes": "", "Virgo Galaxy": "", "Silver Coin": "",
    "Sculptor Filament": "Sculptor Galaxy", "Fornax Dwarf Spheroidal": "Fornax Dwarf",
    "Sculptor Dwarf Elliptical": "Sculptor Dwarf", "Sextans Dwarf Spheroidal": "Sextans Dwarf",
}  # fmt: skip

"""How a distance was found. The app says it for each galaxy."""
MEASURED, CLUSTER, REDSHIFT = 0, 1, 2

"""Numbers for the Hubble types, as in the Third Reference Catalogue of de Vaucouleurs et al. 1991."""
STAGES = {
    "E": -5, "E?": -5, "E-S0": -3, "S0": -2, "S0-a": 0, "Sa": 1, "Sab": 2, "Sb": 3, "Sbc": 4,
    "Sc": 5, "Scd": 6, "Sd": 7, "Sm": 9, "I": 10, "S?": 3, "": 3,
}  # fmt: skip


def rows(name):
    for line in (HERE / name).read_text().splitlines():
        if line and not line.startswith("#"):
            yield line.split("|")


def direction(longitude, latitude):
    a, b = math.radians(longitude), math.radians(latitude)
    return (math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b))


def galactic(longitude, latitude):
    v = direction(longitude, latitude)
    return tuple(sum(m * c for m, c in zip(row, v)) for row in GALACTIC_TO_ICRF)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def angle(a, b):
    return math.degrees(math.acos(max(-1, min(1, dot(a, b)))))


def comoving(z, steps=64):
    """Distance today in Mpc, by Simpson's rule."""
    dark = 1 - MATTER - RADIATION
    slow = lambda x: 1 / math.sqrt(MATTER * (1 + x) ** 3 + RADIATION * (1 + x) ** 4 + dark)
    h = z / steps
    total = slow(0) + slow(z) + sum((4 if i % 2 else 2) * slow(i * h) for i in range(1, steps))
    return LIGHT / H0 * total * h / 3


def share(name):
    """A number from 0 to 1 that is always the same for a name."""
    return zlib.crc32(name.encode()) / 2**32


def spread(name):
    """The same with a bell-shaped spread around 0."""
    return sum(share(name + str(i)) for i in range(6)) / math.sqrt(0.5) - 3 / math.sqrt(0.5)


def bar_and_stage(hubble):
    bar = 2 if hubble.startswith(("SB", "IB")) else 1 if hubble.startswith(("SAB", "IAB")) else 0
    plain = re.sub(r"^(S|I)AB(?!$)", r"\1", hubble)
    plain = re.sub(r"^(S|I)B", r"\1", plain)
    if hubble.startswith("I"):
        return bar, 10
    return bar, STAGES.get(plain, 3)


def main(database):
    measured = {name: float(mly) * MPC_PER_MLY for name, mly, _ in rows("distances.psv")}
    clusters = [
        (direction(ra, dec), mpc, z * LIGHT, math.degrees(math.atan(CLUSTER_RADIUS / mpc)))
        for _, ra, dec, mpc, z in json.loads(CLUSTERS.read_text())
    ]
    groups = []
    for _, ra, dec, speed, mly in rows("groups.psv"):
        hours, minutes = map(float, ra.split())
        toward = direction(15 * (hours + minutes / 60), float(dec))
        distance = float(mly) * MPC_PER_MLY
        groups.append((toward, distance, float(speed), math.degrees(1.2 / distance)))
    sun, local = [
        tuple(speed * c for c in galactic(l, b)) for speed, l, b in (BACKGROUND, LOCAL_GROUP)
    ]

    def place(name, toward, redshift):
        if name in measured:
            return measured.pop(name), MEASURED
        if redshift is None:
            return None
        speed = LIGHT * redshift
        for center, mpc, middle, radius in clusters:
            away = angle(center, toward)
            if away < radius and abs(speed + dot(sun, toward) - middle) < 2200:
                # The depth of a cluster is taken to be like its width on the sky.
                return mpc + spread(name) * math.radians(radius) * mpc / 2.5, CLUSTER
        for center, mpc, middle, radius in groups:
            if angle(center, toward) < min(radius, 9) and abs(speed + dot(sun, toward) - middle) < 350:
                return mpc + spread(name) * 0.35, CLUSTER
        far = min(1, max(0, (speed - NEARBY) / (FAR - NEARBY)))
        speed += dot(sun, toward) * far + dot(local, toward) * (1 - far)
        return (comoving(speed / LIGHT), REDSHIFT) if speed > SLOWEST else None

    galaxies = []
    left_out = 0
    query = (
        "select name, ra, dec, hubble, majax, minax, pa, bmag, redshift, messier, commonnames"
        " from objects where type = 'G' order by name"
    )
    for row in sqlite3.connect(database).execute(query):
        name, ra, dec, hubble, major, minor, pa, bmag, redshift, messier, common = row
        toward = direction(math.degrees(ra), math.degrees(dec))
        found = place(name, toward, redshift)
        if not found:
            left_out += 1
            continue
        mpc, method = found
        bar, stage = bar_and_stage(hubble or "")
        width = major and 1000 * mpc * math.radians(major / 60)
        light = bmag and bmag - 5 * math.log10(mpc) - 25
        if light and light < BRIGHTEST:
            left_out += 1
            continue
        # Without one of them, the usual surface brightness gives the other.
        width = width or (10 ** (-0.2 * (light + 20.5)) * 25 if light else 20)
        light = light or -20.5 - 5 * math.log10(width / 25)
        short = re.sub(r"^(NGC|IC|UGC|PGC|C|Mel)0*(?=\d)", r"\1 ", name)
        names = [short, f"M{int(messier)}" if messier else "", *(RENAMED.get(n, n) for n in (common or "").split(","))]
        galaxies.append(
            {
                "names": [n for n in names if n],
                "place": [mpc * c for c in toward],
                "width": width,
                "light": light,
                "ratio": min(1, minor / major) if minor and major else 1,
                "pa": pa or 0,
                "stage": stage,
                "bar": bar,
                "method": method,
                "typed": bool(hubble),
                "tilted": bool(minor and major and pa is not None),
            }
        )
    for name, other, ra, dec, redshift, major, ratio, pa, bmag, hubble in rows("rings.psv"):
        toward = direction(float(ra), float(dec))
        mpc, method = place(name, toward, float(redshift))
        galaxies.append(
            {
                "names": [name, other],
                "place": [mpc * c for c in toward],
                "width": 1000 * mpc * math.radians(float(major) / 60),
                "light": float(bmag) - 5 * math.log10(mpc) - 25,
                "ratio": float(ratio),
                "pa": float(pa),
                "stage": STAGES[hubble],
                "bar": 0,
                "method": method,
                "typed": True,
                "tilted": True,
            }
        )
    for name, l, b, mly, kly, kind in rows("dwarfs.psv"):
        mpc = float(mly) * MPC_PER_MLY
        width = float(kly) * MPC_PER_MLY
        galaxies.append(
            {
                "names": [name],
                "place": [mpc * c for c in galactic(float(l), float(b))],
                "width": width,
                "light": -20.5 + 5 * math.log10(25 / width) + 4,
                "ratio": 0.8,
                "pa": 180 * share(name),
                "stage": -5 if kind == "E" else 10,
                "bar": 0,
                "method": MEASURED,
                "typed": True,
                "tilted": False,
            }
        )
    assert not measured, f"Not in the catalogue: {list(measured)}"

    # The largest first, so that the drawing can stop early.
    galaxies.sort(key=lambda g: g["light"])
    packed = bytearray()
    for g in galaxies:
        flags = g["bar"] + 4 * g["method"] + 16 * g["typed"] + 32 * g["tilted"]
        packed += struct.pack("<5f", *g["place"], g["width"], g["light"])
        packed += struct.pack(
            "<BBbB", round(255 * g["ratio"]), round(g["pa"] % 180), g["stage"], flags
        )
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "galaxies.bin").write_bytes(packed)
    names = "\n".join("|".join(g["names"]) for g in galaxies)
    (OUT / "galaxy-names.json").write_text(json.dumps(names, ensure_ascii=False) + "\n")
    methods = [sum(g["method"] == m for g in galaxies) for m in range(3)]
    print(f"{len(galaxies)} galaxies: measured, in a group, by redshift {methods}")
    print(f"{left_out} left out for want of a distance, {len(packed)} bytes")


main(sys.argv[1])
