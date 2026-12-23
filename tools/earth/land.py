"""Hills, valleys, rivers and lakes for the maps of the ancient Earth, on a grid with north on top.

The published maps show where the land and its mountains lay, but they are smooth: no ridges, valleys or rivers. Those
are worked out here. The ridges are made up. The rivers follow from them, from the height of the land and from the rain.
"""

import heapq

import numpy as np
from scipy.ndimage import gaussian_filter

ROUND = ("nearest", "wrap")


def rise(low, high, value):
    """0 below one value, 1 above the other, smooth in between."""
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def roughen(height, hills, ridges, seam):
    """Adds ridges and valleys to mountains, and hills to plains.

    seam: 1 next to the edges of plates, where the pattern would tear."""
    calm = 1 - seam
    steep = np.hypot(*np.gradient(gaussian_filter(height, 2, mode=ROUND)))
    mountains = np.maximum(rise(0.5, 1.8, height), 0.9 * rise(0.04, 0.2, steep) * rise(0.05, 0.4, height))
    out = height + calm * mountains * 2.2 * (ridges - 0.5)
    out += calm * 0.2 * hills * rise(0.05, 0.4, height) * (1 - mountains)
    # What stood above the sea stays there.
    return np.where(height > 0, np.maximum(out, np.minimum(height, 0.08)), height)


NEIGHBOURS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def flood(height, sea):
    """Fills every hollow up to its lowest rim, from the coasts inwards (Barnes et al. 2014, "Priority-Flood").

    Returns the order in which cells are reached, and the cell that each one drains to."""
    high, wide = height.shape
    level = height.ravel().tolist()
    done = sea.ravel().tolist()
    down = [-1] * (wide * high)
    heap = []
    near_land = np.zeros_like(sea)
    for i, j in NEIGHBOURS:
        near_land |= np.roll(np.roll(~sea, i, 0), j, 1)
    for cell in np.flatnonzero((sea & near_land).ravel()).tolist():
        heap.append((level[cell], cell))
    heapq.heapify(heap)
    order = []
    push, pop = heapq.heappush, heapq.heappop
    while heap:
        here, cell = pop(heap)
        row, column = divmod(cell, wide)
        for i, j in NEIGHBOURS:
            r = row + i
            if r < 0 or r >= high:
                continue
            other = r * wide + (column + j) % wide
            if done[other]:
                continue
            done[other] = True
            down[other] = cell
            if level[other] < here + 1e-6:
                level[other] = here + 1e-6
            order.append(other)
            push(heap, (level[other], other))
    return np.array(level).reshape(high, wide), np.array(order, int), down


def steepest(level, sea, down):
    """The lowest neighbour of each cell of land, by how far away it is."""
    high, wide = level.shape
    lat = np.radians(90 - (np.arange(high) + 0.5) / high * 180)
    cells = np.arange(high * wide).reshape(high, wide)
    best = np.zeros_like(level)
    to = np.array(down).reshape(high, wide)
    for i, j in NEIGHBOURS:
        far = np.hypot(i, j * np.maximum(np.cos(lat), 0.05))[:, None]
        other = np.roll(np.roll(level, -i, 0), -j, 1)
        if i:
            other[0 if i < 0 else -1] = np.inf
        fall = (level - other) / far
        better = fall > best
        best = np.where(better, fall, best)
        to = np.where(better, np.roll(np.roll(cells, -i, 0), -j, 1), to)
    return np.where(sea, -1, to)


def rivers(height, runoff, thirst, square_km):
    """Water that flows through each cell of land, km3 a year, and how deep the hollows are that it fills, km.

    runoff: what is left of the rain, mm a year. thirst: how much a river loses to dry air on its way, mm a year."""
    sea = height < 0
    level, order, down = flood(height, sea)
    # Slopes decide, and across filled hollows the way to their outlet.
    to = steepest(level, sea, down).ravel()
    order = order[np.argsort(-level.ravel()[order], kind="stable")]
    water = (runoff * square_km * 1e-6).ravel().tolist()
    lost = (thirst * square_km * 1e-6).ravel().tolist()
    ways = to.tolist()
    for cell in order.tolist():
        left = water[cell] - lost[cell]
        if left <= 0:
            water[cell] = 0.0
            continue
        water[cell] = left
        if ways[cell] >= 0:
            water[ways[cell]] += left
    flow = np.array(water).reshape(height.shape)
    return np.where(sea, 0, flow), np.where(sea, 0, level - height)


def width_of(flow):
    """How strong a river is drawn, 0 to 1: from 12 km3 a year, a tenth of the Rhine's 70, up to the Amazon."""
    return np.clip(np.log10(np.maximum(flow, 1e-6) / 12) / 2.3, 0, 1)
