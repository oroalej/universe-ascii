"""Packs where the Milky Way and its large neighbours were in the last 500 million years. See README.md."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STEP = 10  # million years between the rows
GALAXIES = 4

rows = {}
for line in Path(sys.argv[1]).read_text().splitlines():
    time, *values = map(float, line.split())
    if time % STEP == 0:
        rows[int(time)] = [values[galaxy * 8 + axis] for galaxy in range(GALAXIES) for axis in (1, 2, 3)]
times = sorted(rows, reverse=True)
now = rows[0]
# How far each of them has come, kpc, seen from where the middle of the Milky Way would be without any pull.
moved = [[round(value - here, 3) + 0.0 for value, here in zip(rows[time], now)] for time in times]
record = {"first": times[0], "step": STEP, "moved": moved}
(ROOT / "src/core/galaxy/past.json").write_text(json.dumps(record, separators=(",", ":")) + "\n")
print("rows", len(times), "from", times[0], "to", times[-1])
