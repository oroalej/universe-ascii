"""Build src/core/physics/magneticModels.json: the measured magnetic fields of the planets.

Usage: python build_models.py <magmodel_1590-2025.txt from aacgmv2> <jupiter_jrm33.dat>
"""

import json
import sys
from pathlib import Path

OUT = Path(__file__).parents[2] / "src/core/physics/magneticModels.json"

EARTH_EPOCHS = list(range(1800, 2026, 25))
EARTH_DEGREE = 8
JUPITER_DEGREE = 10

# Schmidt semi-normalised coefficients in nT, as printed in the papers: g(n, 0) to g(n, n), then
# h(n, 1) to h(n, n), for every degree n.
PRINTED = {
    "mercury": {
        "name": "Anderson et al. 2012",
        "radius": 2440,
        "zonal": [-190, -74.6, -22.0, -5.7],
    },
    "saturn": {
        "name": "Cassini 11+",
        "radius": 60268,
        "zonal": [21141, 1583, 2262, 95, 10.3, 17.4, -68.8, -15.5, -24.2, 9.0, 11.3, -2.8, -2.4, -0.8],
    },
    "uranus": {
        "name": "Q3",
        "radius": 25600,
        "g": [[11893, 11579], [-6030, -12587, 196], [2705, 1188, -4808, -2412]],
        "h": [[-15684], [6116, 4759], [-7095, -1616, -2608]],
    },
    "neptune": {
        "name": "O8",
        "radius": 24765,
        "g": [[9732, 3220], [7448, 664, 4499], [-6592, 4098, -3581, 484]],
        "h": [[-9889], [11230, -70], [-3669, 1791, -770]],
    },
}


def pack(value, degree):
    """[g, h] for every order m of every degree n, in one list."""
    return [round(value(kind, n, m), 1) for n in range(1, degree + 1) for m in range(n + 1) for kind in "gh"]


def printed(model):
    if "zonal" in model:
        zonal = model["zonal"]
        return pack(lambda kind, n, m: zonal[n - 1] if kind == "g" and m == 0 else 0, len(zonal))
    g, h = model["g"], model["h"]
    return pack(
        lambda kind, n, m: g[n - 1][m] if kind == "g" else (h[n - 1][m - 1] if m else 0), len(g)
    )


def earth(path):
    lines = [line.split() for line in open(path, encoding="utf-8") if line.strip()]
    header = next(line for line in lines if line[0] == "g/h")
    columns = {float(year): i for i, year in enumerate(header) if year.replace(".", "").isdigit()}
    rows = {(r[0], int(r[1]), int(r[2])): r for r in lines if r[0] in ("g", "h")}

    def epoch(year):
        column = columns[float(year)]
        return pack(
            lambda kind, n, m: float(rows[kind, n, m][column]) if (kind, n, m) in rows else 0,
            EARTH_DEGREE,
        )

    return [epoch(year) for year in EARTH_EPOCHS]


def jupiter(path):
    rows = {}
    for line in open(path, encoding="utf-8"):
        _, value, _, kind, n, m = line.split()
        rows[kind, int(n), int(m)] = float(value)
    return pack(lambda kind, n, m: rows.get((kind, n, m), 0), JUPITER_DEGREE)


models = {id: {"name": m["name"], "radius": m["radius"], "epochs": [printed(m)]} for id, m in PRINTED.items()}
models["earth"] = {
    "name": "IGRF-14 and gufm1",
    "radius": 6371.2,
    "firstYear": EARTH_EPOCHS[0],
    "yearsApart": EARTH_EPOCHS[1] - EARTH_EPOCHS[0],
    "epochs": earth(sys.argv[1]),
}
models["jupiter"] = {"name": "JRM33", "radius": 71492, "epochs": [jupiter(sys.argv[2])]}
order = ["mercury", "earth", "jupiter", "saturn", "uranus", "neptune"]
OUT.write_text(json.dumps({id: models[id] for id in order}, separators=(",", ":")) + "\n", encoding="utf-8")
print({id: [len(epoch) for epoch in m["epochs"]] for id, m in models.items()}, OUT.stat().st_size)
