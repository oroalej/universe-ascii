"""The ways of DART, LICIACube, Hera and the asteroid Didymos.

JPL Horizons knows where they were on some dates (dart_horizons.json). In between they fall around the Sun, with the pull
of the planets; what the engines of DART and Hera changed is spread between two dates. Writes public/data/collisions/dart.bin: first
Didymos around the Sun, then DART and LICIACube as seen from Didymos, then Hera around the Sun and as seen from Didymos.

    pip install numpy scipy jplephem naif_de440
    python dart.py
"""

import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from jplephem.spk import SPK
from scipy.integrate import solve_ivp

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DAY = 86400.0
J2000 = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)
# TDB - UTC since 2017: 37 leap seconds and 32.184 s.
TDB_UTC = 69.184
# km3/s2, JPL DE440.
GM_SUN = 1.32712440041e11
GM = {
    1: 2.2031868551e4,
    2: 3.24858592e5,
    399: 3.98600435507e5,
    301: 4.902800118e3,
    4: 4.2828375816e4,
    5: 1.267127641e8,
    6: 3.79405848418e7,
}

kernel = SPK.open(str(Path(importlib.util.find_spec("naif_de440").origin).parent / "de440.bsp"))
data = json.loads((HERE / "dart_horizons.json").read_text())


def days(text, utc=False):
    """TDB days since J2000."""
    since = datetime.fromisoformat(text).replace(tzinfo=timezone.utc) - J2000
    return (since.total_seconds() + (TDB_UTC if utc else 0)) / DAY


EVENT = days("2022-09-26 23:14:24.183", utc=True)
SEPARATED = days("2021-11-24 07:17:53.0")


def rows(name):
    return [(days(row[0], name.endswith("utc")), np.array(row[1:7])) for row in data[name]["rows"]]


def planet(body, at):
    jd = 2451545.0 + at
    here = kernel[0, 3].compute(jd) + kernel[3, body].compute(jd) if body in (399, 301) else kernel[0, body].compute(jd)
    return here - kernel[0, 10].compute(jd)


def pull(at, r):
    """Acceleration relative to the Sun, km/s2."""
    a = -GM_SUN * r / np.linalg.norm(r) ** 3
    for body, gm in GM.items():
        p = planet(body, at)
        q = p - r
        a += gm * (q / np.linalg.norm(q) ** 3 - p / np.linalg.norm(p) ** 3)
    return a


def fall(start, state, until):
    """Follows something from one date to another. Returns a function of the date."""
    way = solve_ivp(
        lambda t, y: np.concatenate([y[3:], pull(start + t / DAY, y[:3])]),
        (0, (until - start) * DAY),
        state,
        method="DOP853",
        rtol=1e-11,
        atol=1e-6,
        dense_output=True,
    )
    return lambda date: way.sol((date - start) * DAY)


def joined(states, first=None):
    """A way through all dates: forward from one, backward from the next, and from the first to the second by and by."""
    dates = [at for at, _ in states]
    legs = [(fall(a, u, b), fall(b, v, a)) for (a, u), (b, v) in zip(states, states[1:])]
    print("   off at the next date by %s km" % ", ".join("%.0f" % np.linalg.norm((ahead(b) - v)[:3])
        for (ahead, _), (b, v) in zip(legs, states[1:])))
    before = fall(*states[0], first) if first is not None else None

    def way(at):
        if at < dates[0]:
            return before(at)
        i = min(len(legs) - 1, max(0, int(np.searchsorted(dates, at, "right")) - 1))
        t = (at - dates[i]) / (dates[i + 1] - dates[i])
        out, back = legs[i]
        out, back = out(at), back(at)
        share = t * t * t * (t * (t * 6 - 15) + 10)
        mixed = out * (1 - share) + back * share
        # The speed also changes by the way from the one to the other.
        mixed[3:] += (back - out)[:3] * 30 * (t * (1 - t)) ** 2 / ((dates[i + 1] - dates[i]) * DAY)
        return mixed

    return way


def hermite(a, u, b, v, at):
    h = (b - a) * DAY
    t = (at - a) / (b - a)
    return (
        (2 * t**3 - 3 * t**2 + 1) * u[:3]
        + (t**3 - 2 * t**2 + t) * h * u[3:]
        + (3 * t**2 - 2 * t**3) * v[:3]
        + (t**3 - t**2) * h * v[3:]
    )


def packed(way, start, end, allowed):
    """Dates and states, so that cubic curves in between miss the way by no more than is allowed there, km."""

    def fits(a, b):
        u, v = way(a), way(b)
        between = [a + t * (b - a) for t in (0.25, 0.5, 0.75)]
        return all(np.linalg.norm(hermite(a, u, b, v, at) - way(at)[:3]) < allowed(at) for at in between)

    dates = [start]
    step = (end - start) / 50
    while dates[-1] < end:
        step = min(step * 1.6, end - dates[-1])
        while not fits(dates[-1], dates[-1] + step):
            step *= 0.7
        dates.append(end if end - dates[-1] - step < 1e-9 else dates[-1] + step)
    return np.array(dates), np.array([way(at) for at in dates])


def main():
    around_sun = rows("didymos")
    didymos = joined(around_sun, SEPARATED)
    known = rows("dart")
    dart = joined(known, SEPARATED)
    late = known[-1][0]

    def from_didymos(at):
        return dart(at) - didymos(at)

    def allowed(at):
        """A share of the distance to the Earth or to Didymos, whichever is nearer."""
        place = dart(at)[:3]
        near = min(np.linalg.norm(place - planet(399, at)), np.linalg.norm(from_didymos(at)[:3]))
        return 3e-4 * near

    print("DART after its separation: %.0f km from the middle of the Earth" % np.linalg.norm(
        dart(SEPARATED)[:3] - planet(399, SEPARATED)))
    flight = packed(from_didymos, SEPARATED, late, allowed)
    # On the last day Horizons gives the way as seen from Didymos itself.
    last = rows("dart_utc")
    approach = [row for row in last if row[0] > late]
    end = approach[-1][1].copy()
    end[:3] += end[3:] * (EVENT - approach[-1][0]) * DAY
    dates = np.concatenate([flight[0], [at for at, _ in approach], [EVENT]])
    states = np.concatenate([flight[1], [state for _, state in approach], [end]])
    print("DART: %d dates, ends %.4f km from Didymos" % (len(dates), np.linalg.norm(end[:3])))

    whole = packed(didymos, SEPARATED, around_sun[-1][0], lambda at: 2.0)
    print("Didymos: %d dates" % len(whole[0]))
    cube = rows("liciacube_utc")
    later = rows("hera")
    hera = joined(later)
    trip = packed(hera, later[0][0], later[-1][0], lambda at: 5e3)
    print("Hera: %d dates" % len(trip[0]))
    seen = rows("hera_near")
    for at, state in seen:
        print("Hera: %.1f km from Didymos" % np.linalg.norm(state[:3]))

    listed = lambda some: (np.array([at for at, _ in some]), np.array([state for _, state in some]))
    tracks = [whole, (dates, states), listed(cube), trip, listed(seen)]
    packs = [np.concatenate([[len(d)], d - EVENT, s.ravel()]) for d, s in tracks]
    target = ROOT / "public/data/collisions/dart.bin"
    np.concatenate(packs).astype("<f8").tofile(target)
    print("event", round(EVENT, 9), "separated", round(SEPARATED - EVENT, 6), target.stat().st_size, "bytes")


main()
