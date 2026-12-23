"""Pack the torn star and the broken moon for the app.

    pack.py star <folder of star.cpp> [grains to keep]
    pack.py moon <folder of moon.cpp>

Writes public/data/tides/{star,moon}.bin and src/core/tides/{star,moon}.json. Both files are little endian and
start with two uint32: how many moments and how many grains. See `src/core/tides/record.ts`.
"""

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data" / "tides"
NUMBERS = ROOT / "src" / "core" / "tides"

# Units of star.cpp: the mass and radius of the star, and the time that follows from them. The numbers are those
# in src/core/tides/tornStar.ts.
SUN_GM, SUN_KM = 132_712_440_041.279419, 695_700
STAR_MASS, STAR_RADIUS = 0.97, 0.859
UNIT_KM = STAR_RADIUS * SUN_KM
UNIT_DAYS = np.sqrt(UNIT_KM**3 / (SUN_GM * STAR_MASS)) / 86_400

MARS_GM, MARS_RADIUS = 42_828.37, 3396.19


def quantised(places):
    """Places as int16, and the length of one step."""
    step = np.abs(places).max() / 32_767
    return np.rint(places / step).astype("<i2"), float(step)


def round_to(value, figures=4):
    return float(f"{value:.{figures}g}")


def read_star(path):
    head = np.fromfile(path, "<f8", 8)
    rows = np.fromfile(path, "<f4", offset=64).reshape(-1, 9).astype(float)
    return dict(time=head[0], each=head[2], hole=head[3], rg=head[4], place=rows[:, :3], speed=rows[:, 3:6],
                density=rows[:, 6], heat=rows[:, 7], h=rows[:, 8])


