"""The flight of Artemis II: the positions that JPL Horizons has of it, and what was published about the hours before them
and the minutes after them, from artemis-2.json.

Horizons begins when Orion had left the upper stage. From there the path is followed back in time: through the burn that
raised the orbit, the first orbit, and the end of the climb. What is not known is chosen so that all of it fits: how far
the rocket had flown when its engines stopped, and where the upper stage pointed during the burn.
"""

import json
from datetime import datetime
from pathlib import Path

import numpy as np

from flight import EARTH_SPIN, EQUATOR, POLES, Flight, bezier, direction, turned
from paths import DAY, GM_SUN, Gravity, Joined, Table, along, carry, pole

FACTS = json.loads(Path(__file__).with_name("artemis-2.json").read_text())
GM_EARTH, GM_MOON = 398600.43550702266, 4902.80011845755
# TDB and UTC were this far apart in 2026.
AHEAD_OF_UTC = 69.184


def day_of(utc):
    return ((datetime.fromisoformat(utc) - datetime.fromisoformat("2000-01-01T12:00:00Z")).total_seconds() + AHEAD_OF_UTC) / DAY


def sea_level(lat):
    """A place on the ellipsoid of the app, from a latitude on maps, on the axes of the Earth. At longitude 0."""
    lat = np.radians(lat)
    n = EQUATOR**2 / np.hypot(EQUATOR * np.cos(lat), POLES * np.sin(lat))
    return n * np.cos(lat), n * (POLES / EQUATOR) ** 2 * np.sin(lat)


