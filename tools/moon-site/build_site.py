"""The hills and the light around the landing place at the south pole of the Moon.

    build_site.py <folder>

Needs numpy, scipy and pillow, and the folder that heights.mjs filled. Writes public/data/moon/south-pole.bin with the
heights and the light in the shade, and south-pole.webp with the sunlight. See README.md.
"""

import gzip
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

OUT = Path(__file__).resolve().parents[2] / "public" / "data" / "moon"
SITE = json.loads((Path(sys.argv[1]) / "site.json").read_text())
RADIUS, FROM, TO = SITE["radius"], SITE["from"], SITE["to"]
SPAN = np.log(TO / FROM)
AROUND, RINGS = SITE["around"], SITE["rings"]
FINE = SITE["light"] * SITE["finer"]
SUN, EARTH = (np.array(SITE[name]["to"]) for name in ("sun", "earth"))
SUN_HALF, EARTH_HALF = (SITE[name]["half"] for name in ("sun", "earth"))

# Rays grow by this share from step to step, and end where they are above all hills, km.
STEP = 1.02
HIGHEST = 7.0
# How much of the sunlight the ground throws back: the geometric albedo of the Moon, NASA Moon Fact Sheet.
ALBEDO = 0.12
# The light of the half lit Earth is 30 times as strong here as it is, or nothing of it could be seen.
EARTHLIGHT = 30 * 5e-5
# Directions and growth of the steps for the light that comes from other slopes.
BOUNCE = {"around": 48, "step": 1.07, "to": 160.0}
# Stored brightness = (light / most) ** (1 / 2.2), as an eye sees it.
MOST = {"sun": 0.8, "shade": 0.04}
# Heights are rounded to this share of the distance, and to no less than so many km.
ROUNDED = (1.2e-4, 2e-5)


class Rings:
    """Numbers on rings around the place, looked up in between."""

    def __init__(self, values):
        self.rings, self.around = values.shape
        # One more direction at the end, which is the first again.
        self.values = np.concatenate([values, values[:, :1]], 1)

    def at(self, away, turn):
        ring = np.log(np.maximum(away, FROM) / FROM) / SPAN * (self.rings - 1)
        way = np.mod(turn / (2 * np.pi), 1) * self.around
        found = map_coordinates(self.values, [np.minimum(ring, self.rings - 1), way], order=1, mode="nearest")
        return np.where(away > TO, 0.0, found)


def grid(rings, around):
    away = FROM * np.exp(SPAN * np.arange(rings) / (rings - 1))
    turn = 2 * np.pi * np.arange(around) / around
    return np.meshgrid(away, turn, indexing="ij")


def places(away, turn, height):
    """On the axes of the place, km. Its middle is the point on the ground there."""
    angle = away / RADIUS
    flat = (RADIUS + height) * np.sin(angle)
    # Without the digits that two large numbers lose.
    up = height * np.cos(angle) - 2 * RADIUS * np.sin(angle / 2) ** 2
    return np.stack([flat * np.sin(turn), flat * np.cos(turn), up], -1)


def upright(points):
    """Unit vectors away from the middle of the ground."""
    along = np.roll(points, -1, 1) - np.roll(points, 1, 1)
    out = np.empty_like(points)
    out[1:-1] = points[2:] - points[:-2]
    out[0], out[-1] = points[1] - points[0], points[-1] - points[-2]
    normal = np.cross(along, out)
    return normal / np.linalg.norm(normal, axis=-1, keepdims=True)


def blocked(points, away, towards, start):
    """How far hills reach above the line to a distant light, as an angle, radians."""
    ground = Rings(HEIGHTS)
    most = np.full(len(points), -1.0)
    way = start.copy()
    left = np.arange(len(points))
    while len(left):
        at = points[left] + way[left, None] * towards
        flat = np.hypot(at[:, 0], at[:, 1])
        centre = RADIUS + at[:, 2]
        above = (flat**2 + 2 * RADIUS * at[:, 2] + at[:, 2] ** 2) / (np.hypot(flat, centre) + RADIUS)
        there = ground.at(RADIUS * np.arctan2(flat, centre), np.arctan2(at[:, 0], at[:, 1]))
        most[left] = np.maximum(most[left], (there - above) / way[left])
        way[left] *= STEP
        left = left[(above < HIGHEST) & (way[left] < 900)]
    return most


def visible(over, half):
    """How much of a round disc is above a level edge that reaches `over` its middle."""
    x = np.clip(over / half, -1, 1)
    return (np.arccos(x) - x * np.sqrt(1 - x * x)) / np.pi


def sunlight(rows):
    points, away, normal = POINTS[rows], AWAY[rows], NORMAL[rows]
    shape = away.shape
    lambert = np.maximum(normal @ SUN, 0).ravel()
    lit = np.zeros(lambert.size)
    facing = lambert > 0
    flat, reach = points.reshape(-1, 3)[facing], away.ravel()[facing]
    lit[facing] = visible(blocked(flat, reach, SUN, reach * 0.005), SUN_HALF)
    return (lit * lambert).reshape(shape)


