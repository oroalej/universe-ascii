"""Draw a ground for each visitor from another star. Nobody has seen what they look like.

    build_visitor_shapes.py

The widths are published (see WIDTHS). Every bump, edge and pit is made up, so that they do not look like
perfect eggs. The files are like those of build_shapes.py, with a finer step for the small one.
"""

from pathlib import Path

import numpy as np
from build_shapes import horizons, normals

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "shapes"
SPLITS = 4  # 2562 points

# Full widths in metres, the steps per km in the file, how lumpy, how many pits, and a seed.
WIDTHS = {
    # Mashchenko 2019, MNRAS 489, 3003: the disc that fits the light best, for an albedo of 0.1.
    "oumuamua": ((115, 111, 19), 100_000, 0.16, 16, 5),
    # Jewitt et al. 2020, ApJL 888, L23: a radius of 0.2 to 0.5 km. Its shape is not known.
    "borisov": ((900, 780, 690), 20_000, 0.2, 26, 11),
    # Hui et al. 2026, ApJL 999, L37: 1.3 km in radius, and at least twice as long as wide.
    "atlas-3i": ((4130, 2060, 2060), 10_000, 0.18, 34, 23),
}


def ball(splits):
    """Points evenly spread over a sphere, from the 20 faces of an icosahedron."""
    g = (1 + 5**0.5) / 2
    points = [(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g)]
    points += [(0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]
    faces = "0 11 5 0 5 1 0 1 7 0 7 10 0 10 11 1 5 9 5 11 4 11 10 2 10 7 6 7 1 8"
    faces += " 3 9 4 3 4 2 3 2 6 3 6 8 3 8 9 4 9 5 2 4 11 6 2 10 8 6 7 9 8 1"
    points = [np.array(p) / np.linalg.norm(p) for p in points]
    corners = np.array(faces.split(), dtype=int).reshape(-1, 3)
    for _ in range(splits):
        halfway = {}

        def middle(a, b):
            key = (min(a, b), max(a, b))
            if key not in halfway:
                p = points[a] + points[b]
                points.append(p / np.linalg.norm(p))
                halfway[key] = len(points) - 1
            return halfway[key]

        split = []
        for a, b, c in corners:
            ab, bc, ca = middle(a, b), middle(b, c), middle(c, a)
            split += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        corners = np.array(split)
    return np.array(points), corners


def lumps(random, on, sizes):
    """Smooth hills and hollows between about -1 and 1, made of waves in many directions."""
    out = np.zeros(len(on))
    for size, height in sizes:
        for _ in range(24):
            way = random.normal(size=3)
            way *= size / np.linalg.norm(way)
            out += height * np.cos(on @ way + random.uniform(0, 2 * np.pi)) / 24**0.5
    return out


def rough(widths, amount, pits, seed):
    random = np.random.default_rng(seed)
    on, corners = ball(SPLITS)
    half = np.array(widths) / 2
    ground = 1 + amount * lumps(random, on, [(2.2, 0.75), (4.5, 0.45), (9, 0.22), (18, 0.1)])
    for _ in range(pits):
        middle = random.normal(size=3)
        middle /= np.linalg.norm(middle)
        wide = random.uniform(0.09, 0.34)
        far = np.linalg.norm(on - middle, axis=1) / wide
        rim = 0.25 * np.exp(-(((far - 1.05) / 0.22) ** 2))
        ground += wide * 0.3 * (rim - np.clip(1 - far**2, 0, None))
    points = on * ground[:, None] * half
    # Lumps must not make it wider than it is said to be.
    middle = (points.max(axis=0) + points.min(axis=0)) / 2
    points = (points - middle) * np.array(widths) / np.ptp(points, axis=0)
    return points / 1000, corners


def main():
    for name, (widths, steps, amount, pits, seed) in WIDTHS.items():
        points, corners = rough(widths, amount, pits, seed)
        up = normals(points, corners)
        # In the units of comet 67P, because the distances in there are.
        sky = horizons(points / np.abs(points).max() * 2.6, corners, up)
        assert np.abs(points * steps).max() < 32767
        (OUT / f"{name}.bin").write_bytes(
            np.array([len(points), len(corners)], dtype="<u2").tobytes()
            + np.rint(points * steps).astype("<i2").tobytes()
            + corners.astype("<u2").tobytes()
            + np.rint(np.clip(sky, 0, 1) * 255).astype("u1").tobytes()
        )
        print(name, len(points), "points,", np.ptp(points, axis=0) * 1000, "m wide")


if __name__ == "__main__":
    main()
