"""Pack the measured shape of comet 67P.

    build_shapes.py <CG_SPC_SHAP5_006K_CART.WRL>

Output, little endian: the numbers of points and triangles (2 x uint16), the points in metres on
body-fixed axes (3 x int16 each), the corners of the triangles (3 x uint16 each), and for every point
the height of its horizon in 16 directions (uint8 each, 255 = straight up, 0 = level or lower).
"""

import re
import sys
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "shapes"
DIRECTIONS = 16
# Every plate is looked at in a grid with this many steps along each side.
PLATE_STEPS = 4


def read(path):
    text = path.read_text()
    points, corners = re.findall(r"point\s*\[(.*?)\].*?coordIndex\s*\[(.*?)\]", text, re.S)[0]
    # The line with the numbers of points and plates is a comment.
    points = np.array(re.sub(r"#.*", "", points).replace(",", " ").split(), dtype=float).reshape(-1, 3)
    corners = np.array(re.sub(r"#.*", "", corners).replace(",", " ").split(), dtype=int).reshape(-1, 4)
    assert (corners[:, 3] == -1).all()
    # The file has one point that no plate uses.
    used, corners = np.unique(corners[:, :3], return_inverse=True)
    return points[used], corners.reshape(-1, 3)


def normals(points, corners):
    a, b, c = (points[corners[:, i]] for i in range(3))
    # The cross product is as long as twice the area, so large plates count for more.
    faces = np.cross(b - a, c - a)
    out = np.zeros_like(points)
    for i in range(3):
        np.add.at(out, corners[:, i], faces)
    return out / np.linalg.norm(out, axis=1, keepdims=True)


def horizons(points, corners, up):
    """Sine of the height above which the sky is free, for each point and direction, from the east to the north."""
    # The same axes as in the shader, src/render/shaders/body.ts.
    east = np.stack([-up[:, 1], up[:, 0], np.full(len(up), 1e-6)], axis=1)
    east /= np.linalg.norm(east, axis=1, keepdims=True)
    north = np.cross(up, east)
    steps = range(PLATE_STEPS + 1)
    weights = np.array([(i, j, PLATE_STEPS - i - j) for i in steps for j in steps if i + j <= PLATE_STEPS])
    ground = np.einsum("kc,pcx->pkx", weights / PLATE_STEPS, points[corners]).reshape(-1, 3)
    out = np.zeros((len(points), DIRECTIONS))
    for i, point in enumerate(points):
        # Seen from a little above, so that a point is not hidden by its own plates.
        away = ground - (point + up[i] * 0.005)
        rise = away @ up[i]
        away, rise = away[rise > 0], rise[rise > 0]
        turn = np.arctan2(away @ north[i], away @ east[i]) * DIRECTIONS / (2 * np.pi)
        np.maximum.at(out[i], np.rint(turn).astype(int) % DIRECTIONS, rise / np.linalg.norm(away, axis=1))
    return out


def main():
    points, corners = read(Path(sys.argv[1]))
    up = normals(points, corners)
    a, b, c = (points[corners[:, i]] for i in range(3))
    print(f"{len(points)} points, {len(corners)} plates, {(a * np.cross(b, c)).sum() / 6:.2f} cubic km")
    sky = horizons(points, corners, up)
    OUT.mkdir(exist_ok=True)
    (OUT / "67p.bin").write_bytes(
        np.array([len(points), len(corners)], dtype="<u2").tobytes()
        + np.rint(points * 1000).astype("<i2").tobytes()
        + corners.astype("<u2").tobytes()
        + np.rint(sky * 255).astype("u1").tobytes()
    )


if __name__ == "__main__":
    main()
