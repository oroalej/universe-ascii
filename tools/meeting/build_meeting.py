"""Packs the orbits and the simulated stars for the story of the Milky Way and Andromeda. See README.md."""

import gzip
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(sys.argv[1])
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0

KMS = 1.0227121650537077e-3  # kpc per million years, for 1 km/s
STEP = 25  # million years between the rows of the orbits
SIMULATED_FROM = 3000
FIRST, CALM, LAST = 4400, 6400, 8000  # frames of the stars: every 25, then every 50 million years
PLACE_UNIT, SPEED_UNIT = 0.2, 24.0  # kpc, km/s
MILKY_WAY, ANDROMEDA, TRIANGULUM, LMC = range(4)
MASSES = (1.15, 1.3)  # of the two large galaxies when the simulation begins, 10^12 Suns

rng = np.random.default_rng(11)
counted = {"mwDisc": 56000, "mwBulge": 24000, "m31Disc": 80000, "m31Bulge": 42000}
counted |= {"mwGas": 32000, "m31Gas": 28000}
GAS_MASSES = (1.22e10, 1.05e10)  # Suns, as in start.py
counted = {name: int(n * SCALE) for name, n in counted.items()}
starts = np.concatenate([[0], np.cumsum(list(counted.values()))])
SUNS = 80
SHOWN = {"suns": SUNS, "mwDisc": 7400, "mwBulge": 900, "mwFar": 5000}
SHOWN |= {"m31Disc": 9400, "m31Bulge": 1600, "m31Far": 7000, "mwGas": 6600, "m31Gas": 5600}
FAR = 18  # kpc


def read_stars(path):
    """Places and speeds of stars and gas over time, and when each piece of gas became a star, or 0."""
    frames = {}
    with open(path, "rb") as file:
        count = np.fromfile(file, "i4", 1)[0]
        gas = np.fromfile(file, "i4", 1)[0]
        assert count == starts[-1] and gas == starts[-1] - starts[4], (count, gas, starts)
        while len(time := np.fromfile(file, "f4", 1)):
            values = np.fromfile(file, "f4", 6 * count)
            if len(values) < 6 * count:
                # The last thing in the file is not a frame.
                births = np.concatenate([time, values])
                break
            t = round(float(time[0]))
            if t % STEP == 0:
                frames[t] = values.reshape(count, 6)
    assert len(births) == gas, "the simulation has not finished"
    return frames, births


def densest(stars):
    """Middle of the densest part, and its velocity."""
    middle = np.median(stars[:, :3], 0)
    for reach in (20, 8, 4, 2, 1):
        close = stars[np.linalg.norm(stars[:, :3] - middle, axis=1) < reach]
        if len(close) > 20:
            middle = close[:, :3].mean(0)
    return middle


def read_orbits(path):
    """Places of the four galaxies around the centre of mass of the two large ones, with the LMC."""
    rows = np.loadtxt(path)
    times = rows[:, 0]
    bodies = rows[:, 1:].reshape(len(rows), 4, 8)
    there, places, masses = bodies[..., 0] > 0, bodies[..., 1:4].copy(), bodies[..., 7]
    centre = np.zeros((len(rows), 3))
    total = np.zeros(len(rows))
    for i in (MILKY_WAY, ANDROMEDA, LMC):
        weight = masses[:, i] * there[:, i]
        centre += places[:, i] * weight[:, None]
        total += weight
    centre /= total[:, None]
    ends = [float(times[there[:, i]][-1]) if not there[-1, i] else None for i in range(4)]
    # What has merged goes where the other one goes.
    for i, host in ((LMC, MILKY_WAY), (TRIANGULUM, ANDROMEDA)):
        places[~there[:, i], i] = places[~there[:, i], host]
    keep = times % STEP == 0
    return times[keep], places[keep] - centre[keep, None], centre[0], ends


frames, births = read_stars(WORK / "full.bin")
print("frames", min(frames), max(frames), len(frames))
mw_bulge = slice(starts[1], starts[2])
m31_bulge = slice(starts[3], starts[4])
centres = {t: (densest(f[mw_bulge]), densest(f[m31_bulge])) for t, f in frames.items()}
moments = sorted(centres)

