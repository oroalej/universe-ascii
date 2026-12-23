"""Packs the computed collision for the browser.

    python3 tools/moon/pack.py <folder of impact> <folder of gather>

Writes public/data/moon/birth.bin, and what the texts and the camera need to know to src/core/moon/birth.json.
The file is read by src/core/moon/record.ts, which also explains its layout.

Everything is relative to the Earth, whose middle is that of its iron core. The Earth itself is not kept piece by
piece but as a height and a temperature for each direction, on a map that turns with it.
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).parents[2]
G, MOON, EARTH = 0.066743, 73.46, 5972.2
RADIUS = 6.371
HOUR = 3.6
ETA = 1.23

# Map of the Earth's surface, west to east and south to north.
ACROSS, DOWN = 96, 48
# Below this density, g/cm3, there is no ground.
GROUND = 1.0
# Steps of the packed numbers: 1000 km, kelvin, 1000 km, km/s.
PLACE, HEAT, HEIGHT, SPEED = 0.008, 64, 0.001, 0.0008
# Grains start a little before contact, in hours. Until then Theia is a ball.
FROM = -0.15
# So many grains at most, or the file would be too large to load.
GRAINS = 10_000


def read(file):
    head = np.fromfile(file, "<f8", 8)
    return head, np.fromfile(file, "<f4", offset=64).reshape(int(head[1]), 10)


def middle_of(rows):
    core = rows[rows[:, 9] == 1]
    for reach in (6, 4, 4):
        at = np.median(core[:, :3], 0)
        core = core[np.linalg.norm(core[:, :3] - at, axis=1) < reach]
    return core[:, :3].mean(0), core[:, 3:6].mean(0)


def kernel(q):
    far, near = np.maximum(0, 2 - q), np.maximum(0, 1 - q)
    return (0.25 * far**3 - near**3) / np.pi


def directions():
    east = (np.arange(ACROSS) / ACROSS) * 2 * np.pi
    north = ((np.arange(DOWN) + 0.5) / DOWN - 0.5) * np.pi
    north, east = np.meshgrid(north, east, indexing="ij")
    return np.stack([np.cos(north) * np.cos(east), np.cos(north) * np.sin(east), np.sin(north)], -1).reshape(-1, 3)


def surface(place, rho, heat, each, turned):
    """How high the ground is and how hot, for each direction on axes that have turned by an angle."""
    spin = np.array([[np.cos(turned), np.sin(turned), 0], [-np.sin(turned), np.cos(turned), 0], [0, 0, 1]])
    ways = directions() @ spin
    near = np.linalg.norm(place, axis=1) < 13
    place, rho, heat = place[near], rho[near], heat[near]
    wide = np.minimum(ETA * np.cbrt(each / rho), 1.2)
    tree = cKDTree(place)
    steps = np.arange(3.0, 11, 0.16)
    spots = (ways[:, None, :] * steps[None, :, None]).reshape(-1, 3)
    away, who = tree.query(spots, k=24, workers=-1)
    weight = kernel(away / wide[who]) / wide[who] ** 3 * each
    dense = weight.sum(1).reshape(len(ways), -1)
    warm = ((weight / rho[who] * heat[who]).sum(1) / np.maximum((weight / rho[who]).sum(1), 1e-9)).reshape(dense.shape)
    empty = dense < GROUND
    first = np.where(empty.any(1), empty.argmax(1), len(steps) - 1).clip(1)
    line = np.arange(len(ways))
    below, above = dense[line, first - 1], dense[line, first]
    share = ((below - GROUND) / np.maximum(below - above, 1e-6)).clip(0, 1)
    height = steps[first - 1] + share * 0.16
    ground = warm[line, (first - 1).clip(0)]
    shape = (DOWN, ACROSS)
    smooth = lambda values, by: gaussian_filter(values.reshape(shape), by, mode=("nearest", "wrap"))
    return smooth(height, 0.7), smooth(ground, 0.5)


def zigzag(values):
    values = values.astype(np.int32)
    return ((values << 1) ^ (values >> 31)).astype(np.uint16)


def planes(values):
    """Changes from moment to moment change little themselves. Low bytes first, then high ones."""
    steps = values.astype(np.int32)
    steps[:, 2:] = values[:, 2:].astype(np.int32) - 2 * values[:, 1:-1].astype(np.int32) + values[:, :-2]
    steps[:, 1] = values[:, 1].astype(np.int32) - values[:, 0]
    wrapped = ((steps + 32768) % 65536) - 32768
    packed = zigzag(wrapped)
    return (packed & 255).astype(np.uint8).tobytes() + (packed >> 8).astype(np.uint8).tobytes()


def bytes_of(values):
    """Bytes, as the change from the moment before."""
    return np.diff(values.astype(np.int16), axis=1, prepend=0).astype(np.uint8).tobytes()


def impact(folder):
    files = sorted(Path(folder).glob("*.bin"))
    moments, spins, frames = [], [], []
    turned = 0.0
    for file in files:
        head, rows = read(file)
        hours, each = head[0], head[2]
        at, going = middle_of(rows)
        place, speed = rows[:, :3] - at, rows[:, 3:6] - going
        inside = np.linalg.norm(place, axis=1) < 5.5
        lap = (place[inside, 0] * speed[inside, 1] - place[inside, 1] * speed[inside, 0]).sum()
        spin = lap / (place[inside, 0] ** 2 + place[inside, 1] ** 2).sum()
        if moments:
            turned += 0.5 * (spin + spins[-1]) * (hours - moments[-1]) * HOUR
        moments.append(float(hours))
        spins.append(spin)
        frames.append((place.astype(np.float32), rows[:, 6], rows[:, 8], speed.astype(np.float32), turned))
    return moments, spins, frames, rows[:, 9].astype(int), each


def main():
    moments, spins, frames, kind, each = impact(sys.argv[1])
    heights, warmths, outside = [], [], []
    ways = None
    for hours, (place, rho, heat, _, turned) in zip(moments, frames):
        own = kind < 2 if hours < 0.75 else np.ones(len(kind), bool)
        height, warm = surface(place[own], rho[own], heat[own], each, turned)
        heights.append(height)
        warmths.append(warm)
        away = np.linalg.norm(place, axis=1)
        east = (np.arctan2(place[:, 1], place[:, 0]) - turned) / (2 * np.pi) % 1 * ACROSS
        north = (np.arcsin((place[:, 2] / np.maximum(away, 1e-6)).clip(-1, 1)) / np.pi + 0.5) * DOWN - 0.5
        ground = height[north.round().astype(int).clip(0, DOWN - 1), east.round().astype(int) % ACROSS]
        outside.append(away - ground)
    outside = np.array(outside)
    times = np.array(moments)

    used = np.flatnonzero(times >= FROM)
    late = used[times[used] > 0.45]
    shown = (outside[late] > 0.12).any(0)
    # Theia's rock is all in sight at first. What sinks into the Earth at once is only seen from outside.
    shown |= (kind == 2) & (outside[used[:6]] > 0.05).any(0)
    # The app draws a few pieces for each grain, so not all are needed. What stays in orbit is kept first.
    chance = np.random.default_rng(4).random(len(kind))
    lasting = outside[late[-1]] > 1.5
    rank = np.where(shown, chance + ~lasting, 9)
    grains = np.sort(np.argsort(rank, kind="stable")[: min(GRAINS, shown.sum())])
    kept = [(lasting & shown)[grains].sum() / max(1, (lasting & shown).sum()), (~lasting & shown)[grains].sum() / (~lasting & shown).sum()]
    room = np.where(lasting[grains], *np.cbrt(1 / np.maximum(kept, 1e-3)))
    print(len(grains), "grains of", len(kind), "at", len(used), "moments;", len(moments), "maps")

    places = np.zeros((3, len(grains), len(used)), np.int16)
    hot = np.zeros((len(grains), len(used)), np.uint8)
    wide = np.zeros((len(grains), len(used)), np.uint8)
    last = None
    for k, index in enumerate(used):
        place, rho, heat, _, _ = frames[index]
        now = (place[grains] / PLACE).round().clip(-32000, 32000)
        seen = outside[index][grains] > -0.35
        if last is not None:
            now = np.where(seen[:, None], now, last)
        last = now
        places[:, :, k] = now.T
        # 0 for those that are inside the Earth.
        hot[:, k] = np.where(seen, (heat[grains] / HEAT).clip(1, 255), 0)
        spacing = np.cbrt(each / rho[grains]) * room
        wide[:, k] = (128 + 16 * np.log2(spacing)).round().clip(0, 255)

    turns = [frame[4] for frame in frames]
    height = (np.array(heights) / HEIGHT).round().clip(0, 65535).astype(np.uint16)
    warm = (np.array(warmths) / HEAT).round().clip(0, 255).astype(np.uint8)
    maps = height.reshape(len(moments), -1).T.view(np.int16), warm.reshape(len(moments), -1).T

    gathered = sorted(Path(sys.argv[2]).glob("*.bin"))
    balls = [read(file) for file in gathered]
    hours = np.array([head[0] for head, _ in balls])
    start = hours[0]
    # Often at first, while there are many of them and a lot happens.
    keep, due = [], start
    for i, time in enumerate(hours):
        if time >= due - 1e-6:
            keep.append(i)
            due = time + min(6, 1 + 0.05 * (time - start))
    if keep[-1] != len(hours) - 1:
        keep.append(len(hours) - 1)
    gone = np.array([rows[:, 9] for _, rows in balls])
    alone = (gone == -1).sum(0)
    order = np.argsort(-alone, kind="stable")
    heaviest = int(np.argmax(np.where(gone[-1] == -1, balls[-1][1][:, 7], 0)))
    order = np.concatenate([[heaviest], order[order != heaviest]])
    counts = [int((gone[i] == -1).sum()) for i in keep]
    parts = []
    for i, count in zip(keep, counts):
        rows = balls[i][1][order[:count]]
        assert (rows[:, 9] == -1).all()
        parts.append(((rows[:, 1:4] / PLACE).round().clip(-32000, 32000)).T.astype("<i2").tobytes())
        parts.append(((rows[:, 4:7] / SPEED).round().clip(-32000, 32000)).T.astype("<i2").tobytes())
        parts.append((rows[:, 7] / each).round().clip(0, 65535).astype("<u2").tobytes())
    print(len(order), "balls at", len(keep), "moments, left:", counts[:: max(1, len(counts) // 12)])

    # What the balls look like comes from the grains that they were.
    first = balls[0][1]
    where = {int(name): i for i, name in enumerate(grains)}
    same = np.array([where.get(int(name), 65535) for name in first[order, 0]], "<u2")

    head = {
        "place": PLACE, "heat": HEAT, "height": HEIGHT, "speed": SPEED,
        "across": ACROSS, "down": DOWN, "moments": [round(t, 4) for t in moments],
        "turned": [round(float(t), 4) for t in turns],
        "from": int(used[0]), "grains": len(grains),
        "balls": len(order), "hours": [round(float(hours[i]), 3) for i in keep], "left": counts,
        "earth": [round(float(balls[i][0][2]) / EARTH, 5) for i in keep], "each": each,
    }
    text = json.dumps(head).encode()
    text += b" " * (-len(text) % 4)
    data = b"".join([
        np.uint32(len(text)).tobytes(), text,
        *(planes(places[axis]) for axis in range(3)),
        bytes_of(hot), bytes_of(wide), kind[grains].astype(np.uint8).tobytes(),
        planes(maps[0]), bytes_of(maps[1]),
        same.tobytes(), *parts,
    ])
    out = ROOT / "public/data/moon/birth.bin"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(gzip.compress(data, 9, mtime=0))
    print(f"{len(data) / 1e6:.1f} MB, {out.stat().st_size / 1e6:.2f} MB packed")

    summarise(moments, spins, frames, kind, each, balls, heaviest)


def summarise(moments, spins, frames, kind, each, balls, heaviest):
    first, last = balls[0], balls[-1]
    earth = float(last[0][2])
    moon = last[1][heaviest]
    r, v = np.linalg.norm(moon[1:4]), np.linalg.norm(moon[4:7])
    axis = 1 / (2 / r - v**2 / (G * (earth + moon[7])))
    place, _, _, speed, _ = frames[-1]
    away = np.linalg.norm(place, axis=1)
    free = (0.5 * (speed**2).sum(1) - G * float(first[0][2]) / np.maximum(away, 1) > 0) & (away > 8)
    # Where Theia is until it arrives.
    way = []
    for hours, (place, *_) in zip(moments, frames):
        if hours <= 0.05:
            way.append([round(hours, 4), *(round(float(x) * 1000) for x in place[kind >= 2].mean(0))])
    # And the largest clump of what flew on, followed back from just before it falls down again.
    def crowded(place, near=None):
        far = np.flatnonzero((kind == 2) & (np.linalg.norm(place, axis=1) > 9.5))
        if near is not None:
            far = far[np.linalg.norm(place[far] - near, axis=1) < 5]
        if len(far) == 0:
            return None
        crowd = [len(them) for them in cKDTree(place[far]).query_ball_point(place[far], 1.8)]
        middle = place[far[np.argmax(crowd)]]
        return place[far[np.linalg.norm(place[far] - middle, axis=1) < 1.8]].mean(0)

    clump, spot = [], None
    for hours, (place, *_) in reversed(list(zip(moments, frames))):
        if 0.5 < hours < 5.4:
            spot = crowded(place, spot)
            if spot is None:
                break
            clump.insert(0, [round(hours, 4), *(round(float(x) * 1000) for x in spot)])
    record = {
        "about": "What tools/moon/pack.py found in the computed collision. Masses in Moons, lengths in km, times in hours.",
        "theiaWay": way,
        "clumpWay": clump,
        "pieces": len(kind),
        "end": round(moments[-1], 3),
        "orbiting": round(float(first[1][:, 7].sum()) / MOON, 2),
        "fromTheia": round(float((first[1][:, 7] * first[1][:, 8]).sum() / first[1][:, 7].sum()), 2),
        "iron": round(float((kind[first[1][:, 0].astype(int)] % 2).mean()), 3),
        "lost": round(float(free.sum() * each) / MOON, 2),
        "earthTurned": round(float(frames[-1][4]) % (2 * np.pi), 4),
        "earthDay": round(2 * np.pi / spins[-1] / HOUR, 2),
        "gathered": round(float(last[0][0]), 2),
        "moon": {
            "mass": round(float(moon[7]) / MOON, 2),
            "fromTheia": round(float(moon[8]), 2),
            "distance": round(float(axis) * 1000),
            "angle": round(float(np.arctan2(moon[2], moon[1])), 4),
            "lap": round(float(2 * np.pi * np.sqrt(axis**3 / (G * (earth + moon[7]))) / HOUR), 3),
        },
    }
    (ROOT / "src/core/moon/birth.json").write_text(json.dumps(record, indent=2, default=float) + "\n")
    print(json.dumps(record, default=float))


main()
