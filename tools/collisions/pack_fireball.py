"""Packs the frames of fireball.cpp for the browser: python pack_fireball.py <folder of the frames>

Writes public/data/collisions/fireball.bin, compressed with gzip. Little-endian:
  uint32: how many frames, and cells along x, y and z
  for each frame, float32: seconds since the piece reached the cloud tops, both corners of its box in km, how far the box
    leans over along x for each km up, the density in kg/m3 of the densest gas, how far the wave in the air has got
    along the clouds in km and how strong it is, and five lights: x, y and z in km, kelvin and share of all the light. The
    first light lies under the clouds
  float32: seconds from which on everything flies as if it had left at once
  for each frame three blocks of uint8, x fastest, each as the difference to the value before it: the density of what the
    piece has heated or left, its temperature, and the density of gas from the upper clouds
"""

import gzip
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates

OUT = Path(__file__).parents[2] / "public/data/collisions/fireball.bin"
CELLS = (72, 64, 112)
LOWEST = -12
GAS = 8.314462 / 2.3e-3 * 1e-6
FIRST, LAST = 0.5, 150
DECADES = 2.8
# Even thin gas is full of dust and hides what is behind it. So each height counts by its own densest gas, by this power.
LAYERS = (0.72, 0.4)
COLDEST, HOTTEST = 100, 14000


def read(folder: Path, i: int, row: list[float]):
    t, dx, nx, ny, nz, *low = row
    n = (int(nz), int(ny), int(nx))
    data = np.fromfile(folder / f"frame{i:02d}.bin", "<f4").reshape(8, *n)
    axes = [low[a] + (np.arange(n[2 - a]) + 0.5) * dx for a in range(3)]
    return t, dx, axes, data


def seen_of(t, rho, fire):
    """Early on all hot gas shines. Later only the dust of the comet can be seen, in sunlight."""
    late = np.clip((t - 40) / 80, 0, 1)
    full = 30 + 80 * late
    return rho * (np.minimum(fire, full) / full) ** (1 + late)


def lean_of(axes, dense):
    x, _, z = axes
    up = z > LOWEST
    m = np.sqrt(dense[up]).sum(1)
    h = np.broadcast_to(z[up][:, None], m.shape)
    along = np.broadcast_to(x[None], m.shape)
    hm, xm = np.average(h, weights=m), np.average(along, weights=m)
    return np.average((h - hm) * (along - xm), weights=m) / np.average((h - hm) ** 2, weights=m)


def scales(t, dense, dx, most):
    """The density at each height that counts as full."""
    layers = np.array([np.sort(layer, axis=None)[-12:].mean() for layer in dense])
    layers = np.exp(gaussian_filter1d(np.log(np.maximum(layers, 3e-9)), 5 / dx + 1, mode="nearest"))
    power = np.interp(t, (40, 120), LAYERS)
    return layers**power * most ** (1 - power)


def box_of(t, axes, dense, lean, most):
    """Where nearly all of what can be seen is."""
    x, y, z = axes
    up = z > LOWEST
    full = scales(t, dense, x[1] - x[0], most)[:, None, None]
    part = np.maximum(np.log10(np.maximum(dense, 1e-12) / full) / DECADES + 0.92, 0)[up]
    level = z[up]
    aside = x[None] - lean * level[:, None]
    corners = []
    for places, seen in ((aside, part.sum(1)), (y, part.sum((0, 2))), (level, part.sum((1, 2)))):
        order = np.argsort(places, axis=None)
        share = np.cumsum(seen.ravel()[order]) / seen.sum()
        corners.append(np.interp([0.0006, 0.9994], share, places.ravel()[order]))
    return np.array(corners).T