class Artemis(Flight):
    def __init__(self, app, rows):
        """`rows` holds the states from Horizons: from the centre of the Earth, or of the Moon if they say so."""
        super().__init__()
        self.zero = day_of(FACTS["liftoff"])
        self.earth_axes = np.array(app["artemis"]["earth"]).reshape(3, 3)
        first, last = self.zero - 1, self.zero + 11
        self.moon = Table.of(first, last, 0.02, [(1, 3, 301), (-1, 3, 399)])
        sun = Table.of(first, last, 0.25, [(1, 0, 10), (-1, 0, 3), (-1, 3, 399)])
        self.gravity = Gravity(GM_EARTH, [([GM_MOON], self.moon), ([GM_SUN], sun)], EQUATOR, (1.0826e-3,), pole(0, 90))
        for row in rows:
            if row[7]:
                row[1:7] += np.concatenate(self.moon_at(row[0]))
        self.rows = rows[:, :7]
        self.craft = []
        self.before()
        self.known()
        self.after()

    def after_liftoff(self, seconds):
        return self.zero + seconds / DAY

    def on_earth(self, lat, lon, height, day):
        """A place that turns with the ground."""
        across, high = sea_level(lat)
        lon = np.radians(lon)
        place = np.array([across * np.cos(lon), across * np.sin(lon), high])
        up = direction(lat, np.degrees(lon))
        fixed = self.earth_axes @ (place + up * height)
        axis = self.earth_axes[:, 2]
        angle = EARTH_SPIN * (day - self.zero) * DAY
        there = turned(fixed, axis, angle)
        return there, EARTH_SPIN * np.cross(axis, there), turned(self.earth_axes @ up, axis, angle)

    def on_orbit(self, height_low, height_high, speed, up, normal):
        """Position and speed on the way up from the lowest point of an orbit, above a direction."""
        low, high = EQUATOR + height_low, EQUATOR + height_high
        r = 2 / (speed**2 / GM_EARTH + 2 / (low + high))
        level = np.sqrt(2 * GM_EARTH * low * high / (low + high)) / r
        return r * up, np.sqrt(speed**2 - level**2) * up + level * np.cross(normal, up)

    def upper_burn(self, start, length, size, turns, normal, p, v, count=60):
        """A push of the upper stage: degrees above its way, at first and more by the end, and to the side."""
        exhaust = FACTS["exhaust"]
        spent = length / (1 - np.exp(-size / exhaust))
        h = length / count

        def pull(t, p, v):
            ahead = v / np.linalg.norm(v)
            tilt, side = np.radians(turns[0] + turns[1] * t / length), np.radians(turns[2])
            out = np.cross(ahead, normal)
            way = np.cos(side) * (np.cos(tilt) * ahead + np.sin(tilt) * out) + np.sin(side) * normal
            return self.gravity(np.array([start + t / DAY]), p[None])[0][0] + exhaust / (spent - t) * way

        steps = []
        for k in range(count + 1):
            t = k * h
            a1 = pull(t, p, v)
            steps.append(np.concatenate([[start + t / DAY], p, v, a1]))
            a2 = pull(t + h / 2, p + h / 2 * v, v + h / 2 * a1)
            a3 = pull(t + h / 2, p + h / 2 * v + h * h / 4 * a1, v + h / 2 * a2)
            a4 = pull(t + h, p + h * v + h * h / 2 * a2, v + h * a3)
            p, v = p + h * v + h * h / 6 * (a1 + a2 + a3), v + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4)
        steps = np.array(steps)
        return steps[-1, 1:4], steps[-1, 4:7], lambda days: along(steps, np.asarray(days))

    def before(self):
        """From the launch pad to the first position of Horizons."""
        orbit, low, high = FACTS["orbit"], FACTS["raiseLow"], FACTS["raiseHigh"]
        insertion, raised, burn = (self.after_liftoff(facts["after"]) for facts in (orbit, low, high))
        end = burn + high["seconds"] / DAY
        first = self.rows[0]
        back = carry(self.gravity, first[:1], np.array([end]), first[None, 1:4], first[None, 4:7])[0]
        goal, speed = back[0, 1:4], back[0, 4:7]
        flat = np.cross(goal, speed)
        flat /= np.linalg.norm(flat)
        facts = FACTS["pad"]
        pad = self.on_earth(facts["lat"], facts["lon"], facts["middle"], self.zero)
        above = pad[0] / np.linalg.norm(pad[0])
        start = np.cross(np.cross(flat, above), flat)

        def flown(x):
            """Way to the end of the climb, tilt of the orbit, size and directions of the long burn."""
            far, lean, size, *turns = x
            normal = turned(flat, start / np.linalg.norm(start), np.radians(lean))
            up = turned(start / np.linalg.norm(start), normal, far / EQUATOR)
            p0, v0 = self.on_orbit(orbit["lowest"], orbit["highest"], orbit["speed"], up, normal)
            p1, v1, first_coast = self.coast(self.gravity, insertion, raised, p0, v0)
            away = np.linalg.norm(p1)
            wanted = np.sqrt(2 * GM_EARTH * (1 / away - 1 / (away + EQUATOR + low["lowest"])))
            size_low = wanted - np.linalg.norm(v1)
            p2, v2, small = self.upper_burn(raised, low["seconds"], size_low, (0, 0, 0), normal, p1, v1, 4)
            p3, v3, coast = self.coast(self.gravity, raised + low["seconds"] / DAY, burn, p2, v2)
            p4, v4, long = self.upper_burn(burn, high["seconds"], size, turns, normal, p3, v3)
            miss = np.concatenate([(p4 - goal) / 1000, v4 - speed])
            return miss, (p0, v0), (first_coast, small, coast, long), size_low

        x = np.array([1550.0, 0.0, 2.63, 0.0, 40.0, 0.0])
        steps = np.array([5.0, 0.02, 0.005, 0.5, 0.5, 0.5])
        for _ in range(12):
            miss, _, _, _ = flown(x)
            if np.abs(miss).max() < 1e-6:
                break
            slopes = np.array([(flown(x + np.eye(6)[k] * steps[k])[0] - miss) / steps[k] for k in range(6)]).T
            change = np.linalg.solve(slopes, -miss)
            x = x + change * min(1, 1 / np.abs(change / [600, 2, 0.3, 25, 25, 10]).max())
        miss, (p0, v0), (first_coast, small, coast, long), size_low = flown(x)
        self.report["before Horizons: miss, km"] = np.abs(miss).max() * 1000
        self.report["way to the end of the climb, km"] = x[0]
        self.report["burns of the upper stage, m/s"] = (size_low * 1000, x[2] * 1000)
        self.report["directions of the long burn, degrees"] = x[3:]
        self.report["height at the end of the climb, km"] = np.linalg.norm(p0) - EQUATOR
        self.climb(pad, insertion, p0, v0)
        rest = raised + low["seconds"] / DAY
        self.craft += [("earth", insertion, raised, first_coast), ("earth", raised, rest, small)]
        self.craft += [("earth", rest, burn, coast), ("earth", burn, end, long)]
        self.craft.append(("earth", end, first[0], lambda days: along(back, np.asarray(days))))

    def climb(self, pad, insertion, p1, v1):
        """Up from the pad, through the published heights, in the direction of the orbit."""
        points = [(self.zero, pad[0], pad[1])]
        # From the middle of the Earth, as the heights are. At right angles to the ground it would be 18 km further north.
        above = pad[0] / np.linalg.norm(pad[0])
        ahead = p1 - (p1 @ above) * above
        ahead /= np.linalg.norm(ahead)
        for facts in FACTS["climb"]:
            day = self.after_liftoff(facts["after"])
            # The ground below has turned on, and the rocket with it.
            axis, angle = self.earth_axes[:, 2], EARTH_SPIN * facts["after"]
            normal = np.cross(above, ahead)
            up = turned(above, normal, facts["gone"] / np.linalg.norm(pad[0]))
            level = np.cross(normal, up)
            place = up * (np.linalg.norm(pad[0]) + facts["altitude"])
            speed = facts["up"] * up + facts["level"] * level
            place, speed = (turned(way, axis, angle) for way in (place, speed))
            points.append((day, place, speed + EARTH_SPIN * np.cross(axis, place)))
        self.craft.append(("earth", points[0][0], points[1][0], self.lift_off(*points[:2], *(FACTS["pad"][name] for name in ("middle", "push")))))
        points.append((insertion, p1, v1))
        for (t0, a, u), (t1, b, w) in zip(points[1:], points[2:]):
            self.craft.append(("earth", t0, t1, bezier(t0, t1, a, u, b, w)))

    def known(self):
        """What Horizons has, first from the Earth, then from the Moon, then from the Earth again."""
        path = Joined(self.rows, self.gravity)
        self.report["between positions, km: median, largest"] = (np.median(path.gap), max(path.gap))
        there, back = (day_of(utc) for utc in FACTS["atMoon"])
        for start, end, piece in path.pieces():
            for a, b in ((start, min(end, there)), (max(start, there), min(end, back)), (max(start, back), end)):
                if b - a < 1e-9:
                    continue
                if a >= there - 1e-9 and b <= back + 1e-9:
                    self.craft.append(("moon", a, b, lambda days, piece=piece: piece(np.asarray(days)) - self.moon.at(np.asarray(days))[0]))
                else:
                    self.craft.append(("earth", a, b, piece))

    def after(self):
        """The last minutes: falling towards the air, through it, and down under parachutes."""
        last = self.rows[-1]
        splash = FACTS["splashdown"]
        lat, lon = splash["lat"], splash["lon"]
        axis = self.earth_axes[:, 2]

        def height(p):
            s = p @ axis / np.linalg.norm(p)
            return np.linalg.norm(p) - EQUATOR * POLES / np.sqrt((POLES**2) * (1 - s * s) + (EQUATOR * s) ** 2)

        steps = carry(self.gravity, last[:1], last[:1] + 420 / DAY, last[None, 1:4], last[None, 4:7])[0]
        fine = np.linspace(last[0], last[0] + 420 / DAY, 42001)
        heights = np.array([height(p) for p in along(steps, fine)])
        entry = fine[np.argmax(heights < FACTS["entry"]["height"])]
        self.report["entry, seconds after 23:53 UTC"] = (entry - day_of("2026-04-10T23:53:00Z")) * DAY
        p, v, fall = self.coast(self.gravity, last[0], entry, last[1:4], last[4:7])
        self.report["speed at the entry, km/s, and degrees below level"] = (np.linalg.norm(v), -np.degrees(np.arcsin(p @ v / np.linalg.norm(p) / np.linalg.norm(v))))
        self.craft.append(("earth", last[0], entry, fall))

        def above(day, high, sink):
            place, speed, up = self.on_earth(lat, lon, high, day)
            return day, place, speed - up * sink

        mains = FACTS["mains"]
        t0, a, _ = above(day_of(FACTS["drogues"]["at"]), FACTS["drogues"]["altitude"], 0)
        # The main parachutes brake it evenly while they open.
        t1 = day_of(mains["at"])
        lost = (mains["sink"] + mains["open"]) / 2 * mains["opens"]
        steps = [
            above(t1, mains["altitude"], mains["sink"]),
            above(t1 + mains["opens"] / DAY, mains["altitude"] - lost, mains["open"]),
            above(day_of(splash["at"]), 0, splash["sink"]),
        ]
        self.report["from the entry to the sea, km"] = EQUATOR * np.arccos(p @ a / np.linalg.norm(p) / np.linalg.norm(a))
        flown, u = self.through_air(entry, t0, p, v, a, FACTS["entry"])
        self.craft.append(("earth", entry, t0, flown))
        for (t0, a, u), (t1, b, w) in zip([(t0, a, u), *steps], steps):
            self.craft.append(("earth", t0, t1, bezier(t0, t1, a, u, b, w)))
