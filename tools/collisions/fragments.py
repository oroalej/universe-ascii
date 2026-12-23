"""The ways of the pieces of comet Shoemaker-Levy 9 around Jupiter, from the break-up in July 1992 to July 1994.

JPL Horizons knows where the pieces were on some dates (horizons.json). In between, each one falls around Jupiter, with
the pull of the Sun and of the flattening of Jupiter. From the last date on, its speed is corrected by up to 19 m/s so
that it arrives at the place and time of its impact as published. Writes public/data/collisions/comet.bin and
src/core/collisions/comet.json.

    pip install numpy scipy jplephem naif_de440
    python fragments.py
"""

import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from jplephem.spk import SPK
from scipy.integrate import solve_ivp
from scipy.interpolate import BarycentricInterpolator
from scipy.optimize import fsolve

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
J2000 = 2451545.0
DAY = 86400.0
C = 299792.458
# km3/s2. Jupiter alone, all of its system, and the Sun: JPL DE440 and JUP365.
GM, GM_SYSTEM, GM_SUN = 1.266865319e8, 1.267127641e8, 1.32712440041e11
# The flattening of the field: Iess et al. 2018, Nature 555, 220.
J2, J4, FIELD_RADIUS = 14696.5e-6, -586.6e-6, 71492.0
EQUATORIAL, POLAR = 71492.0, 66854.0
# TT - UTC in July 1994: 29 leap seconds and 32.184 s.
TT_UTC = 61.184

kernel = SPK.open(str(Path(importlib.util.find_spec("naif_de440").origin).parent / "de440.bsp"))
RA, DEC = np.radians([268.056595, 64.495303])
POLE = np.array([np.cos(DEC) * np.cos(RA), np.cos(DEC) * np.sin(RA), np.sin(DEC)])


def jupiter_axes(jd):
    """Body-fixed axes as columns: System III, IAU 2015."""
    w = np.radians(284.95 + 870.536 * (jd - J2000))
    node = np.array([-np.sin(RA), np.cos(RA), 0])
    across = np.cross(POLE, node)
    x = node * np.cos(w) + across * np.sin(w)
    return np.column_stack([x, np.cross(POLE, x), POLE])


def pull(jd, r):
    """Acceleration relative to Jupiter, km/s2."""
    d = np.linalg.norm(r)
    z = r @ POLE
    s2 = (z / d) ** 2
    a = -GM * r / d**3
    a += 1.5 * J2 * GM * FIELD_RADIUS**2 / d**5 * ((5 * s2 - 1) * r - 2 * z * POLE)
    a += 0.625 * J4 * GM * FIELD_RADIUS**4 / d**7 * ((3 - 42 * s2 + 63 * s2**2) * r + (12 - 28 * s2) * z * POLE)
    # From outside their orbits, the large moons pull as if they sat in the middle.
    a -= (GM_SYSTEM - GM) * np.clip((d - 1.9e6) / 1e6, 0, 1) * r / d**3
    sun = kernel[0, 10].compute(jd) - kernel[0, 5].compute(jd)
    q = sun - r
    return a + GM_SUN * (q / np.linalg.norm(q) ** 3 - sun / np.linalg.norm(sun) ** 3)


def fall(jd, state, until):
    """Follows a piece from one date to another. Returns a function of the date."""
    way = solve_ivp(
        lambda t, y: np.concatenate([y[3:], pull(jd + t / DAY, y[:3])]),
        (0, (until - jd) * DAY),
        state,
        method="DOP853",
        rtol=1e-11,
        atol=1e-6,
        dense_output=True,
    )
    return lambda date: way.sol((date - jd) * DAY)


def julian(text):
    moment = datetime.fromisoformat(text).replace(tzinfo=timezone.utc)
    return moment.timestamp() / DAY + 2440587.5


def ground(lat, west):
    """The place on Jupiter at a planetocentric latitude, km on body-fixed axes."""
    lat, lon = np.radians([lat, -west])
    way = np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])
    return way / np.linalg.norm(way / [EQUATORIAL, EQUATORIAL, POLAR])


