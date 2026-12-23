"""Build the paths of Apollo 11, Cassini, Rosetta and Artemis II, from launch to end, and the example flights of Starship.

Usage: node app_values.mjs <folder>, then python build_missions.py <folder>. See README.md.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "ephemeris"))

import assist  # noqa: E402

from apollo import Apollo, downhill  # noqa: E402
from artemis import Artemis  # noqa: E402
from build_spacecraft import Coast, load_states  # noqa: E402
from common import J2000, de440, fit_adaptive, sb441, update_section, write_pack  # noqa: E402
from paths import DAY, GM_SUN, Gravity, Joined, Table, aim, along, carry, pole  # noqa: E402
from starship import ToMars, ToMoon, utc_of  # noqa: E402

STATES = HERE / "states"
GM_SATURN = 37931206.23436167
# In the order of app_values.mjs, from src/core/bodies/catalog/moons-saturn.ts.
GM_MOONS = [8978.137095521046, 153.9417519146563, 120.5151060137642, 73.11607172482067, 41.21352885489587, 7.210366688598896, 2.503488768152587]
# Jacobson 2022, AJ 164, 199: zonal terms for a radius of 60,330 km.
SATURN_ZONAL = (16290.573e-6, -935.314e-6, 86.340e-6)
# Pätzold et al. 2016, Nature 530, 63: 666.2 m³/s².
GM_COMET = 666.2e-9


def rows_of(name):
    rows = np.loadtxt(STATES / f"{name}.csv", delimiter=",")
    rows[:, 0] -= J2000
    return rows


def moon_rows(name):
    """States with a last column that is 1 for those from the centre of the Moon."""
    lines = [line.split(",") for line in (STATES / f"{name}.csv").read_text().split()]
    rows = np.array([[*map(float, line[:7]), line[7:] == ["moon"]] for line in lines])
    rows[:, 0] -= J2000
    return rows


def cruise(name, end):
    """Around the Sun, up to a date. States in between are joined with ASSIST."""
    ephem = assist.Ephem(de440(), sb441())
    rows = load_states(STATES / f"{name}-cruise.csv", ephem)
    shift = J2000 - ephem.jd_ref
    coasts = [Coast(ephem, a, b) for a, b in zip(rows, rows[1:])]
    kicks = np.array([np.linalg.norm(coast.solve(0.0)) for coast in coasts]) * 149597870.7 / DAY * 1000
    order = np.argsort(-kicks)[:6]
    print(f"{name} cruise: corrections median {np.median(kicks):.2f} m/s, largest", [(round(coasts[i].t0 + ephem.jd_ref, 1), round(kicks[i], 1)) for i in order])
    pieces = []
    for coast in coasts:
        start, stop = coast.t0 - shift, min(end, coast.t1 - shift)
        if start < end:
            pieces.append(("ssb", start, stop, lambda days, coast=coast: coast.positions(np.asarray(days) + shift, 0.0).T))
    return pieces


def state_at(path, day):
    k = int(np.clip(np.searchsorted(path.rows[:, 0], day) - 1, 0, len(path.gap) - 1))
    h = 5 / DAY
    a, p, b = path.between(k, np.array([day - h, day, day + h]))
    return p, (b - a) / 10


def fall(name, gravity, start, end, p, v, target, centre):
    """The coast of a lander from one place to another."""
    speed = aim(gravity, start, end, p, v, target)
    print(f"{name}: let go at {np.linalg.norm(speed - v) * 1000:.3f} m/s")
    steps = carry(gravity, np.array([start]), np.array([end]), p[None], speed[None])[0]
    return (centre, start, end, lambda days: along(steps, np.asarray(days)))


# Titan turns once in 15.945 days.
TITAN_SPIN = 2 * np.pi / 15.945421 / DAY


def to_titan(down, gravity, p, v):
    """The coast of Huygens, its straight way into the air, and its fall under parachutes, straight down."""
    titan = {key: np.array(value) for key, value in down["titan"].items()}
    axes = titan["axes"].reshape(3, 3)
    pole_axis = axes[:, 2]
    start = down["arrived"]
    days, heights = np.array(down["fall"]).T
    radius = np.linalg.norm(down["ground"])
    up = axes @ np.array(down["ground"]) / radius
    first = up * (radius + heights[0])
    top = radius + down["altitude"]
    way = -up
    for _ in range(4):
        # Back along the way it flies, to the height where the air begins.
        along_up = first @ way
        length = along_up + np.sqrt(along_up**2 + top**2 - first @ first)
        piece = fall("huygens", gravity, down["released"], start, p, v, titan["position"] + first - way * length, "saturn")
        h = 1 / DAY
        a, b = piece[3](np.array([start - h, start]))
        speed = b - a - titan["velocity"]
        way = speed / np.linalg.norm(speed)
    speed = np.linalg.norm(speed)
    print(f"huygens: enters at {speed:.2f} km/s, {np.degrees(np.arcsin(-way @ up)):.0f} degrees below level")

    def entry(at):
        # The speed of the coast at first, and almost none at the parachute.
        s = (np.asarray(at) - start) / (days[0] - start)
        full = speed * (days[0] - start) * DAY / length
        n = 1 / (1 - 1 / full)
        done = full * (s - s**n / n)
        return first + way * length * (np.clip(done, 0, 1) - 1)[:, None]

    rates = downhill(days * DAY, heights, np.array([np.nan, np.nan, np.nan, -0.005]))

    def descent(at):
        at = np.asarray(at)
        k = np.clip(np.searchsorted(days, at) - 1, 0, len(days) - 2)
        h = (days[k + 1] - days[k]) * DAY
        s = (at - days[k]) / (days[k + 1] - days[k])
        height = (
            (1 + 2 * s) * (1 - s) ** 2 * heights[k]
            + s * (1 - s) ** 2 * h * rates[k]
            + s * s * (3 - 2 * s) * heights[k + 1]
            + s * s * (s - 1) * h * rates[k + 1]
        )
        angle = (TITAN_SPIN * (at - start) * DAY)[:, None]
        turned = up * np.cos(angle) + np.cross(pole_axis, up) * np.sin(angle) + pole_axis * (up @ pole_axis) * (1 - np.cos(angle))
        return turned * (radius + height)[:, None]

    return [piece, ("titan", start, days[0], entry), ("titan", days[0], days[-1], descent)]


def cassini(folder):
    app = json.loads((folder / "app.json").read_text())
    tour, down = app["tour"], app["down"]["huygens"]
    moons = Table(tour["first"], tour["step"], np.fromfile(folder / "saturn-moons.bin").reshape(len(GM_MOONS), -1, 6))
    rows = rows_of("cassini-saturn")
    sun = Table.of(rows[0, 0], rows[-1, 0] + 1, 2, [(1, 0, 10), (-1, 0, 6)])
    gravity = Gravity(GM_SATURN, [(GM_MOONS, moons), ([GM_SUN], sun)], 60330.0, SATURN_ZONAL, pole(40.589, 83.537))
    # From the last position on, to the last signal 97 seconds later. Nothing was measured after that: here it falls on
    # without the air, until all of it must have burned up.
    last = rows[-1]
    steps = [carry(gravity, last[:1], last[:1] + after / DAY, last[None, 1:4], last[None, 4:7])[0][-1][:7] for after in (97, 97 + 330)]
    path = Joined(np.vstack([rows, *steps]), gravity)
    print(f"cassini at saturn: gaps median {np.median(path.gap):.1f} km, 99% below {np.percentile(path.gap, 99):.0f} km")
    p, v = state_at(path, down["released"])
    huygens = to_titan(down, gravity, p, v)
    return {"cassini": cruise("cassini", rows[0, 0]) + closely([("saturn", *piece) for piece in path.pieces()], down["released"]), "huygens": closely(huygens, down["released"])}


def rosetta(folder):
    rows = rows_of("rosetta-comet")
    gravity = Gravity(GM_COMET)
    # From the last position on, to the last signal 38 seconds later, from the ground.
    last = rows[-1]
    end = carry(gravity, last[:1], last[:1] + 38 / DAY, last[None, 1:4], last[None, 4:7])[0][-1]
    path = Joined(np.vstack([rows, end[:7]]), gravity)
    print(f"rosetta at the comet: gaps median {np.median(path.gap):.2f} km, 99% below {np.percentile(path.gap, 99):.1f} km, largest {max(path.gap):.1f}")
    comet = "churyumov-gerasimenko"
    down = json.loads((folder / "app.json").read_text())["down"]["philae"]
    first, last = np.array(down["place"]), np.array(down["end"])
    p, v = state_at(path, down["released"])
    descent = fall("philae", gravity, down["released"], down["arrived"], p, v, first, comet)
    # Nobody knows the whole way after the first landing. This is one long leap to where it was found.
    leap = fall("philae's leap", gravity, down["arrived"], down["stopped"], first, first / np.linalg.norm(first) * 3e-4, last, comet)
    low = leap[3]

    def higher(days):
        # Up to 33 m higher towards its end, or it would graze the hills of the shape model.
        place = low(days)
        s = np.clip((np.asarray(days) - leap[1]) / (leap[2] - leap[1]), 0, 1)
        return place * (1 + 0.4 * s**4 * (1 - s) / np.linalg.norm(place, axis=1))[:, None]

    leap = (*leap[:3], higher)
    return {"rosetta": cruise("rosetta", rows[0, 0]) + closely([(comet, *piece) for piece in path.pieces()], down["released"]), "philae": closely([descent, leap], down["released"])}


def closely(pieces, moment):
    """Sets the minutes around the release of a lander apart, to be fitted to a few cm: the camera is next to it."""
    found = []
    for centre, start, end, sample in pieces:
        first, last = max(start, moment - 0.004), min(end, moment + 0.012)
        if first >= last:
            found.append((centre, start, end, sample))
            continue
        cuts = [(start, first, None), (first, last, 5e-5), (last, end, None)]
        found += [(centre, a, b, sample, *([close] if close else [])) for a, b, close in cuts if b - a > 1e-9]
    return found


def tolerance(centre, start, sample):
    """Closer to a body, smaller differences show."""
    if centre == "ssb":
        return 5.0
    distance = np.linalg.norm(sample(np.array([start]))[0])
    return {"saturn": 3.0, "moon": 0.0002, "titan": 0.002, "mars": min(3.0, max(0.0002, 2e-5 * (distance - 3396))), "earth": min(3.0, max(0.0005, 2e-5 * (distance - 6378)))}.get(centre, 0.01)


def fit(craft, pieces, terms):
    """Fits each piece, and puts pieces around the same body one after another into one track."""
    tracks = []
    for centre, start, end, sample, *known in pieces:
        close = known[0] if known else tolerance(centre, start, sample)
        edges, coefficients, error = fit_adaptive(lambda days: sample(np.asarray(days)).T, start, end, end - start, terms, close, 24)
        joins = tracks and tracks[-1][1] == centre and abs(tracks[-1][2][-1][-1] - start) < 1e-9
        if not joins:
            tracks.append((craft, centre, [], []))
        tracks[-1][2].append(edges)
        tracks[-1][3].append(coefficients)
    return [
        (craft, centre, np.concatenate([*(e[:-1] for e in edges), edges[-1][-1:]]), np.concatenate(blocks))
        for craft, centre, edges, blocks in tracks
    ]


SOURCES = {
    "cassini": "JPL Horizons, joined by gravity",
    "rosetta": "JPL Horizons, joined by gravity",
    "apollo-11": "NASA's records, joined by gravity",
    "artemis-2": "JPL Horizons and NASA's records, joined by gravity",
    "starship-moon": "an example, worked out from the plans of SpaceX and NASA",
    "starship-mars": "an example, worked out from the plans of SpaceX",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="where app_values.mjs wrote its files")
    parser.add_argument("--only", nargs="*", default=list(SOURCES))
    args = parser.parse_args()
    for name in args.only:
        if name == "artemis-2":
            flight = Artemis(json.loads((args.folder / "app.json").read_text()), moon_rows("artemis-2"))
            for key, value in flight.report.items():
                print(f"artemis-2: {key}: {np.round(value, 2)}")
            tracks = fit("artemis-2", flight.craft, 12)
        elif name in ("starship-moon", "starship-mars"):
            where = name.removeprefix("starship-")
            flight = {"moon": ToMoon, "mars": ToMars}[where](json.loads((args.folder / "app.json").read_text())["starship"][where])
            tracks = [track for craft, pieces in flight.fly().items() for track in fit(craft, pieces, 12)]
            for key, value in flight.report.items():
                print(f"{name}: {key}: {np.round(value, 2)}")
            for key, day in flight.times.items():
                print(f"{name}: {key}: {utc_of(day)}")
        elif name == "apollo-11":
            flight = Apollo(json.loads((args.folder / "app.json").read_text()))
            for key, value in flight.report.items():
                print(f"apollo-11: {key}: {np.round(value, 2)}")
            tracks = fit("apollo-11", flight.craft, 12) + fit("eagle", flight.eagle, 12)
        else:
            flights = {"cassini": cassini, "rosetta": rosetta}[name](args.folder)
            tracks = [track for craft, pieces in flights.items() for track in fit(craft, pieces, 14)]
        entry = write_pack(f"{name}.bin", tracks) | {"id": name, "source": SOURCES[name]}
        for track, (_, _, breaks, _) in zip(entry["tracks"], tracks):
            track["start"], track["end"] = float(breaks[0]), float(breaks[-1])
        update_section("missions", name, entry)
        size = sum((b.size + c.size) * 8 for _, _, b, c in tracks) // 1024
        print(f"{name}: {size} KB,", ", ".join(f"{t[0]} from {t[1]}: {len(t[2]) - 1}" for t in tracks), flush=True)


if __name__ == "__main__":
    main()
