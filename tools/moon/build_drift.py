"""Thins out AstroGeo22, the history of the Moon's distance: Farhat, Auclair-Desrotour, Boue & Laskar 2022.

    curl -o astrogeo22.json https://raw.githubusercontent.com/dvansonsbeek/3d/HEAD/data/astrogeo22-earth-moon.json
    python3 tools/moon/build_drift.py astrogeo22.json

Writes src/core/moon/drift.json. Between its rows, a straight line stays within the errors given in LARGEST.
"""

import json
import sys
from pathlib import Path

import numpy as np

COLUMNS = ["aEarthRadii", "aMinEarthRadii", "aMaxEarthRadii", "lodHours", "obliquityDeg"]
LARGEST = [0.01, 0.05, 0.05, 0.01, 0.03]
OUT = Path(__file__).parents[2] / "src/core/moon/drift.json"


def keep(age, rows):
    """Ramer-Douglas-Peucker for all columns at once."""
    kept = {0, len(age) - 1}
    ranges = [(0, len(age) - 1)]
    while ranges:
        start, end = ranges.pop()
        if end - start < 2:
            continue
        inside = np.arange(start + 1, end)
        share = ((age[inside] - age[start]) / (age[end] - age[start]))[:, None]
        straight = rows[start] + share * (rows[end] - rows[start])
        off = (np.abs(rows[inside] - straight) / LARGEST).max(axis=1)
        if off.max() > 1:
            middle = int(inside[off.argmax()])
            kept.add(middle)
            ranges += [(start, middle), (middle, end)]
    return sorted(kept)


def main():
    columns = json.loads(Path(sys.argv[1]).read_text())["columns"]
    age = np.array(columns["ageMa"], float)
    rows = np.array([columns[name] for name in COLUMNS]).T
    chosen = keep(age, rows)
    lines = [[int(age[i]), *(round(float(value), 3) for value in rows[i])] for i in chosen]
    text = {
        "source": "Farhat, Auclair-Desrotour, Boue & Laskar 2022, A&A 665, L1: AstroGeo22, thinned out",
        "columns": "age in millions of years, distance in Earth radii, lowest, highest, day in hours, "
        "obliquity in degrees",
        "rows": lines,
    }
    OUT.write_text(json.dumps(text) + "\n")
    print(len(lines), "rows")


main()
