"""Packs the break-up of comet Shoemaker-Levy 9 that breakup.cpp has worked out into public/data/collisions/breakup.bin.

    pip install numpy
    python pack_breakup.py <folder with the files of breakup.cpp>

The file: how many moments and grains (two uint32), the time in hours and the length of one step in km of each moment
(float32), the radius of each grain in km (float32), three steps for each grain at each moment (int16), and how much
sunlight reaches each grain at each moment (uint8).
"""

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
# Hours from the closest approach: close together while it is seen from close up.
WANTED = np.concatenate([
    [-2, -1.25, -0.75, -0.5],
    np.arange(-2, 4) / 6,
    np.arange(0.75, 2, 0.25),
    np.arange(2, 5, 0.5),
    np.arange(5, 12.6, 0.75),
    np.arange(14, 18, 1),
    np.arange(18, 32, 2),
    np.arange(32, 45, 3),
])
# Longitude and latitude of the Sun on ecliptic axes, as seen from Jupiter in July 1992: JPL DE440.
SUN = np.radians([-10.3, -1.2])
OBLIQUITY = np.radians(84381.448 / 3600)


def read(path):
    data = path.read_bytes()
    return np.frombuffer(data[:64]), np.frombuffer(data[64:], "<f4").reshape(-1, 7)


def sunlight(places, radii, sun):
    """Share of each grain, seen from the Sun, that no other grain covers."""
    side = np.cross(sun, [0.3, 0.5, 0.81])
    side /= np.linalg.norm(side)
    u, v, depth = places @ side, places @ np.cross(sun, side), places @ sun
    dot = radii.min() / 3
    low = np.array([u.min(), v.min()]) - radii.max() - dot
    cells = {}
    mine = []
    for i in range(len(places)):
        reach = int(np.ceil(radii[i] / dot))
        a, b = int((u[i] - low[0]) / dot), int((v[i] - low[1]) / dot)
        own = [
            (a + x, b + y)
            for x in range(-reach, reach + 1)
            for y in range(-reach, reach + 1)
            if x * x + y * y <= (radii[i] / dot) ** 2
        ]
        mine.append(own)
        for cell in own:
            if cells.get(cell, -1e9) < depth[i]:
                cells[cell] = depth[i]
    # Grains that only stick out a little in front of a grain do not take its light.
    return np.array([
        np.mean([cells[cell] < depth[i] + 1.2 * radii[i] for cell in own]) for i, own in enumerate(mine)
    ])


def main():
    files = sorted(Path(sys.argv[1]).glob("*.bin"))
    frames = [read(path) for path in files]
    hours = np.array([head[0] / 3600 for head, _ in frames])
    chosen = sorted({int(np.argmin(np.abs(hours - want))) for want in WANTED if want <= hours[-1] + 0.01})
    axes = np.array(json.loads((ROOT / "src/core/collisions/comet.json").read_text())["closest"]["axes"]).reshape(3, 3)
    lon, lat = SUN
    x, y, z = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)
    icrf = np.array([x, y * np.cos(OBLIQUITY) - z * np.sin(OBLIQUITY), y * np.sin(OBLIQUITY) + z * np.cos(OBLIQUITY)])
    sun = axes.T @ icrf
    print("the Sun is towards", sun.round(3))
    radii = frames[0][1][:, 6]
    places, lights, heads = [], [], []
    for i in chosen:
        place = frames[i][1][:, :3].astype(float)
        step = np.abs(place).max() / 32000
        heads.append([hours[i], step])
        places.append((place / step).round().astype("<i2"))
        lights.append((255 * sunlight(place, radii, sun)).round().astype("u1"))
    target = ROOT / "public/data/collisions/breakup.bin"
    with target.open("wb") as out:
        np.array([len(chosen), len(radii)], "<u4").tofile(out)
        np.array(heads, "<f4").tofile(out)
        radii.astype("<f4").tofile(out)
        np.concatenate(places).tofile(out)
        np.concatenate(lights).tofile(out)
    print(len(chosen), "moments,", target.stat().st_size, "bytes, lit", np.mean(lights) / 255)


main()