# Everything is told from the middle between the two, so that the new galaxy stays in view. It drifts a little
# from the centre of mass, which also counts the tails and the dark matter.
between = np.array([(centres[t][0] * MASSES[0] + centres[t][1] * MASSES[1]) / sum(MASSES) for t in moments])
around = np.pad(between, ((3, 3), (0, 0)), "edge")
between = np.mean([around[i : i + len(between)] for i in range(7)], 0)
drifts = np.gradient(between, moments, axis=0) / KMS
for t, middle, drift in zip(moments, between, drifts):
    frames[t][:, :3] -= middle
    frames[t][:, 3:] -= drift
    centres[t] = tuple(centre - middle for centre in centres[t])
tracks = np.array([np.concatenate(centres[t]) for t in moments])


def simulated_at(t):
    """Middles of both galaxies in the simulation, on a straight line between two frames."""
    return np.array([np.interp(t, moments, track) for track in tracks.T]).reshape(2, 3)



times, merge, origin, ends = read_orbits(WORK / "merge.txt")
for i, t in enumerate(times.astype(int)):
    if t < SIMULATED_FROM:
        continue
    at = simulated_at(t)
    merge[i, MILKY_WAY], merge[i, ANDROMEDA] = at
    merge[i, LMC] = at[0]
    merge[i, TRIANGULUM] -= [np.interp(t, moments, axis) for axis in between.T]
_, miss, _, miss_ends = read_orbits(WORK / "miss.txt")

separations = {t: float(np.linalg.norm(a - b)) for t, (a, b) in centres.items()}
series = sorted(separations.items())
print("apart", [(t, round(d, 1)) for t, d in series if t >= 4300 and t % 100 == 0])

# Stars of the Milky Way as far out as the Sun, on orbits as round as its own.
SPIN = np.array([0, 0, -1.0])
start = frames[FIRST]
disc = start[: starts[1]]
speed = np.median(start[mw_bulge][:, 3:], 0)
place, velocity = disc[:, :3] - centres[FIRST][0], disc[:, 3:] - speed
radius = np.hypot(place[:, 0], place[:, 1])
outward = (place[:, :2] * velocity[:, :2]).sum(1) / radius
around = (place[:, 1] * velocity[:, 0] - place[:, 0] * velocity[:, 1]) / radius
usual = np.median(around[np.abs(radius - 8.2) < 0.5])
like_sun = np.flatnonzero(
    (np.abs(radius - 8.2) < 0.4)
    & (np.abs(outward) < 25)
    & (np.abs(around - usual) < 25)
    & (np.abs(place[:, 2]) < 0.4)
    & (np.abs(velocity[:, 2]) < 20)
)
at_end = frames[min(LAST, max(frames))]
middle = densest(at_end)
final = np.linalg.norm(at_end[like_sun, :3] - middle, axis=1)
ly = lambda kpc: kpc * 3261.56
print("like the Sun", len(like_sun), "usual speed", usual)
suns = {
    "count": int(len(like_sun)),
    "median": round(float(np.median(final)), 1),
    "further": round(float((final > 8.2).mean()), 3),
    "beyond50": round(float((final > 50).mean()), 3),
    "percentiles": [round(float(v), 1) for v in np.percentile(final, [10, 25, 75, 90])],
}
print(suns, [round(ly(v)) for v in np.percentile(final, [10, 50, 90])])

# Stars that are thrown far out draw the bridge, the tails and the shells. More of them are shown than of the others.
away = np.zeros(starts[4])
late = [t for t in moments if 4900 <= t <= LAST and t % 100 == 0]
for t in late:
    stars = frames[t][: starts[4], :3]
    away += np.min([np.linalg.norm(stars - centre, axis=1) for centre in centres[t]], 0) / len(late)
far_out = np.flatnonzero(away > FAR)
print("far out", round(len(far_out) / len(away), 3))

parts = {}
parts["suns"] = rng.choice(like_sun, min(SUNS, len(like_sun)), replace=False)
for name, pool in (
    ("mwDisc", np.arange(starts[1])),
    ("mwBulge", np.arange(starts[1], starts[2])),
    ("mwFar", far_out[far_out < starts[2]]),
    ("m31Disc", np.arange(starts[2], starts[3])),
    ("m31Bulge", np.arange(starts[3], starts[4])),
    ("m31Far", far_out[far_out >= starts[2]]),
    ("mwGas", np.arange(starts[4], starts[5])),
    ("m31Gas", np.arange(starts[5], starts[6])),
):
    pool = np.setdiff1d(pool, np.concatenate(list(parts.values())))
    parts[name] = rng.choice(pool, min(SHOWN[name], len(pool)), replace=False)