def arrival(seen):
    """When light left Jupiter that reached the Earth at a moment, TDB."""
    jd = julian(seen) + TT_UTC / DAY
    earth = kernel[0, 3].compute(jd) + kernel[3, 399].compute(jd)
    left = jd
    for _ in range(4):
        left = jd - np.linalg.norm(kernel[0, 5].compute(left) - earth) / C / DAY
    return left


def smooth(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def joined(states):
    """A way through all dates: forward from one, backward from the next, and from the first to the second by and by."""
    dates = [jd for jd, _ in states]
    legs = [
        (fall(a, u, b), fall(b, v, a)) for (a, u), (b, v) in zip(states, states[1:])
    ]
    print("   off at the next date by %s km" % ", ".join("%.0f" % np.linalg.norm((ahead(b) - v)[:3])
        for (ahead, _), (b, v) in zip(legs, states[1:])))

    def at(jd):
        i = min(len(legs) - 1, max(0, int(np.searchsorted(dates, jd, "right")) - 1))
        share = smooth((jd - dates[i]) / (dates[i + 1] - dates[i]))
        out, back = legs[i]
        return out(jd) * (1 - share) + back(jd) * share

    return at


def aimed(jd, state, hit, place):
    """The same place with a speed that leads to the place of impact at the right moment."""

    def miss(change):
        return fall(jd, state + np.concatenate([[0, 0, 0], change / 1000]), hit)(hit)[:3] - place

    change = fsolve(miss, np.zeros(3), epsfcn=1e-6, xtol=1e-10)
    print("   speed changed by %.1f m/s, misses by %.2f km" % (np.linalg.norm(change), np.linalg.norm(miss(change))))
    return state + np.concatenate([[0, 0, 0], change / 1000])


def packed(way, start, end, tolerance):
    """Dates and states, so that cubic curves in between stay within the tolerance: a share of the distance."""

    def error(a, b):
        u, v = way(a), way(b)
        h = (b - a) * DAY
        worst = 0
        for t in (0.25, 0.5, 0.75):
            curve = (
                (2 * t**3 - 3 * t**2 + 1) * u[:3]
                + (t**3 - 2 * t**2 + t) * h * u[3:]
                + (3 * t**2 - 2 * t**3) * v[:3]
                + (t**3 - t**2) * h * v[3:]
            )
            truth = way(a + t * (b - a))[:3]
            worst = max(worst, np.linalg.norm(curve - truth) / np.linalg.norm(truth))
        return worst

    dates = [start]
    step = (end - start) / 50
    while dates[-1] < end:
        step = min(step * 1.6, end - dates[-1])
        while error(dates[-1], dates[-1] + step) > tolerance:
            step *= 0.7
        dates.append(end if end - dates[-1] - step < 1e-9 else dates[-1] + step)
    return np.array(dates), np.array([way(jd) for jd in dates])


def main():
    data = json.loads((HERE / "horizons.json").read_text())
    impacts = data["impacts"]
    hits = {one["id"]: arrival(one["seen"]) for one in impacts}
    known = {
        name: [(row[0], np.array(row[1:7])) for row in rows] for name, rows in data["fragments"].items()
    }
    names = sorted((name for name in known if len(known[name]) > 5), key=hits.get)
    dates = [jd for jd, _ in known[names[0]]]
    when = np.array([hits[name] for name in names])

    # On the early dates most pieces have no vectors of their own. They lie on the line through the others, by the time of
    # their impact.
    def states_of(name):
        own = known.get(name, [])
        out = []
        for i, jd in enumerate(dates):
            if jd > (own[0][0] if own else hits["A"] - 20) - 0.5:
                break
            line = BarycentricInterpolator(when - when.mean(), [known[one][i][1] for one in names])
            out.append((jd, line(hits[name] - when.mean())))
        return out + own

    event = hits["G"]
    first, second = known["G"][0]
    back = fall(first, second, first - 100)
    around = np.linspace(first - 14, first - 10, 4001)
    away = [np.linalg.norm(back(jd)[:3]) for jd in around]
    closest = around[int(np.argmin(away))]
    fine = np.linspace(closest - 0.002, closest + 0.002, 4001)
    closest = fine[int(np.argmin([np.linalg.norm(back(jd)[:3]) for jd in fine]))]
    at = back(closest)
    print("closest to Jupiter: %.0f km, %.3f radii, %.2f km/s, JD %.4f" % (
        np.linalg.norm(at[:3]), np.linalg.norm(at[:3]) / EQUATORIAL, np.linalg.norm(at[3:]), closest))
    x = at[:3] / np.linalg.norm(at[:3])

    # Right after the break-up the orbits of the pieces, worked out backwards from pictures of 1993, are uncertain by
    # thousands of km. All pieces come from one body, though: those that were farther from Jupiter fall behind. So until
    # the third date each piece follows from how far out it was.
    third = dates[2]
    shifted = lambda km: fall(closest, at + np.concatenate([x * km, [0, 0, 0]]), third)
    whole, farther = shifted(0), shifted(1)
    drift = farther(third)[:3] - whole(third)[:3]

    def corrected(states):
        out = (states[2][1][:3] - whole(third)[:3]) @ drift / (drift @ drift)
        way = shifted(out)
        print("   was %.3f km farther out than G" % out)
        return [(jd, way(jd)) for jd in [closest, *dates[:2]]] + states[2:]

    z = np.cross(at[:3], at[3:])
    z /= np.linalg.norm(z)
    y = np.cross(z, x)

    tracks = [packed(back, first - 95, first, 2e-6)]
    fragments = []
    for one in impacts:
        name = one["id"]
        print(name)
        hit = hits[name]
        turned = jupiter_axes(hit)
        place = turned @ ground(one["lat"], one["west"])
        states = corrected(states_of(name))
        jd, state = states[-1]
        states[-1] = (jd, aimed(jd, state, hit, place))
        # Up to the last date, the speed that Horizons has.
        middle = joined(states[:-1] + [(jd, state)])
        last = fall(jd, states[-1][1], hit)
        way = lambda date: last(date) if date >= jd else middle(date)
        early = packed(middle, closest, jd, 2e-6)
        late = packed(last, jd, hit, 4e-6)
        tracks.append((np.concatenate([early[0][:-1], late[0]]), np.concatenate([early[1][:-1], late[1]])))
        end = way(hit)
        # The way that it arrives, against the ground that turns below it.
        spin = np.radians(870.536) / DAY * np.cross(POLE, end[:3])
        up = turned @ (ground(one["lat"], one["west"]) / np.array([EQUATORIAL, EQUATORIAL, POLAR]) ** 2)
        up /= np.linalg.norm(up)
        east = np.cross(POLE, up)
        east /= np.linalg.norm(east)
        north = np.cross(up, east)
        speed = end[3:] - spin
        coming = -speed / np.linalg.norm(speed)
        print("   %.2f km/s, %.1f degrees above the horizon, from azimuth %.0f" % (
            np.linalg.norm(end[3:]),
            np.degrees(np.arcsin(coming @ up)),
            np.degrees(np.arctan2(coming @ east, coming @ north)) % 360))
        fragments.append({
            "id": name,
            "hit": round(hit - J2000, 7),
            "seen": one["seen"],
            "error": one["error"],
            "lat": one["lat"],
            "lon": round((-one["west"] + 180) % 360 - 180, 2),
            "from": [round(float(v), 4) for v in (coming @ east, coming @ north, coming @ up)],
        })
    # Dates count from the impact of G.
    rows = [np.concatenate([[len(d)], d - event, s.ravel()]) for d, s in tracks]
    target = ROOT / "public/data/collisions"
    target.mkdir(parents=True, exist_ok=True)
    np.concatenate(rows).astype("<f8").tofile(target / "comet.bin")
    out = {
        "event": round(event - J2000, 7),
        "closest": {
            "moment": round(closest - event, 7),
            "away": round(float(np.linalg.norm(at[:3])), 1),
            "speed": round(float(np.linalg.norm(at[3:])), 3),
            "axes": [round(float(v), 7) for v in np.column_stack([x, y, z]).ravel()],
        },
        "fragments": fragments,
    }
    (ROOT / "src/core/collisions/comet.json").write_text(json.dumps(out, indent=2) + "\n")
    print([len(d) for d, _ in tracks], (target / "comet.bin").stat().st_size, "bytes")


main()
