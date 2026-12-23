"""Pack the shape of asteroid Apophis.

    build_apophis.py <shape.txt of tumbling model 6 from DAMIT>

The model is that of Durech et al. 2026 (A&A 709, A278; CC BY 4.0), worked out from how the brightness of
Apophis changes, and scaled to the stars that it hid in 2021. Such a model has no hollows and no detail, so
everything smaller than about 50 m is made up here: lumps, shallow craters and boulders, sized like those on
Itokawa, an asteroid of the same kind.

The output has the form that build_shapes.py describes, but in centimetres.
"""

import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import ConvexHull, cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_shapes import DIRECTIONS, OUT, normals  # noqa: E402

# Every edge of an icosahedron is cut into this many pieces: 10 n^2 + 2 points, about 5 m apart.
PIECES = 44
CM = 100_000


def sphere(pieces):
    """Evenly spread directions, and the triangles between them."""
    golden = (1 + 5**0.5) / 2
    corners = np.array(
        [(0, y, z * golden) for y in (-1, 1) for z in (-1, 1)]
        + [(x, y * golden, 0) for x in (-1, 1) for y in (-1, 1)]
        + [(x * golden, 0, z) for x in (-1, 1) for z in (-1, 1)]
    )
    corners /= np.linalg.norm(corners[0])
    points, faces, known = [], [], {}

    def number(point):
        key = tuple(np.rint(point * 1e6).astype(int))
        if key not in known:
            known[key] = len(points)
            points.append(point)
        return known[key]

    for a, b, c in ConvexHull(corners).simplices:
        a, b, c = corners[a], corners[b], corners[c]
        if np.dot(np.cross(b - a, c - a), a) < 0:
            b, c = c, b
        rows = []
        for i in range(pieces + 1):
            row = []
            for j in range(pieces + 1 - i):
                point = (a * (pieces - i - j) + b * i + c * j) / pieces
                row.append(number(point / np.linalg.norm(point)))
            rows.append(row)
        for i in range(pieces):
            for j in range(pieces - i):
                faces.append((rows[i][j], rows[i + 1][j], rows[i][j + 1]))
                if i + j < pieces - 1:
                    faces.append((rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
    return np.array(points), np.array(faces)


def noise(points, scale, rng, waves=40):
    """Smooth lumps about `scale` across, between about -1 and 1."""
    ways = rng.normal(size=(waves, 3))
    ways *= rng.uniform(0.6, 1.4, waves)[:, None] / np.linalg.norm(ways, axis=1, keepdims=True)
    phases = rng.uniform(0, 2 * np.pi, waves)
    return np.sin(points @ ways.T * (2 * np.pi / scale) + phases).sum(1) / (waves / 2) ** 0.5 / 1.6


def main():
    rows = Path(sys.argv[1]).read_text().split()
    count = int(rows[0])
    model = np.array(rows[2 : 2 + 3 * count], dtype=float).reshape(-1, 3)
    # It has no hollows, so its plates are those of the hull around its points.
    hull = ConvexHull(model)
    size = (6 * hull.volume / np.pi) ** (1 / 3)
    print(f"{count} points, as large as a ball of {size * 1000:.1f} m")

    ways, corners = sphere(PIECES)
    # From the middle outwards until the first plate.
    slopes = ways @ hull.equations[:, :3].T
    reach = np.where(slopes > 1e-9, -hull.equations[:, 3] / np.maximum(slopes, 1e-9), np.inf).min(1)

    # Rounds off the edges between plates.
    pairs = np.concatenate([corners[:, [0, 1]], corners[:, [1, 2]], corners[:, [2, 0]]])
    pairs = np.concatenate([pairs, pairs[:, ::-1]])
    joined = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(ways), len(ways))).tocsr()
    joined.data[:] = 1
    around = np.asarray(joined.sum(1)).ravel()
    for _ in range(14):
        reach = 0.5 * reach + 0.5 * (joined @ reach) / around

    rng = np.random.default_rng(99942)
    ground = ways * reach[:, None]
    up = normals(ground, corners)
    lift = 0.0055 * noise(ground, 0.17, rng) + 0.0022 * noise(ground, 0.07, rng) + 0.0009 * noise(ground, 0.028, rng)

    # A few shallow craters, softened by what has slid into them.
    tree = cKDTree(ground)
    for wide in (0.062, 0.048, 0.04, 0.033, 0.028, 0.024, 0.021, 0.018, 0.016, 0.015):
        middle = ground[rng.integers(len(ground))]
        for i in tree.query_ball_point(middle, 2 * wide):
            r = np.linalg.norm(ground[i] - middle) / wide
            lift[i] += wide * (0.2 * (min(r, 1) ** 2 - 1) + 0.045 * np.exp(-(((r - 1.05) / 0.28) ** 2)))

    # Boulders lie in fields, and leave some plains free. There are eight times as many of half the size.
    rough = noise(ground, 0.24, rng)
    sizes = 0.0045 * (1 - np.arange(520) / 520) ** (-1 / 3)
    for half in np.minimum(np.sort(sizes)[::-1], 0.019):
        while True:
            at = rng.integers(len(ground))
            if rough[at] > -0.15 + rng.normal(0, 0.12):
                break
        middle = ground[at]
        # Longer than wide, and cut off by a few flat sides.
        long = rng.normal(size=3)
        long -= up[at] * (long @ up[at])
        long /= np.linalg.norm(long)
        cuts = rng.normal(size=(7, 3))
        cuts /= np.linalg.norm(cuts, axis=1, keepdims=True)
        heights = rng.uniform(0.6, 0.95, 7)
        high = rng.uniform(0.4, 0.7)
        for i in tree.query_ball_point(middle, 1.6 * half):
            off = (ground[i] - middle) / half
            off -= long * (off @ long) * 0.28
            flat = off @ off
            if flat >= 1:
                continue
            top = np.sqrt(1 - flat)
            for cut, height in zip(cuts, heights):
                rise = cut @ up[at]
                if rise > 0.15:
                    top = min(top, max(0.0, (height - cut @ off) / rise))
            lift[i] = max(lift[i], lift[at] + half * high * top)

    ground = ground + up * lift[:, None]
    a, b, c = (ground[corners[:, i]] for i in range(3))
    ground *= size / (np.einsum("ij,ij->", a, np.cross(b, c)) / np.pi) ** (1 / 3)
    # A boulder is not hidden by the lumps that it lies on, so its horizon counts from here.
    up = normals(ground, corners)
    away = np.linalg.norm(ground, axis=1)
    a, b, c = (ground[corners[:, i]] for i in range(3))
    print(f"{len(ground)} points, {len(corners)} plates, furthest {away.max() * 1000:.0f} m from the middle")

    sky = np.zeros((len(ground), DIRECTIONS))
    east = np.stack([-up[:, 1], up[:, 0], np.full(len(up), 1e-6)], axis=1)
    east /= np.linalg.norm(east, axis=1, keepdims=True)
    north = np.cross(up, east)
    everything = np.concatenate([ground, (a + b + c) / 3])
    near = cKDTree(everything)
    for i, point in enumerate(ground):
        others = everything[near.query_ball_point(point, 0.16)] - (point + up[i] * 0.0008)
        rise = others @ up[i]
        others, rise = others[rise > 0], rise[rise > 0]
        turn = np.arctan2(others @ north[i], others @ east[i]) * DIRECTIONS / (2 * np.pi)
        np.maximum.at(sky[i], np.rint(turn).astype(int) % DIRECTIONS, rise / np.linalg.norm(others, axis=1))

    (OUT / "apophis.bin").write_bytes(
        np.array([len(ground), len(corners)], dtype="<u2").tobytes()
        + np.rint(ground * CM).astype("<i2").tobytes()
        + corners.astype("<u2").tobytes()
        + np.rint(sky * 255).astype("u1").tobytes()
    )


if __name__ == "__main__":
    main()
