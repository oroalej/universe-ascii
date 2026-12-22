"""Build public/data/aurora: a map of magnetic coordinates and the record of geomagnetic activity.

Usage: python build_aurora.py <SW-All.txt from CelesTrak>
"""

import datetime
import json
import sys
from pathlib import Path

import aacgmv2
import numpy as np

# Says so for every place near the magnetic equator, where its coordinates are undefined.
aacgmv2.logger.setLevel("CRITICAL")

EPOCHS = list(range(1800, 2026, 25))
STEP = 5  # degrees
HEIGHT_KM = 110  # the lower edge of most auroras
SCALE = 32767


def unit(latitude, longitude):
    lat, lon = np.radians(latitude), np.radians(longitude)
    return np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def magnetic_map(year):
    """Unit vectors on magnetic axes (AACGM-v2), by geographic latitude and longitude."""
    when = datetime.datetime(year, 1, 1)
    latitudes = np.arange(-90, 90 + STEP, STEP)
    longitudes = np.arange(0, 360, STEP)
    grid = np.full((len(latitudes), len(longitudes), 3), np.nan)
    for row, latitude in enumerate(latitudes):
        # The poles have no longitude of their own.
        lat = float(np.clip(latitude, -89.99, 89.99))
        for column, longitude in enumerate(longitudes):
            mlat, mlon, _ = aacgmv2.get_aacgm_coord(lat, float(longitude), HEIGHT_KM, when)
            if np.isfinite(mlat):
                grid[row, column] = unit(mlat, mlon)
    # Undefined around the magnetic equator, far from any aurora: lead smoothly across.
    rows = np.arange(len(latitudes))
    for column in range(len(longitudes)):
        good = np.isfinite(grid[:, column, 0])
        for axis in range(3):
            grid[:, column, axis] = np.interp(rows, rows[good], grid[good, column, axis])
    return grid / np.maximum(np.linalg.norm(grid, axis=2, keepdims=True), 1e-9)


def dipoles():
    """First three terms of the Earth's field (gufm1, then IGRF-14), which point its axis."""
    table = Path(aacgmv2.__file__).parent / "magmodel_1590-2025.txt"
    lines = [line.split() for line in table.read_text().splitlines()]
    years = next(row for row in lines if row[:1] == ["g/h"])[3:]
    columns = [years.index(f"{epoch}.0") + 3 for epoch in EPOCHS]
    terms = {tuple(row[:3]): row for row in lines if len(row) > 3}
    wanted = [("g", "1", "0"), ("g", "1", "1"), ("h", "1", "1")]
    return [[float(terms[key][column]) for key in wanted] for column in columns]


def activity(path):
    """Kp for every three hours, in thirds."""
    lines = Path(path).read_text().splitlines()
    observed = lines[lines.index("BEGIN OBSERVED") + 1 : lines.index("END OBSERVED")]
    day_of = lambda line: datetime.date(int(line[0:4]), int(line[4:7]), int(line[7:10]))
    first = day_of(observed[0])
    thirds = []
    for i, line in enumerate(observed):
        assert day_of(line) == first + datetime.timedelta(days=i), line
        # Written as ten times Kp and rounded, so 27 stands for 2 2/3.
        thirds += [round(int(line[18 + 3 * k : 21 + 3 * k]) * 0.3) for k in range(8)]
    assert max(thirds) == 27 and min(thirds) == 0
    return first, np.array(thirds, dtype=np.uint8)


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[2] / "public" / "data" / "aurora"
    out.mkdir(parents=True, exist_ok=True)
    maps = np.array([magnetic_map(year) for year in EPOCHS])
    np.round(maps * SCALE).astype("<i2").tofile(out / "magnetic.bin")
    first, thirds = activity(sys.argv[1])
    thirds.tofile(out / "kp.bin")
    index = {
        "epochs": EPOCHS,
        "rows": maps.shape[1],
        "columns": maps.shape[2],
        "dipoles": dipoles(),
        "activity": {"start": first.isoformat(), "count": len(thirds)},
    }
    (out / "index.json").write_text(json.dumps(index) + "\n")
    print(maps.shape, first, len(thirds), "median Kp", np.median(thirds) / 3)
