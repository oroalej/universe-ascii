"""Shapes of the asteroids Didymos and Dimorphos.

The shape models of the DART team lie at NASA's Planetary Data System, which could not be reached when this was written.
So the shapes are drawn: with the measured lengths of their axes (Daly et al. 2024, Richardson et al. 2024), a ridge around
the equator of Didymos, and boulders as numerous and as large as the counts say (Pajola et al. 2024), at places that are made
up. Writes public/data/collisions/asteroids.bin: for each body the numbers of points and triangles, the points in steps of 2
cm, and the triangles.

    pip install numpy scipy
    python asteroids.py
"""

from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull, cKDTree

TARGET = Path(__file__).resolve().parents[2] / "public/data/collisions/asteroids.bin"
STEP = 0.02
# Where DART hit, degrees north and east. Its own surroundings are drawn by the app.
SITE = (-8.84, 264.3)
# Large boulders with a known place: metres, degrees north and east (Gazetteer of Planetary Nomenclature: Gong, Carillon
# and Dhol Saxum). Barnouin et al. 2024 name one of 160 m on Didymos, without a place.
NAMED = {
    "didymos": [(22, (5.8, 1.9)), (85, (-59, 311.7)), (160, (38, 150))],
    "dimorphos": [(15, (6, 193))],
}


def directions(count):
    """Evenly spread over a sphere."""
    i = np.arange(count) + 0.5
    z = 1 - 2 * i / count
    turn = np.pi * (1 + 5**0.5) * i
    flat = np.sqrt(1 - z * z)
    return np.column_stack([np.cos(turn) * flat, np.sin(turn) * flat, z])


def towards(lat, lon):
    lat, lon = np.radians([lat, lon])
    return np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def rolling(way, waves, rng):
    """Smooth hills without a direction, about one high and low."""
    k = rng.normal(size=(28, 3)) * waves
    return np.cos(way @ k.T + rng.uniform(0, 2 * np.pi, 28)).sum(1) / 28**0.5 * 2**0.5


def ellipsoid(way, axes):
    return 1 / np.sqrt(((way / (np.array(axes) / 2)) ** 2).sum(1))


def blocks(points, sizes, rng, allowed, named=()):
    """Boulders that stick out of the ground: blocks that stand askew and have flat sides."""
    ups = points / np.linalg.norm(points, axis=1)[:, None]
    tree = cKDTree(points)
    raised = np.zeros(len(points))
    for size, place in [*named, *((size, None) for size in sizes)]:
        at = np.argmax(ups @ towards(*place)) if place else rng.integers(len(points))
        while not place and not allowed(ups[at], size):
            at = rng.integers(len(points))
        near = np.array(tree.query_ball_point(points[at], 0.8 * size))
        off = points[near] - points[at]
        up = ups[at]
        east = np.cross(up, rng.normal(size=3))
        east /= np.linalg.norm(east)
        north = np.cross(up, east)
        half = 0.5 * size * np.array([1, rng.uniform(0.62, 0.9)])
        x, y = off @ east / half[0], off @ north / half[1]
        # Its top is a plane that leans, and its corners are cut off.
        lean = rng.normal(size=2) * 0.28
        # The largest ones are flat.
        top = min(size, 40 * (size / 40) ** 0.35) * rng.uniform(0.3, 0.48) * (1 + lean[0] * x + lean[1] * y)
        side = np.maximum(np.maximum(abs(x), abs(y)), 0.74 * (abs(x) + abs(y)))
        height = top * np.clip((1.08 - side) / 0.2, 0, 1)
        raised[near] = np.maximum(raised[near], height)
    return points + ups * raised[:, None]


def pits(way, radius, count, wide, rng):
    """Shallow old craters."""
    out = np.zeros(len(way))
    for _ in range(count):
        middle = rng.normal(size=3)
        middle /= np.linalg.norm(middle)
        across = rng.uniform(*wide)
        away = radius * np.arccos(np.clip(way @ middle, -1, 1)) / (across / 2)
        out += across * (-0.11 * np.exp(-((away / 0.72) ** 2) * 1.6) + 0.035 * np.exp(-(((away - 1.02) / 0.22) ** 2)))
    return out


def many(least, most, count, slope, rng):
    """Sizes of boulders: many small ones and few large ones."""
    return np.sort(np.minimum(most, least * rng.random(count) ** (-1 / slope)))[::-1]


def fitted(points, axes):
    """Moved and stretched to the measured axes. Single boulders may stick out."""
    low, high = np.percentile(points, [0.4, 99.6], axis=0)
    return (points - (low + high) / 2) * np.array(axes) / (high - low)


def didymos():
    rng = np.random.default_rng(730)
    axes = (819, 801, 607)
    way = directions(12_000)
    lat = np.abs(way[:, 2])
    # Steep straight sides that meet in a ridge at the equator, and a flat top and bottom.
    radius = ellipsoid(way, axes) * (1 - 0.045 * np.sin(np.pi * np.clip(lat / 0.85, 0, 1)) ** 1.5)
    radius *= 1 + 0.016 * rolling(way, 2.2, rng) + 0.008 * rolling(way, 5, rng) + 0.004 * rolling(way, 13, rng)
    radius += pits(way, 365, 14, (60, 190), rng)
    points = way * radius[:, None]
    # The lowlands around the equator are smooth.
    sizes = np.concatenate([[93], many(26, 80, 181, 2.6, rng)])
    points = blocks(points, sizes, rng, lambda up, size: abs(up[2]) > (0.3 if size > 45 else 0.22), NAMED["didymos"])
    return way, fitted(points, axes)


def dimorphos():
    rng = np.random.default_rng(150)
    axes = (179, 169, 115)
    way = directions(16_000)
    radius = ellipsoid(way, axes)
    radius *= 1 + 0.02 * rolling(way, 2, rng) + 0.012 * rolling(way, 6, rng) + 0.006 * rolling(way, 15, rng)
    points = way * radius[:, None]
    site = towards(*SITE)
    clear = lambda up, size: 80 * np.arccos(np.clip(up @ site, -1, 1)) > 13 + 0.6 * size
    points = blocks(points, many(4.6, 16, 560, 2.9, rng), rng, clear, NAMED["dimorphos"])
    return way, fitted(points, axes)


def packed(way, points):
    corners = ConvexHull(way).simplices.copy()
    a, b, c = (way[corners[:, i]] for i in range(3))
    turned = np.einsum("ij,ij->i", np.cross(b - a, c - a), a) < 0
    corners[turned] = corners[turned][:, [0, 2, 1]]
    # Neighbours next to each other make a smaller file.
    corners = corners[np.lexsort(corners.T[::-1])]
    a, b, c = (points[corners[:, i]] for i in range(3))
    volume = np.einsum("ij,ij->i", np.cross(a, b), c).sum() / 6
    print(f"{len(points)} points, {len(corners)} triangles, as wide as a ball of {(6 * volume / np.pi) ** (1 / 3):.0f} m")
    whole = lambda data: data + b"\0" * (-len(data) % 4)
    steps = np.rint(points / STEP).astype("<i2")
    return (
        np.array([len(points), len(corners)], "<u4").tobytes()
        + whole(steps.tobytes())
        + whole(corners.astype("<u2").tobytes())
    )


data = packed(*didymos()) + packed(*dimorphos())
TARGET.write_bytes(data)
print(len(data), "bytes")
