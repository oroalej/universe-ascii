"""Pack naked-eye stars and constellation lines from the d3-celestial data set (XHIP, J2000)."""

import json
import sys
from pathlib import Path

import numpy as np


def main():
    data = Path(sys.argv[1])
    out = Path(__file__).resolve().parents[2] / "public" / "data" / "sky"
    stars = []
    features = json.loads((data / "stars.6.json").read_text())["features"]
    features.sort(key=lambda f: f["properties"]["mag"])
    for feature in features:
        lon, lat = feature["geometry"]["coordinates"]
        props = feature["properties"]
        color = float(props["bv"]) if props["bv"] not in ("", None) else 0.6
        stars.append([lon % 360, lat, props["mag"], color])
    np.array(stars, dtype="<f4").tofile(out / "stars.bin")

    lines = []
    for feature in json.loads((data / "constellations.lines.json").read_text())["features"]:
        for path in feature["geometry"]["coordinates"]:
            for (a, b), (c, d) in zip(path, path[1:]):
                lines.append([a % 360, b, c % 360, d])
    np.array(lines, dtype="<f4").tofile(out / "constellations.bin")
    print(len(stars), "stars,", len(lines), "line segments")


if __name__ == "__main__":
    main()