def main():
    folder = Path(sys.argv[1])
    rows = [[float(v) for v in line.split()] for line in (folder / "frames.txt").read_text().splitlines()]
    chosen = [i for i, row in enumerate(rows) if FIRST <= row[0] <= LAST]
    times = np.array([rows[i][0] for i in chosen])
    boxes, most, leans, frames = [], [], [], []
    for i in chosen:
        _, _, axes, data = read(folder, i, rows[i])
        dense = seen_of(rows[i][0], data[0], data[5])
        leans.append(lean_of(axes, dense))
        frames.append((rows[i][0], axes, dense))
        up = axes[2] > 8
        most.append(np.quantile(dense[up][dense[up] > 1e-7], 0.995))
    leans = gaussian_filter1d(leans, 1.5, mode="nearest")
    boxes = np.array([box_of(*frame, lean, top) for frame, lean, top in zip(frames, leans, most)])
    # The box grows evenly, and never shrinks.
    size = boxes[:, 1] - boxes[:, 0]
    boxes[:, 0] = np.minimum.accumulate(boxes[:, 0] - 0.03 * size)
    boxes[:, 1] = np.maximum.accumulate(boxes[:, 1] + 0.03 * size)
    for side in range(2):
        for axis in range(3):
            line = boxes[:, side, axis]
            sign = np.sign(line[-1])
            grown = np.log(np.maximum(sign * line, 6))
            boxes[:, side, axis] = sign * np.exp(np.maximum(gaussian_filter1d(grown, 1.6, mode="nearest"), grown))
    boxes[:, 0, 2] = LOWEST
    aside = np.maximum(-boxes[:, 0, 1], boxes[:, 1, 1])
    boxes[:, 0, 1], boxes[:, 1, 1] = -aside, aside
    most = np.exp(gaussian_filter1d(np.log(most), 1.2, mode="nearest"))

    heads, blocks, late = [], [], 0.0
    for n, i in enumerate(chosen):
        t, dx, axes, data = read(folder, i, rows[i])
        rho, u, v, w, p, fire, cloud, _ = data
        dense = seen_of(t, rho, fire)
        kelvin = p / rho / GAS
        low, high = boxes[n]
        step = (high - low) / CELLS
        spots = [low[a] + (np.arange(CELLS[a]) + 0.5) * step[a] for a in range(3)]
        first = np.array([axis[0] for axis in axes])
        grid = list(np.meshgrid(*[(spots[a] - first[a]) / dx for a in (2, 1, 0)], indexing="ij"))
        grid[2] = grid[2] + leans[n] * spots[2][:, None, None] / dx
        blur = [max(0.0, 0.45 * step[a] / dx - 0.3) for a in (2, 1, 0)]
        sample = lambda field: map_coordinates(gaussian_filter(field, blur), grid, order=1, mode="constant")
        scale = np.interp(spots[2], axes[2], scales(t, dense, dx, most[n]))[:, None, None]
        logs = lambda field: np.log10(np.maximum(field, 1e-12) / scale) / DECADES + 1
        heat = sample(kelvin * dense + 1e-9 * kelvin) / np.maximum(sample(dense + 1e-9), 1e-12)
        parts = [
            logs(sample(dense)),
            np.log(np.maximum(heat, COLDEST) / COLDEST) / np.log(HOTTEST / COLDEST),
            logs(sample(rho * cloud * (axes[2][:, None, None] > -40))),
        ]
        coded = [np.rint(255 * np.clip(part, 0, 1)).astype(np.uint8) for part in parts]
        # Nobody sees how hot nothing is.
        nothing = (coded[0] == 0) & (gaussian_filter((coded[0] > 0).astype("f4"), 1) < 0.01)
        coded[1][nothing] = 0
        coded = [part & mask for part, mask in zip(coded, (0xFE, 0xFC, 0xF8))]
        blocks += [np.diff(part.ravel(), prepend=np.uint8(0)).astype(np.uint8).tobytes() for part in coded]

        x, y, z = axes
        glows = np.minimum(dense, most[n]) ** 0.6 * (np.maximum(kelvin, 1) / 1000) ** 4 * (dense > 1e-3 * most[n])
        whole = glows.sum()
        lights = []
        by_height = glows.sum((1, 2))
        above = np.where(z > -6, by_height, 0)
        share = np.cumsum(above) / max(above.sum(), 1e-30)
        for part in range(5):
            inside = z <= -6 if part == 0 else (z > -6) & (share > (part - 1) / 4 - 1e-9) & (share <= part / 4 + 1e-9)
            g = glows * inside[:, None, None]
            total = g.sum()
            if total <= 0:
                lights += [0, 0, -20 if part == 0 else 0, COLDEST, 0]
                continue
            lights += [(g * x).sum() / total, (g * y[:, None]).sum() / total, (g * z[:, None, None]).sum() / total]
            lights += [(g * kelvin).sum() / total, total / whole]
        # The wave along the cloud tops: how far out the pressure is not that of calm air.
        level = np.argmin(abs(z - 6))
        middle = np.argmin(abs(x - leans[n] * 6))
        calm = np.median(p[level, :4])
        ratio = p[level] / calm - 1
        line = np.maximum(ratio[:, middle], 0)
        changed = np.nonzero(line > 0.02)[0]
        reach = max(abs(y[changed[0]]), abs(y[changed[-1]])) if len(changed) else 5.0
        near = np.abs(np.abs(y) - reach) < max(0.25 * reach, 2 * dx)
        heads.append([t, *low, *high, leans[n], most[n], reach, line[near].max() if near.any() else 0, *lights])
        if n == len(chosen) - 1:
            z3 = z[:, None, None]
            m = dense * (z3 > 200)
            tries = np.linspace(0, 80, 161)
            off = []
            for start in tries:
                s = t - start
                off.append((m * ((z3 - w * s - 0.0255 / 2 * s**2) ** 2 + (x - u * s) ** 2 + (y[:, None] - v * s) ** 2)).sum())
            late = tries[int(np.argmin(off))]
        print(f"{t:7.2f} s box {np.round(low)} {np.round(high)} km, most {most[n]:.2e}, wave {reach:.0f} km {heads[-1][10]:.2f}, leans {leans[n]:.2f}", flush=True)
    print("leaves at", late)
    raw = b"".join([
        np.array([len(chosen), *CELLS], "<u4").tobytes(),
        np.array(heads, "<f4").tobytes(),
        np.array([late], "<f4").tobytes(),
        *blocks,
    ])
    OUT.write_bytes(gzip.compress(raw, 9, mtime=0))
    print(f"{OUT.stat().st_size / 1e6:.2f} MB, {len(raw) / 1e6:.1f} MB unpacked")


main()