# The one with a name ends as far out as half of them do.
order = np.argsort(np.abs(np.linalg.norm(at_end[parts["suns"], :3] - middle, axis=1) - np.median(final)))
parts["suns"] = parts["suns"][order]
chosen = np.concatenate(list(parts.values()))

shown = [t for t in sorted(frames) if FIRST <= t <= LAST and (t <= CALM or (t - CALM) % 50 == 0)]
places = [np.round(frames[t][chosen, :3] / PLACE_UNIT).astype(int) for t in shown]
speeds = [np.clip(np.round(frames[t][chosen, 3:] / SPEED_UNIT), -127, 127).astype(int) for t in shown]


def folded(values):
    """0, -1, 1, -2, 2 ... as 0, 1, 2, 3, 4: small numbers of either sign keep an empty high byte."""
    return np.where(values >= 0, 2 * values, -2 * values - 1)


# Each frame as the difference from where the last one leads. Low bytes, high bytes, then speeds.
low, high, slow = [], [], []
for i, t in enumerate(shown):
    if i == 0:
        change, faster = places[0], speeds[0]
    else:
        reach = (t - shown[i - 1]) * KMS * SPEED_UNIT / 2 / PLACE_UNIT
        led = places[i - 1] + np.floor((speeds[i - 1] + speeds[i]) * reach + 0.5).astype(int)
        change, faster = places[i] - led, speeds[i] - speeds[i - 1]
    assert np.abs(change).max() < 32768 and np.abs(faster).max() < 128
    change = folded(change.T)
    low.append((change & 0xFF).astype("u1"))
    high.append((change >> 8).astype("u1"))
    slow.append(folded(faster.T).astype("u1"))
raw = b"".join(a.tobytes() for group in (low, high, slow) for a in group)
# When the gas that is shown becomes stars, in million years, or 0.
shown_gas = np.concatenate([parts["mwGas"], parts["m31Gas"]]) - starts[4]
raw += np.round(births[shown_gas]).astype("<u2").tobytes()
packed = gzip.compress(raw, 9, mtime=0)
out = ROOT / "public/data/meeting"
out.mkdir(parents=True, exist_ok=True)
(out / "stars.bin").write_bytes(packed)
print("stars", len(chosen), "frames", len(shown), "bytes", len(packed), "of", len(raw))


def rounded(places):
    return [[round(float(v), 1) for v in row] for row in places.reshape(len(places), -1)]


# How fast stars are born, over windows of 50 million years, and how much gas is left.
weights = np.repeat([mass / n for mass, n in zip(GAS_MASSES, np.diff(starts)[4:])], np.diff(starts)[4:])
moments_of_birth = np.arange(FIRST, LAST + 1, STEP)
# Over the 50 million years around each moment, of which the last one has only half.
rates = [weights[np.abs(births - t) <= 25].sum() / (min(50, LAST - t + 25) * 1e6) for t in moments_of_birth]
left = [1 - weights[(births > 0) & (births <= t)].sum() / weights.sum() for t in moments_of_birth]
print("new stars, Suns a year", [(int(t), round(float(v), 1)) for t, v in zip(moments_of_birth, rates)][::2])
print("gas left", round(left[0], 3), round(left[-1], 3))

record = {
    "step": STEP,
    "origin": [round(float(v), 1) for v in origin],
    "merge": {"ends": [None, None, *ends[2:]], "rows": rounded(merge)},
    "miss": {"ends": miss_ends, "rows": rounded(miss)},
    "stars": {
        "times": shown,
        "parts": {name: len(ids) for name, ids in parts.items()},
        "placeUnit": PLACE_UNIT,
        "speedUnit": SPEED_UNIT,
    },
    "suns": suns,
    "births": {
        "rates": [round(float(v), 2) for v in rates],
        "left": [round(float(v), 3) for v in left],
    },
}
text = json.dumps(record, separators=(",", ":"))
(ROOT / "src/core/galaxy/meeting.json").write_text(text + "\n")
print("orbits", len(text))
