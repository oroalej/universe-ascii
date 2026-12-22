"""Pack osculating elements of real asteroids for the GPU point cloud.

Input: KStars' asteroids.dat, a JSON export of the JPL Small-Body Database Query API.
Output per body: 8 little-endian float32 values:
  a [au], e, i, node, argument of perihelion [rad], mean anomaly at the reference epoch [rad],
  mean motion [rad/day], absolute magnitude H.
Every orbit is advanced to one shared reference epoch so the shader only needs a single time value.
"""

import json
import sys
from pathlib import Path

import numpy as np

AU_KM = 149597870.7
GM_SUN = 132712440041.279419 * 86400**2 / AU_KM**3  # au^3/day^2
REFERENCE_MJD = 59800.0
GROUPS = {"MBA": "main belt", "IMB": "main belt", "OMB": "main belt", "TJN": "jupiter trojans",
          "TNO": "trans-neptunian", "CEN": "centaurs", "AMO": "near earth", "APO": "near earth",
          "ATE": "near earth", "MCA": "mars crossers", "AST": "main belt"}
# Drawn individually with integrated orbits, so they are left out of the cloud.
NAMED = {"1", "2", "4", "10", "16", "433", "99942", "134340", "136199", "136108", "136472", "50000", "90377", "225088"}


def main():
    source = json.loads(Path(sys.argv[1]).read_text())
    column = {name: i for i, name in enumerate(source["fields"])}
    groups = {}
    for row in source["data"]:
        get = lambda name: row[column[name]]  # noqa: E731
        if get("full_name").split()[0] in NAMED or get("class") not in GROUPS:
            continue
        a, e = float(get("a")), float(get("e"))
        if not (0 < e < 0.97 and 0.3 < a < 1000):
            continue
        motion = np.sqrt(GM_SUN / a**3)
        mean = np.radians(float(get("ma"))) + motion * (REFERENCE_MJD - float(get("epoch_mjd")))
        magnitude = float(get("H")) if get("H") else 10.0
        groups.setdefault(GROUPS[get("class")], []).append(
            [a, e, *np.radians([float(get("i")), float(get("om")), float(get("w"))]),
             mean % (2 * np.pi), motion, magnitude])
    out = Path(__file__).resolve().parents[2] / "public" / "data" / "asteroids"
    order = ["main belt", "jupiter trojans", "trans-neptunian", "centaurs", "near earth", "mars crossers"]
    index, blocks, offset = [], [], 0
    for name in order:
        rows = groups.get(name, [])
        if rows:
            index.append({"name": name, "offset": offset, "count": len(rows)})
            blocks.append(np.array(rows, dtype="<f4"))
            offset += len(rows)
    np.concatenate(blocks).tofile(out / "elements.bin")
    (out / "index.json").write_text(json.dumps(
        {"source": "JPL Small-Body Database via KStars", "epochJd": REFERENCE_MJD + 2400000.5,
         "stride": 8, "groups": index}, indent=1) + "\n")
    print(index)


if __name__ == "__main__":
    main()