def bound_core(star):
    """Which grains the star still holds, found by leaving out the fastest again and again, and its place and speed."""
    place, speed, each = star["place"], star["speed"], star["each"]
    inside = np.argsort(-star["density"])[: len(place) // 20]
    for _ in range(60):
        middle, drift = place[inside].mean(0), speed[inside].mean(0)
        away = np.linalg.norm(place - middle, axis=1)
        order = np.argsort(away)
        # Pull of what is inside each shell, and what the shells further out add.
        mask = np.zeros(len(place), bool)
        mask[inside] = True
        held = np.cumsum(mask[order]) * each
        shell = mask[order] * each / np.maximum(away[order], 1e-3)
        outer = shell[::-1].cumsum()[::-1] - shell
        depth = np.empty(len(place))
        depth[order] = -(held / np.maximum(away[order], 1e-3) + outer)
        energy = 0.5 * ((speed - drift) ** 2).sum(1) + depth + star["heat"]
        reach = np.linalg.norm(middle) / star["hole"] ** (1 / 3)
        now = np.flatnonzero((energy < 0) & (away < 3 * reach))
        if len(now) < 20:
            return now, None, None
        if len(now) == len(inside) and (np.sort(now) == np.sort(inside)).all():
            break
        inside = now
    return inside, middle, drift


def star(folder, keep):
    files = sorted(Path(folder).glob("*.bin"))
    last = read_star(files[-1])
    core, middle, drift = bound_core(last)
    count, each = len(last["place"]), last["each"]
    core_mass = len(core) * each
    free = np.ones(count, bool)
    free[core] = False
    hole, rg = last["hole"], last["rg"]
    away = np.linalg.norm(last["place"], axis=1)
    energy = 0.5 * (last["speed"] ** 2).sum(1) - hole / away * (1 + 3 * rg / away)
    # What comes back, and when: one lap after the star broke up.
    back = free & (energy < 0)
    laps = 2 * np.pi * hole / (-2 * energy[back]) ** 1.5 * UNIT_DAYS
    laps.sort()
    edges = np.geomspace(laps[0] * 0.98, 2000, 26)
    mass, _ = np.histogram(laps, edges)
    rate = mass * each * STAR_MASS / np.diff(edges) * 365.25
    middles = np.sqrt(edges[1:] * edges[:-1])
    peak = middles[np.argmax(rate)]
    escaping = free & (energy > 0)
    speeds = np.sqrt(2 * energy[escaping]) * UNIT_KM / (UNIT_DAYS * 86_400)
    # A typical piece of each half, for its name to follow: the one with the middle energy.
    typical = [np.flatnonzero(half)[np.argsort(energy[half])[half.sum() // 2]] for half in (escaping, back)]
    numbers = dict(
        grains=count,
        torn=round_to(1 - core_mass),
        returns=round_to(back.sum() * each),
        escapes=round_to(escaping.sum() * each),
        firstBack=round_to(laps[int(0.002 * count)]),
        peakBack=round_to(peak, 3),
        halfBack=round_to(np.median(laps), 3),
        fastest=round_to(np.quantile(speeds, 0.99), 3),
        typical=round_to(np.median(speeds), 3),
        # Days after the star broke up, and Suns per year.
        rate=[[round_to(a), round_to(b, 3)] for a, b in zip(middles, rate) if b > 0],
        examples=[[round_to(v, 7) for v in np.concatenate([last["place"][i], last["speed"][i]])] for i in typical],
        core=dict(place=[round_to(v, 7) for v in middle], speed=[round_to(v, 7) for v in drift]) if core_mass > 0 else None,
        end=round_to(last["time"], 6),
    )
    print(json.dumps({k: v for k, v in numbers.items() if k != "rate"}))

    # Every moment holds places relative to the middle of what is densest, so that the star is sharp early on.
    dice = np.random.default_rng(20261223)
    # The surface and the threads matter most to the eye: grains that come off are all kept first.
    pick = dice.permutation(count)[:keep]
    wanted = [-2.0, -1.0, -0.5, 0, 0.5, 1, 1.5, 2, 3, 4, 6, 9.12, 13.87, 21.1, last["time"]]
    moments = [read_star(path) for path in files]
    chosen = [min(moments, key=lambda m: abs(m["time"] - t)) for t in wanted]
    first = moments[0]
    start = first["place"] - first["place"].mean(0)
    depth = np.linalg.norm(start, axis=1)
    out = [np.array([len(chosen), len(pick)], "<u4").tobytes()]
    blocks, spacing = [], []
    for m in chosen:
        dense = np.argsort(-m["density"])[: count // 50]
        at = m["place"][dense].mean(0)
        steps, size = quantised(m["place"][pick] - at)
        out.append(np.array([m["time"], size, *at], "<f4").tobytes())
        blocks.append(steps.tobytes())
        # How far each grain is from its neighbours, 16 steps for each factor of 2.
        spacing.append(np.clip(np.rint(16 * np.log2(m["h"][pick]) + 128), 0, 255).astype("u1").tobytes())
    ending = np.concatenate([last["place"], last["speed"]], axis=1)
    if core_mass > 0:
        ending[core] = np.concatenate([middle, drift])
    out += blocks
    out.append(ending[pick].astype("<f4").tobytes())
    # Where in the star each grain comes from, 0 in the middle and 255 at the surface, and whether it stays in the star.
    out.append(np.rint(np.clip(depth[pick] / depth.max(), 0, 1) * 255).astype("u1").tobytes())
    out.append((~free[pick]).astype("u1").tobytes())
    out += spacing
    write("star", b"".join(out), numbers)


def read_moon(path):
    head = np.fromfile(path, "<f8", 8)
    rows = np.fromfile(path, "<f4", offset=64).reshape(-1, 7).astype(float)
    return dict(time=head[0], lost=head[2], angle=head[3], away=head[4], at=head[5:8], place=rows[:, :3] + head[5:8],
                speed=rows[:, 3:6], radius=rows[:, 6])


def moon(folder):
    moments = [read_moon(path) for path in sorted(Path(folder).glob("*.bin"))]
    broken = next(i for i, m in enumerate(moments) if m["lost"] > 0.5)
    end = moments[-1]
    zero = moments[broken]["time"]
    lap = 2 * np.pi * np.sqrt(moments[broken]["away"] ** 3 / MARS_GM)
    # The base turns at an even pace, that of what is left when it breaks. Everything is told relative to it.
    before = moments[broken - 40]
    turn = (moments[broken]["angle"] - before["angle"]) / (moments[broken]["time"] - before["time"])
    base = moments[broken]["angle"]

    def told(m):
        x, y, z = m["place"].T
        around = np.arctan2(y, x) - (base + turn * (m["time"] - zero))
        return np.stack([np.angle(np.exp(1j * around)), np.hypot(x, y) - moments[broken]["away"], z], axis=1)

    # Laps before and after it breaks.
    wanted = [-9, -0.85, -0.65, -0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.42, 0.55, 0.7, 0.85, 1, 1.2, 1.45, 1.7, 2, 2.3, 2.65, 9]
    near = [min(range(len(moments)), key=lambda i: abs((moments[i]["time"] - zero) / lap - t)) for t in wanted]
    chosen = [moments[i] for i in sorted(set(near))]
    radius = end["radius"]
    # Where the middle of it is, for the camera to follow: days, angle, km. Later there are two arcs and no middle.
    way = []
    for m in chosen:
        if m["time"] - zero > 0.75 * lap:
            break
        x, y, _ = m["at"]
        ahead = np.arctan2(y, x) - (base + turn * (m["time"] - zero))
        way.append([round_to((m["time"] - zero) / 86_400, 5), round(float(np.angle(np.exp(1j * ahead))), 5),
                    round(float(np.median(np.linalg.norm(m["place"], axis=1))), 2)])
    out = [np.array([len(chosen), len(radius)], "<u4").tobytes()]
    blocks = []
    last = None
    for m in chosen:
        places = told(m)
        if last is not None:
            # Grains may be more than half a lap ahead by the end.
            places[:, 0] += 2 * np.pi * np.rint((last - places[:, 0]) / (2 * np.pi))
        last = places[:, 0]
        # Angles as km along the orbit, so that one step suits all three.
        places = places * [moments[broken]["away"], 1, 1]
        steps, size = quantised(places)
        out.append(np.array([(m["time"] - zero) / 86_400, size, m["lost"], m["away"], 0], "<f4").tobytes())
        blocks.append(steps.tobytes())
    # Where the ends of both arcs are, for their names: days, angle and km of what gets ahead, and of what falls behind.
    final = told(end)[:, 0]
    arcs = []
    for m in chosen:
        places = told(m)
        row = [round_to((m["time"] - zero) / 86_400, 5)]
        for side in (final > 0.25, final < -0.25):
            row += [round(float(np.median(places[side, 0])), 4), round(float(np.median(places[side, 1])) + moments[broken]["away"], 1)]
        arcs.append(row)
    out += blocks
    out.append(np.concatenate([end["place"], end["speed"]], axis=1).astype("<f4").tobytes())
    out.append(radius.astype("<f4").tobytes())
    away = np.linalg.norm(end["place"], axis=1)
    energy = 0.5 * (end["speed"] ** 2).sum(1) - MARS_GM / away
    axis = -MARS_GM / (2 * energy)
    swing = np.cross(end["place"], end["speed"])
    oval = np.sqrt(np.maximum(0, 1 - (swing**2).sum(1) / (MARS_GM * axis)))
    weight = radius**3
    order = np.argsort(axis)
    share = np.cumsum(weight[order]) / weight.sum()
    at = lambda s: float(axis[order][np.searchsorted(share, s)])
    first = next(m for m in moments if m["lost"] > 0.002)
    numbers = dict(
        grains=len(radius),
        smallest=round_to(radius.min(), 3),
        largest=round_to(radius.max(), 3),
        breaksAt=round_to(moments[broken]["away"]),
        firstLoss=round_to(first["away"]),
        lapHours=round_to(lap / 3600),
        turnPerDay=round_to(turn * 86_400, 9),
        base=round_to(float(np.angle(np.exp(1j * base))), 7),
        way=way,
        arcs=arcs,
        endDays=round_to((end["time"] - zero) / 86_400, 7),
        lostAtEnd=round_to(end["lost"]),
        # Half of the rubble is between these distances, and nine tenths between the others, km.
        half=[round_to(at(0.25)), round_to(at(0.75))],
        most=[round_to(at(0.05)), round_to(at(0.95))],
        ovalness=round_to(float(np.median(oval)), 2),
    )
    print(json.dumps(numbers))
    write("moon", b"".join(out), numbers)


def write(name, data, numbers):
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / f"{name}.bin").write_bytes(data)
    (NUMBERS / f"{name}.json").write_text(json.dumps(numbers, separators=(",", ":")) + "\n")
    print(f"{name}.bin: {len(data) / 1e6:.2f} MB")


if __name__ == "__main__":
    if sys.argv[1] == "star":
        star(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 12_000)
    else:
        moon(sys.argv[2])
