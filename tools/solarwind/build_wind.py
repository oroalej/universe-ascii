"""Build src/core/physics/solarWindRecord.json: the solar wind at the Earth.

Usage: python build_wind.py
"""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "src" / "core" / "physics" / "solarWindRecord.json"
START = "2026-10-21"
FIRST_DAY = 294  # of 2026, the same date
DAYS = 27
# File name, decimals in the archive, key in the output.
SERIES = [
    ("pressure", 2, "pressure"),
    ("field", 1, "fieldNorth"),
    ("longitude", 1, "longitude"),
    ("latitude", 1, "latitude"),
]


def rows(name):
    lines = (HERE / "omni" / name).read_text().splitlines()
    return [line.replace(":", " ").split() for line in lines if line and line[0] != "#"]


def hourly(name):
    """24 values for each of the days, in order and without gaps."""
    table = rows(f"{name}-hourly.txt")
    assert [int(row[0]) for row in table] == list(range(FIRST_DAY, FIRST_DAY + DAYS)), name
    assert all(len(row) == 25 for row in table), name
    return [[float(value) for value in row[1:]] for row in table]


if __name__ == "__main__":
    averages = rows("daily-averages.txt")
    hours = {}
    for column, (name, decimals, key) in enumerate(SERIES, start=1):
        table = hourly(name)
        # The archive's own daily averages show whether every hour was copied correctly.
        for day, average in zip(table, averages, strict=True):
            difference = abs(sum(day) / 24 - float(average[column]))
            assert difference <= 0.51 * 10**-decimals, (name, average[0], difference)
        hours[key] = [value + 0.0 for day in table for value in day]
    yearly = [(int(year), float(pressure)) for year, pressure in rows("pressure-yearly.txt")]
    first = yearly[0][0]
    assert [year for year, _ in yearly] == list(range(first, first + len(yearly)))
    record = {
        "start": START,
        "hours": hours,
        "firstYear": first,
        "yearly": [pressure for _, pressure in yearly],
    }
    OUT.write_text(json.dumps(record) + "\n")
    print(len(hours["pressure"]), "hours,", len(yearly), "years")
