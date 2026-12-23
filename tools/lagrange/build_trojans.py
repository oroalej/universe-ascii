"""Follow the asteroids that share the orbit of a planet, from 1800 to 2200.

The usual way to draw asteroids is one fixed ellipse for each. For Trojans that fails: their planet keeps
pulling them back and forth, and with fixed ellipses the two swarms of Jupiter dissolve within a century.
So all of them are integrated through the pull of the Sun, planets and Moon with ASSIST, and their orbits
are written down every few years.

Input: the Jupiter Trojans in public/data/asteroids (see ../assets/build_asteroids.py), and `trojans.json`.
Output: public/data/trojans/index.json and orbits.bin, little-endian int16, in the order
[quantity][asteroid][date]. The quantities are a, e cos(pi), e sin(pi), sin(i/2) cos(node), sin(i/2) sin(node),
and the mean longitude minus that of a steady motion, where pi is the longitude of the perihelion.

Run it with the Python of ../ephemeris.
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import assist
import numpy as np
import rebound

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ephemeris"))
from build_small_bodies import GM_SUN_AU_DAY, OBLIQUITY, heliocentric_state  # noqa: E402
from common import J2000, de440, sb441, year_to_tdb  # noqa: E402

DATA = Path(__file__).resolve().parents[2] / "public" / "data"
YEARS = (1800, 2200)
STEP_YEARS = 5
SAMPLE_DAYS = 100
# Semi-major axes in au, to tell whose orbit it is. The steady motion of the longitudes follows from them.
PLANETS = {"mars": 1.52371, "jupiter": 5.2028, "saturn": 9.5371, "uranus": 19.189, "neptune": 30.07}
BARYCENTRES = {"mars": "mars", "jupiter": "jupiter", "saturn": "saturn", "uranus": "uranus", "neptune": "neptune"}
# Bodies with a path and a card of their own.
NAMED_H = {"achilles": (5.2159, 0.1481), "patroclus": (5.206, 0.1391), "hektor": (5.277, 0.0243), "eurybates": (5.2174, 0.0906)}
SCALES = {"a": 4e-6, "k": 1.5e-5, "h": 1.5e-5, "q": 1.5e-5, "p": 1.5e-5, "longitude": np.pi / 32000}


def jupiter_trojans():
    """The Trojans in the asteroid catalogue, without those that the app follows one by one."""
    index = json.loads((DATA / "asteroids" / "index.json").read_text())
    group = next(g for g in index["groups"] if g["name"] == "jupiter trojans")
    rows = np.fromfile(DATA / "asteroids" / "elements.bin", "<f4").reshape(-1, index["stride"])
    rows = rows[group["offset"] : group["offset"] + group["count"]].astype(float)
    out = []
    for a, e, i, node, peri, mean, _, h in rows:
        angles = dict(zip(("i", "node", "peri", "M"), np.degrees([i, node, peri, mean])))
        out.append({"epochJd": index["epochJd"], "a": a, "e": e, "H": h, **angles})
    return out


def listed(planet):
    rows = json.loads((Path(__file__).parent / "trojans.json").read_text())["candidates"][planet]
    keys = ("name", "epoch", "a", "e", "i", "node", "peri", "M", "H")
    bodies = [dict(zip(keys, row)) for row in rows]
    return [body | {"epochJd": body["epoch"] + 2400000.5} for body in bodies]


def integrate(bodies):
    """Heliocentric states on ecliptic axes, shaped (dates, bodies, 6), for bodies with one epoch."""
    ephem = assist.Ephem(de440(), sb441())
    epoch = bodies[0]["epochJd"] - ephem.jd_ref
    start, end = (year_to_tdb(year) + J2000 - ephem.jd_ref for year in YEARS)
    # Some extra at both ends, for the averages.
    dates = np.arange(start - 4000, end + 4000, SAMPLE_DAYS)
    states = np.empty((len(dates), len(bodies), 6))
    for direction in (1, -1):
        sim = rebound.Simulation()
        sun = ephem.get_particle("sun", epoch)
        for body in bodies:
            p, v = heliocentric_state(body)
            sim.add(x=p[0] + sun.x, y=p[1] + sun.y, z=p[2] + sun.z, vx=v[0] + sun.vx, vy=v[1] + sun.vy, vz=v[2] + sun.vz)
        sim.t = epoch
        sim.ri_ias15.min_dt = 1e-2
        extras = assist.Extras(sim, ephem)
        chosen = np.flatnonzero(dates >= epoch) if direction > 0 else np.flatnonzero(dates < epoch)[::-1]
        for k in chosen:
            extras.integrate_or_interpolate(dates[k])
            now = ephem.get_particle("sun", dates[k])
            base = np.array([now.x, now.y, now.z, now.vx, now.vy, now.vz])
            states[k] = [(q.x, q.y, q.z, q.vx, q.vy, q.vz) for q in sim.particles] - base
    c, s = np.cos(OBLIQUITY), np.sin(OBLIQUITY)
    turn = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    states[..., :3] = states[..., :3] @ turn.T
    states[..., 3:] = states[..., 3:] @ turn.T
    return dates + ephem.jd_ref - J2000, states


def elements(states):
    """a, k, h, q, p and the mean longitude, all smooth for round and flat orbits."""
    r, v = states[..., :3], states[..., 3:]
    distance = np.linalg.norm(r, axis=-1)
    a = 1 / (2 / distance - (v * v).sum(-1) / GM_SUN_AU_DAY)
    momentum = np.cross(r, v)
    size = np.linalg.norm(momentum, axis=-1)
    w = momentum / size[..., None]
    half = np.sqrt((1 + w[..., 2]) / 2)  # cos(i/2)
    q, p = -w[..., 1] / (2 * half), w[..., 0] / (2 * half)
    # Axes in the orbital plane that do not depend on where the node is.
    f = np.stack([1 - 2 * p * p, 2 * p * q, -2 * p * half], -1)
    g = np.stack([2 * p * q, 1 - 2 * q * q, 2 * q * half], -1)
    e = np.cross(v, momentum) / GM_SUN_AU_DAY - r / distance[..., None]
    k, h = (e * f).sum(-1), (e * g).sum(-1)
    x, y = (r * f).sum(-1), (r * g).sum(-1)
    b = np.sqrt(1 - h * h - k * k)
    beta = 1 / (1 + b)
    cos_f = k + ((1 - k * k * beta) * x - h * k * beta * y) / (a * b)
    sin_f = h + ((1 - h * h * beta) * y - h * k * beta * x) / (a * b)
    eccentric = np.arctan2(sin_f, cos_f)
    return a, k, h, q, p, eccentric - k * np.sin(eccentric) + h * np.cos(eccentric)


def follow(job):
    planet, bodies = job
    dates, states = integrate(bodies)
    a, k, h, q, p, longitude = elements(states)
    motion = np.sqrt(GM_SUN_AU_DAY / PLANETS[planet] ** 3)
    ahead = np.unwrap(longitude - motion * dates[:, None], axis=0)
    # A Trojan never drifts far from 60 degrees ahead of or behind its planet.
    leader = planet_longitude(planet, dates)
    from_planet = np.unwrap(longitude - leader[:, None], axis=0)
    low, high = np.degrees(from_planet.min(0)), np.degrees(from_planet.max(0))
    middle = (low + high) / 2 % 360
    kept = (high - low < 130) & ((abs(middle - 60) < 35) | (abs(middle - 300) < 35))
    for body, a0, b0, ok in zip(bodies, low, high, kept):
        if not ok or planet != "jupiter":
            print(f"  {planet} {body.get('name', body['H'])}: {a0 % 360:.0f} to {b0 % 360:.0f} degrees{'' if ok else ', left out'}", flush=True)
    # Averages over a few years take out what the other planets do within one orbit.
    epochs = np.array([year_to_tdb(year) for year in range(YEARS[0], YEARS[1] + 1, STEP_YEARS)])
    width = STEP_YEARS * 365.25 / 2.5
    weights = np.exp(-0.5 * ((dates[None] - epochs[:, None]) / width) ** 2)
    weights /= weights.sum(1, keepdims=True)
    ahead -= 2 * np.pi * np.round(ahead.mean(0) / (2 * np.pi))
    table = [weights @ value for value in (a - PLANETS[planet], k, h, q, p, ahead)]
    side = np.where(middle < 180, 1, -1)
    return [
        {"H": round(float(body["H"]), 2), "side": int(side[n]), "values": np.array([t[:, n] for t in table])}
        for n, body in enumerate(bodies)
        if kept[n]
    ]


def planet_longitude(planet, dates):
    ephem = assist.Ephem(de440(), sb441())
    out = []
    for t in dates + J2000 - ephem.jd_ref:
        q, sun = ephem.get_particle(BARYCENTRES[planet], t), ephem.get_particle("sun", t)
        out.append((q.x - sun.x, q.y - sun.y, q.z - sun.z, q.vx - sun.vx, q.vy - sun.vy, q.vz - sun.vz))
    states = np.array(out)
    c, s = np.cos(OBLIQUITY), np.sin(OBLIQUITY)
    turn = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    return np.unwrap(elements(np.concatenate([states[:, :3] @ turn.T, states[:, 3:] @ turn.T], 1)[:, None])[5][:, 0])


def main():
    jobs = []
    jupiter = jupiter_trojans()
    near = lambda b, x: abs(b["a"] - x[0]) < 0.012 and abs(b["e"] - x[1]) < 0.004  # noqa: E731
    jupiter = [b for b in jupiter if not any(near(b, x) and b["H"] < 10 for x in NAMED_H.values())]
    jobs += [("jupiter", jupiter[i::4]) for i in range(4)]
    for planet in ("mars", "saturn", "uranus", "neptune"):
        by_epoch = {}
        for body in listed(planet):
            by_epoch.setdefault(body["epochJd"], []).append(body)
        jobs += [(planet, bodies) for bodies in by_epoch.values()]
    groups = {}
    with ProcessPoolExecutor(max_workers=4) as pool:
        for (planet, _), rows in zip(jobs, pool.map(follow, jobs)):
            groups.setdefault(planet, []).extend(rows)
    index, blocks = [], []
    for planet, rows in groups.items():
        rows.sort(key=lambda row: (-row["side"], row["H"]))
        values = np.array([row["values"] for row in rows])  # [asteroid][quantity][date]
        index.append({
            "planet": planet,
            "a": PLANETS[planet],
            "ahead": sum(row["side"] > 0 for row in rows),
            "behind": sum(row["side"] < 0 for row in rows),
            "H": [row["H"] for row in rows],
        })
        blocks.append(values)
        print(planet, index[-1]["ahead"], "ahead,", index[-1]["behind"], "behind", flush=True)
    scales = list(SCALES.values())
    everything = np.concatenate(blocks).transpose(1, 0, 2)
    # Neptune's are spread over a wider range than an int16 can hold in steps this fine.
    scales[0] = float(np.abs(everything[0]).max() / 32000)
    packed = np.round(everything / np.array(scales)[:, None, None])
    if np.abs(packed).max() > 32767:
        raise SystemExit("A value does not fit")
    out = DATA / "trojans"
    out.mkdir(exist_ok=True)
    packed.astype("<i2").tofile(out / "orbits.bin")
    (out / "index.json").write_text(json.dumps({
        "source": "JPL Small-Body Database, integrated with ASSIST",
        "epochs": [year_to_tdb(year) for year in range(YEARS[0], YEARS[1] + 1, STEP_YEARS)],
        "scales": scales,
        "groups": index,
    }, separators=(",", ":")) + "\n")
    print((out / "orbits.bin").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