def shade(column):
    """The light from other slopes that comes from one direction, for all points of the grid."""
    turn = 2 * np.pi * column / BOUNCE["around"]
    way = np.array([np.sin(turn), np.cos(turn)])
    ground, light = Rings(HEIGHTS), Rings(LIGHT)
    away, around = grid(RINGS, AROUND)
    east, north = away * np.sin(around), away * np.cos(around)
    here = ground.at(away, around)
    normal = upright(places(away, around, here))
    ahead, up = normal[..., :2] @ way, normal[..., 2]
    # Up is another way further from the place.
    lean = (np.stack([np.sin(around), np.cos(around)], -1) @ way) * np.sin(away / RADIUS)
    highest = np.full(away.shape, -np.pi / 2)
    total = np.zeros(away.shape)
    step = away * 0.02
    while step.min() < BOUNCE["to"]:
        x, y = east + way[0] * step, north + way[1] * step
        far, toward = np.hypot(x, y), np.arctan2(x, y)
        height = np.arctan((ground.at(far, toward) - here - step**2 / (2 * RADIUS)) / step)
        middle = (np.maximum(height, highest) + highest) / 2 - lean
        cosine = np.maximum(0, ahead * np.cos(middle) + up * np.sin(middle))
        seen = np.maximum(0, np.sin(height) - np.sin(highest)) * (height > highest)
        total += light.at(far, toward) * cosine * seen * (step < BOUNCE["to"])
        highest = np.maximum(highest, height)
        step = step * BOUNCE["step"]
    return total * (2 * np.pi / BOUNCE["around"]) * ALBEDO / np.pi


def stored(light, most):
    return np.uint8(np.rint(np.clip(light / most, 0, 1) ** (1 / 2.2) * 255))


def packed(heights):
    """Differences from what the three neighbours before each point suggest, in steps that grow with the distance."""
    away = FROM * np.exp(SPAN * np.arange(RINGS) / (RINGS - 1))
    out = np.zeros(heights.shape, np.int32)
    before = [0.0] * AROUND
    for ring in range(RINGS):
        step = max(away[ring] * ROUNDED[0], ROUNDED[1])
        row, left, corner = [], 0.0, 0.0
        for i, value in enumerate(heights[ring].tolist()):
            expected = left + before[i] - corner
            steps = round((value - expected) / step)
            left, corner = expected + steps * step, before[i]
            out[ring, i] = steps
            row.append(left)
        before = row
    # Small numbers for small steps in both directions, first all the low bytes and then the high ones.
    zigzag = np.where(out < 0, -2 * out - 1, 2 * out)
    assert zigzag.max() < 65536
    return np.uint8(zigzag & 255).tobytes() + np.uint8(zigzag >> 8).tobytes()


HEIGHTS = np.fromfile(Path(sys.argv[1]) / "fine.f32", np.float32).reshape(FINE, FINE).astype(np.float64)
AWAY, TURN = grid(FINE, FINE)
POINTS = places(AWAY, TURN, HEIGHTS)
NORMAL = upright(POINTS)
LIGHT = None

if __name__ == "__main__":
    parts = [slice(i, i + 32) for i in range(0, FINE, 32)]
    with Pool() as pool:
        LIGHT = np.concatenate(pool.map(sunlight, parts, chunksize=1))
    size = SITE["light"]
    halves = LIGHT.reshape(size, SITE["finer"], size, SITE["finer"]).mean((1, 3))
    np.save(Path(sys.argv[1]) / "light.npy", halves)
    # The first row of a texture is at the bottom.
    picture = Image.fromarray(stored(halves, MOST["sun"])[::-1])
    picture.save(OUT / "south-pole.webp", quality=92, method=6)
    with Pool() as pool:
        dim = sum(pool.imap_unordered(shade, range(BOUNCE["around"])))
    away, turn = grid(RINGS, AROUND)
    heights = np.fromfile(Path(sys.argv[1]) / "grid.f32", np.float32).reshape(RINGS, AROUND).astype(np.float64)
    points = places(away, turn, Rings(HEIGHTS).at(away, turn))
    normal = upright(points)
    earth = visible(blocked(points.reshape(-1, 3), away.ravel(), EARTH, away.ravel() * 0.02), EARTH_HALF)
    dim += EARTHLIGHT * earth.reshape(away.shape) * np.maximum(normal @ EARTH, 0)
    np.save(Path(sys.argv[1]) / "shade.npy", dim)
    print("sunlight: median", np.median(halves), "most", halves.max(), "shade: median", np.median(dim), "most", dim.max())
    faint = stored(dim, MOST["shade"])
    data = packed(heights) + np.diff(faint.ravel(), prepend=np.uint8(0)).tobytes()
    (OUT / "south-pole.bin").write_bytes(gzip.compress(data, 9, mtime=0))
    for name in ("south-pole.bin", "south-pole.webp"):
        print(name, (OUT / name).stat().st_size)
