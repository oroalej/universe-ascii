"""List the star clusters of the OpenNGC catalogue whose parallax is known.

Usage: python3 tools/cosmos/build_star_clusters.py <ongc.db from the package pyongc>
See README.md for where the inputs come from.
"""

import json
import math
import re
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "src" / "core" / "cosmos" / "starClusters.json"
"""Smaller parallaxes are mostly error, milliarcseconds."""
SMALLEST = 0.15
PC_PER_KLY = 306.601394
"""The list has no parallax for the cluster that is closest to us. Its middle is 47.03 parsecs away:
Lodieu et al. 2019, A&A 623, A35."""
HYADES = 1000 / 47.03
"""Names in the catalogue that hardly anybody uses, and better ones for some."""
RENAMED = {
    "omi Per Cloud": "",
    "Amas de l'Ecu de Sobieski": "Wild Duck Cluster",
    "the War and Peace Nebula": "War and Peace Nebula",
    "Herschel's Jewel Box": "Jewel Box",
    "omi Vel Cluster": "Omicron Velorum Cluster",
    "tet Car Cluster": "Theta Carinae Cluster",
    "chi Persei Cluster": "Chi Persei Cluster",
}


def main(database):
    find = sqlite3.connect(database).execute
    rows = []
    query = (
        "select name, ra, dec, majax, parallax, messier, commonnames from objects"
        " where type in ('OCl', 'Cl+N') and majax is not null order by name"
    )
    for name, ra, dec, major, parallax, messier, common in find(query):
        parallax = HYADES if common == "Hyades" else parallax
        if not parallax or parallax < SMALLEST:
            continue
        short = re.sub(r"^(NGC|IC|C|Mel)0*(?=\d)", r"\1 ", name)
        first = (common or "").split(",")[0]
        title = RENAMED.get(first, first) or (f"M{int(messier)}" if messier else short)
        rows.append([title, short, math.degrees(ra), math.degrees(dec), 1000 / parallax, major, 0])
    for line in (HERE / "globulars.psv").read_text().splitlines():
        if line.startswith("#"):
            continue
        name, title, kly, _ = line.split("|")
        ra, dec, major = find("select ra, dec, majax from objects where name = ?", (name,)).fetchone()
        short = re.sub(r"^NGC0*", "NGC ", name)
        pc = float(kly) * PC_PER_KLY
        rows.append([title, short, math.degrees(ra), math.degrees(dec), pc, major, 1])
    text = ",\n  ".join(
        json.dumps([t, s, round(ra, 3), round(dec, 3), round(pc, 1), major, kind])
        for t, s, ra, dec, pc, major, kind in rows
    )
    OUT.write_text(f"[\n  {text}\n]\n")
    print(f"{len(rows)} star clusters")


main(sys.argv[1])
