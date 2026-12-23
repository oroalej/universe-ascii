"""The flight of Apollo 11, rebuilt from the published values in apollo-11.json.

Coasts follow gravity. Where two published points do not fit exactly, the speed at the start of a coast
is adjusted until it ends in the right place. Burns are a steady push in one direction that gets heavier
as the fuel burns off. The climb from Cape Kennedy, the landing and the return through the air are smooth
curves through the published points.
"""

import json
from pathlib import Path

import numpy as np

from paths import DAY, GM_SUN, Gravity, Joined, Table, aim, along, carry, pole

FACTS = json.loads(Path(__file__).with_name("apollo-11.json").read_text())
NAUTICAL_MILE = 1.852
FOOT = 0.3048e-3
GM_EARTH, GM_MOON = 398600.43550702266, 4902.80011845755
MOON_RADIUS = 1737.4
# Exhaust speeds, km/s: the third stage of the Saturn V, and the engine of the service module.
STAGE_EXHAUST, SERVICE_EXHAUST = 4.17, 3.08


def seconds(get):
    total = 0.0
    for part in get.split(":"):
        total = total * 60 + float(part)
    return total


def earth_radius(lat):
    """Fischer's ellipsoid of 1960, which the Apollo programme used, at a geocentric latitude."""
    a, b = 6378.166, 6378.166 * (1 - 1 / 298.3)
    return a * b / np.hypot(b * np.cos(np.radians(lat)), a * np.sin(np.radians(lat)))


def upright(direction):
    """Up, north and east at a place, on the axes of the body."""
    up = direction / np.linalg.norm(direction)
    east = np.cross([0, 0, 1.0], up)
    east /= np.linalg.norm(east)
    return up, np.cross(up, east), east


def direction(lat, lon):
    lat, lon = np.radians([lat, lon])
    return np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def state(axes, radius, row):
    """Position and speed from an altitude above `radius`, a latitude, a longitude and two angles."""
    up, north, east = upright(direction(row["lat"], row["lon"]))
    climb, heading = np.radians([row["climb"], row["heading"]])
    way = np.sin(climb) * up + np.cos(climb) * (np.cos(heading) * north + np.sin(heading) * east)
    r = radius + row["altitude"] * NAUTICAL_MILE
    return axes @ (r * up), axes @ (way * row["speed"] * FOOT)


def bezier(t0, t1, p0, v0, p1, v1):
    """A smooth curve between two states, as a function of dates."""

    def at(days):
        h = (t1 - t0) * DAY
        s = ((np.asarray(days) - t0) / (t1 - t0))[:, None]
        return (
            (1 + 2 * s) * (1 - s) ** 2 * p0
            + s * (1 - s) ** 2 * h * v0
            + s * s * (3 - 2 * s) * p1
            + s * s * (s - 1) * h * v1
        )

    return at


def filled(at, values):
    """Values in between for those that nobody called out."""
    known = ~np.isnan(values)
    return np.interp(at, at[known], values[known])


def downhill(t, high, sink):
    """Climb rates between which a cubic curve only ever goes down: Fritsch & Carlson 1980."""
    slope = np.diff(high) / np.diff(t)
    before, after = np.append(slope[0], slope), np.append(slope, slope[-1])
    even = 2 * before * after / np.minimum(before + after, -1e-12)
    return np.clip(np.where(np.isnan(sink), even, sink), 3 * np.maximum(before, after), 0)


class Apollo:
    def __init__(self, app):
        self.zero = app["zero"]
        self.site = direction(app["site"]["lat"], app["site"]["lon"])
        self.turns, self.turn_step = np.array(app["moon"]).reshape(-1, 3, 3), app["moonStep"]
        first, last = self.zero - 1, self.zero + 10
        self.moon = Table.of(first, last, 0.02, [(1, 3, 301), (-1, 3, 399)])
        earth = Table.of(first, last, 0.02, [(1, 3, 399), (-1, 3, 301)])
        sun = Table.of(first, last, 0.25, [(1, 0, 10), (-1, 0, 3), (-1, 3, 399)])
        moon_sun = Table.of(first, last, 0.25, [(1, 0, 10), (-1, 0, 3), (-1, 3, 301)])
        self.by_earth = Gravity(
            GM_EARTH, [([GM_MOON], self.moon), ([GM_SUN], sun)], 6378.137, (1.0826e-3,), pole(0, 90)
        )
        # The two largest terms of the uneven Moon, from Williams et al. 2014, JGR Planets 119, 1546.
        self.by_moon = Gravity(
            GM_MOON,
            [([GM_EARTH], earth), ([GM_SUN], moon_sun)],
            1738.0,
            (2.0332e-4,),
            self.axes(self.day("102:45:39.9"))[0][:, 2],
            self.elongated,
        )
        self.points = {}
        self.earth_axes = np.array(app["earth"][0]).reshape(3, 3)
        for row, axes in zip(FACTS["earth"], app["earth"]):
            place = state(np.array(axes).reshape(3, 3), earth_radius(row["lat"]), row)
            self.points[row["id"]] = (self.day(row["get"]), *place)
        self.craft, self.eagle, self.report = [], [], {}
        self.launch()
        self.around_the_moon()
        self.there()
        self.back()
        self.landing()
        self.rendezvous()

    def day(self, get):
        return self.zero + seconds(get) / DAY

    def axes(self, days):
        """How the Moon is turned, shaped (date, 3, 3)."""
        x = (np.atleast_1d(days) - self.zero) / self.turn_step
        i = np.floor(x).astype(int)
        s = (x - i)[:, None, None]
        return self.turns[i] * (1 - s) + self.turns[i + 1] * s

    def elongated(self, days, p):
        """Pull of the Moon's long axis, which points at the Earth."""
        axes = self.axes(days)
        b = np.einsum("dji,dj->di", axes, p)
        x, y = b[:, :1], b[:, 1:2]
        r = np.linalg.norm(b, axis=1, keepdims=True)
        k = 3 * GM_MOON * 1738.0**2 * 2.2382e-5 / r**5
        pull = k * (np.concatenate([2 * x, -2 * y, 0 * x], axis=1) - 5 * (x * x - y * y) / r**2 * b)
        return np.einsum("dij,dj->di", axes, pull)

    def lunar(self, row):
        day = self.day(row["get"])
        return day, *state(self.axes(day)[0], FACTS["moon"]["siteRadius"], row)

    def moon_at(self, day):
        """Position and speed of the Moon."""
        h = 1e-3
        a, p, b = self.moon.at(np.array([day - h, day, day + h]))[0]
        return p, (b - a) / (2 * h * DAY)

    # Pieces of path: (centre, start, end, function of dates).

    def coast(self, gravity, t0, t1, p, v):
        steps = carry(gravity, np.array([t0]), np.array([t1]), p[None], v[None])[0]
        end = steps[-1 if t1 >= t0 else 0]
        return end[1:4], end[4:7], lambda days: along(steps, np.asarray(days))

    def burn(self, gravity, t0, t1, push, exhaust, p, v, back=False, along_path=False, count=120):
        """A push of so many km/s, forwards from the start or backwards from the end."""
        length = (t1 - t0) * DAY
        size = np.linalg.norm(push)
        spent = length / (1 - np.exp(-size / exhaust))
        t, h = (length, -length / count) if back else (0.0, length / count)

        def pull(t, p, v):
            way = np.sign(push[0]) * v / np.linalg.norm(v) if along_path else push / size
            return gravity(np.array([t0 + t / DAY]), p[None])[0][0] + exhaust / (spent - t) * way

        steps = [np.concatenate([[t0 + t / DAY], p, v, pull(t, p, v)])]
        for _ in range(count):
            a1 = pull(t, p, v)
            a2 = pull(t + h / 2, p + h / 2 * v, v + h / 2 * a1)
            a3 = pull(t + h / 2, p + h / 2 * v + h * h / 4 * a1, v + h / 2 * a2)
            a4 = pull(t + h, p + h * v + h * h / 2 * a2, v + h * a3)
            p = p + h * v + h * h / 6 * (a1 + a2 + a3)
            v = v + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4)
            t += h
            steps.append(np.concatenate([[t0 + t / DAY], p, v, pull(t, p, v)]))
        steps = np.array(steps[::-1] if back else steps)
        return p, v, lambda days: along(steps, np.asarray(days))

    # The mission.

    def launch(self):
        names = [row["id"] for row in FACTS["earth"]][:8]
        points = [self.points[name] for name in names]
        self.craft.append(("earth", points[0][0], points[1][0], self.lift_off(*points[:2])))
        for (t0, p0, v0), (t1, p1, v1) in zip(points[1:], points[2:]):
            self.craft.append(("earth", t0, t1, bezier(t0, t1, p0, v0, p1, v1)))
        start, p, v = points[-1]
        on, off = (self.day(FACTS["burns"]["toMoon"][key]) for key in ("on", "off"))
        end, away, speed = self.points["on-the-way"]
        off = end
        # The size of the push that begins at the speed of the parking orbit.
        orbit = np.linalg.norm(self.coast(self.by_earth, start, on, p, v)[1])
        low, high = 2.8, 3.5
        for _ in range(30):
            push = (low + high) / 2
            q, w, curve = self.burn(self.by_earth, on, off, np.full(3, push / 3**0.5), STAGE_EXHAUST, away, speed, True, True)
            low, high = (push, high) if np.linalg.norm(w) > orbit else (low, push)
        parked = aim(self.by_earth, start, on, p, v, q)
        self.report["parking orbit, m/s"] = np.linalg.norm(parked - v) * 1000
        self.craft.append(("earth", start, on, self.coast(self.by_earth, start, on, p, parked)[2]))
        self.craft.append(("earth", on, off, curve))
        tilt = np.radians(23.4392911)
        turn = np.array([[1, 0, 0], [0, np.cos(tilt), -np.sin(tilt)], [0, np.sin(tilt), np.cos(tilt)]])
        fact = FACTS["separation"]
        self.apart = self.day(fact["get"]), turn @ fact["position"], turn @ fact["velocity"]
        rows = np.array([[off, *away, *speed], [self.apart[0], *self.apart[1], *self.apart[2]]])
        joined = Joined(rows, self.by_earth)
        self.report["after the burn for the Moon, km"] = joined.gap[0]
        self.craft += [("earth", *piece) for piece in joined.pieces()]

    def lift_off(self, pad, later):
        """From the launch pad: slow at first, on the axes of the turning Earth."""
        (t0, p0, _), (t1, p1, v1) = pad, later
        length, pole_axis = (t1 - t0) * DAY, self.earth_axes[:, 2]
        up, north, east = upright(self.earth_axes.T @ p0)
        up, north, east = (self.earth_axes @ way for way in (up, north, east))
        # On the ground of the app, on its launcher: the middle of the rocket is 72 m above the ground.
        lat = np.arcsin(p0 @ pole_axis / np.linalg.norm(p0))
        a, b = 6378.137, 6356.7523
        p0 = up * (a * b / np.hypot(b * np.cos(lat), a * np.sin(lat)) + 0.072)

        def turned(v, angle):
            return v * np.cos(angle) + np.cross(pole_axis, v) * np.sin(angle) + pole_axis * (v @ pole_axis) * (1 - np.cos(angle))

        spin = 7.2921159e-5
        gone = turned(p1, -spin * length) - p0
        speed = turned(v1 - spin * np.cross(pole_axis, p1), -spin * length)
        ways = [(way, gone @ way, np.clip(speed @ way * length / (gone @ way), 1.5, 9)) for way in (up, north, east)]
        self.report["lift-off, exponents"] = [n for _, _, n in ways]

        def at(days):
            s = (np.asarray(days) - t0) / (t1 - t0)
            places = p0 + sum(far * s[:, None] ** n * way for way, far, n in ways)
            return np.array([turned(p, spin * length * x) for p, x in zip(places, s)])

        return at

    def around_the_moon(self):
        facts = FACTS["moon"]
        known = [self.lunar(facts[name]) for name in ("round", "descent", "jettison", "homeward")]
        rows = np.array([np.concatenate([[t], p, v]) for t, p, v in known])
        self.orbit = Joined(rows, self.by_moon)
        self.report["around the Moon, km"] = max(self.orbit.gap)
        burns = FACTS["burns"]
        on, end = (self.day(burns["roundOrbit"][key]) for key in ("on", "off"))
        t, p, v = rows[0, 0], rows[0, 1:4], rows[0, 4:7]
        slow = -np.full(3, burns["roundOrbit"]["slowdown"] * FOOT / 3**0.5)
        before, _, _ = self.burn(self.by_moon, on, end, slow, SERVICE_EXHAUST, p, v, True, True)
        # The burn also turned the path a little, from the way down to the way up.
        up, ahead = before / np.linalg.norm(before), v - (v @ before) * before / (before @ before)
        climb = np.radians(burns["roundOrbit"]["climb"])
        speed = burns["roundOrbit"]["speed"] * FOOT
        faster = speed * (np.cos(climb) * ahead / np.linalg.norm(ahead) + np.sin(climb) * up)
        self.moon_legs = [("moon", on, t, bezier(on, t, before, faster, p, v))]
        p, v = before, faster
        off = self.day(burns["intoOrbit"]["off"])
        p, v, curve = self.coast(self.by_moon, on, off, p, v)
        self.moon_legs.insert(0, ("moon", off, on, curve))
        self.arrival = off, p, v

    def csm(self, days):
        """The command module around the Moon, from the round orbit to the burn for home."""
        days = np.atleast_1d(days)
        out = np.empty((days.size, 3))
        piece = np.clip(np.searchsorted(self.orbit.rows[:, 0], days) - 1, 0, len(self.orbit.gap) - 1)
        for k in range(len(self.orbit.gap)):
            chosen = piece == k
            if chosen.any():
                out[chosen] = self.orbit.between(k, days[chosen])
        return out

    def csm_state(self, day):
        h = 2 / DAY
        a, p, b = self.csm(np.array([day - h, day, day + h]))
        return p, (b - a) / 4

    def there(self):
        t, p, v = self.apart
        evasive = self.day(FACTS["burns"]["evasive"]["on"])
        q, w, curve = self.coast(self.by_earth, t, evasive, p, v)
        self.craft.append(("earth", t, evasive, curve))
        fact = FACTS["burns"]["intoOrbit"]
        on = self.day(fact["on"])
        off, end, slow = self.arrival
        moon, moving = self.moon_at(on)
        push = -slow / np.linalg.norm(slow) * fact["change"] * FOOT
        speed = w
        for _ in range(9):
            x, y, curve = self.burn(self.by_moon, on, off, push, SERVICE_EXHAUST, end, slow, True)
            speed = aim(self.by_earth, evasive, on, q, speed, x + moon)
            _, arriving, coast = self.coast(self.by_earth, evasive, on, q, speed)
            push = push - (arriving - moving - y)
        self.report["evasive burn and midcourse, ft/s (19.7 and 20.9)"] = np.linalg.norm(speed - w) / FOOT
        self.report["into orbit, ft/s (2917.5)"] = np.linalg.norm(push) / FOOT
        self.outward = coast
        change = self.day("66:00:00")
        self.craft.append(("earth", evasive, change, coast))
        self.craft.append(("moon", change, on, lambda days: coast(days) - self.moon.at(np.asarray(days))[0]))
        self.craft.append(("moon", on, off, curve))
        self.craft += self.moon_legs
        self.craft += [("moon", *piece) for piece in self.orbit.pieces()]

    def back(self):
        fact = FACTS["burns"]["homeward"]
        on, off = self.day(fact["on"]), self.day(fact["off"])
        start = self.orbit.rows[-1]
        p, v = start[1:4], start[4:7]
        entry, low, fast = self.points["entry"]
        moon, moving = self.moon_at(off)
        push = v / np.linalg.norm(v) * fact["change"] * FOOT
        speed = fast
        for _ in range(9):
            x, y, curve = self.burn(self.by_moon, on, off, push, SERVICE_EXHAUST, p, v)
            speed = aim(self.by_earth, entry, off, low, speed, x + moon)
            _, leaving, coast = self.coast(self.by_earth, entry, off, low, speed)
            push = push + (leaving - moving - y)
        self.report["homeward, ft/s (3279.0)"] = np.linalg.norm(push) / FOOT
        self.report["at the entry, m/s"] = np.linalg.norm(speed - fast) * 1000
        self.homeward = coast
        self.craft.append(("moon", on, off, curve))
        change = self.day("150:00:00")
        self.craft.append(("moon", off, change, lambda days: coast(days) - self.moon.at(np.asarray(days))[0]))
        self.craft.append(("earth", change, entry, coast))
        # Through the air: the parachutes open above the place where the capsule comes down.
        splash, sea, _ = self.points["splashdown"]
        opened = self.day(FACTS["parachutes"]["get"])
        spin = 7.2921159e-5 * np.cross([0, 0, 1.0], sea)
        up = sea / np.linalg.norm(sea)
        high = sea + spin * (opened - splash) * DAY + up * FACTS["parachutes"]["altitude"] * NAUTICAL_MILE
        self.craft.append(("earth", entry, opened, self.glide(entry, opened, low, speed, high, spin)))
        self.craft.append(("earth", opened, splash, bezier(opened, splash, high, spin - up * 0.02, sea, spin)))

    def glide(self, t0, t1, p0, v0, p1, v1):
        """Between two places in the air: along a great circle, and down in one even curve."""
        r0, r1 = np.linalg.norm(p0), np.linalg.norm(p1)
        u0, u1 = p0 / r0, p1 / r1
        angle = np.arccos(u0 @ u1)
        length = (t1 - t0) * DAY
        fast = np.linalg.norm(v0 - (v0 @ u0) * u0) / r0 * length / angle
        slow = np.linalg.norm(v1) / r1 * length / angle
        sink = (v0 @ u0) * length

        def at(days):
            s = (np.asarray(days) - t0) / (t1 - t0)
            # Nearly all of the way is covered before the air has slowed the capsule down.
            n = (fast - slow) / (1 - slow)
            way = slow * s + (1 - slow) * (1 - (1 - s) ** n)
            m = sink / (r1 - r0)
            height = r0 + (r1 - r0) * (1 - (1 - s) ** m)
            turn = (np.sin((1 - way) * angle)[:, None] * u0 + np.sin(way * angle)[:, None] * u1) / np.sin(angle)
            return turn * height[:, None]

        self.report["glide exponents"] = ((fast - slow) / (1 - slow), sink / (r1 - r0))
        return at

    def on_moon(self, place, start=None):
        """Turns a curve on the axes of the Moon, in seconds from `start`, into one of dates."""
        return lambda days: np.einsum("dij,dj->di", self.axes(days), place((np.asarray(days) - start) * DAY))

    def landing(self):
        facts = FACTS["eagle"]
        times = {key: self.day(value) for key, value in facts.items() if isinstance(value, str)}
        self.times = times
        undocked, landed = times["undocked"], times["landed"]
        fact = FACTS["burns"]["eagleDown"]
        on, off = self.day(fact["on"]), self.day(fact["off"])
        span = on - undocked

        def beside(days):
            """Drifts ahead of the command module, from 15 metres to 2 kilometres."""
            days = np.asarray(days)
            h = 1 / DAY
            ahead = self.csm(days + h) - self.csm(days - h)
            ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
            far = 0.015 * (2 / 0.015) ** ((days - undocked) / span)
            return self.csm(days) + ahead * far[:, None]

        self.eagle.append(("moon", undocked, on, beside))
        h = 2 / DAY
        a, p, b = beside(np.array([on - h, on, on + h]))
        slow = -np.full(3, fact["change"] * FOOT / 3**0.5)
        p, v, curve = self.burn(self.by_moon, on, off, slow, SERVICE_EXHAUST, p, (b - a) / 4, along_path=True, count=20)
        self.eagle.append(("moon", on, off, curve))
        powered = times["powered"]
        # Relative to the ground, which turns the other way.
        planned = np.array(facts["descent"]["rows"], dtype=float) + [0, 0.0046 / FOOT, 0, 0]
        ignition = seconds(FACTS["eagle"]["powered"])
        called = [[seconds(get) - ignition, *row] for get, *row in facts["called"]["rows"]]
        rows = np.vstack([planned, np.array(called, dtype=float)]) * [1, FOOT, FOOT, FOOT]
        # Down to the height at which the landing began.
        low, _, _ = self.coast(self.by_moon, off, powered, p, v)
        low *= (FACTS["moon"]["siteRadius"] + rows[0, 3]) / np.linalg.norm(low)
        speed = aim(self.by_moon, off, powered, p, v, low)
        self.report["down to the landing, ft/s"] = np.linalg.norm(speed - v) / FOOT
        p, v, curve = self.coast(self.by_moon, off, powered, p, speed)
        self.eagle.append(("moon", off, powered, curve))
        t, fast, sink, high = rows.T
        fast, sink = filled(t, fast), downhill(t, high, sink)
        start = self.axes(powered)[0].T @ p
        height = np.linalg.norm(start) - FACTS["moon"]["siteRadius"]
        up = start / np.linalg.norm(start)
        angle = np.arccos(up @ self.site)
        fine = np.linspace(0, t[-1], 3001)
        speeds = np.interp(fine, t, fast)
        gone = np.concatenate([[0], np.cumsum((speeds[1:] + speeds[:-1]) / 2 * np.diff(fine))])
        self.report["landing: way flown and speeds added up, km"] = (angle * MOON_RADIUS, gone[-1])
        self.report["landing: height at ignition, ft (48814)"] = height / FOOT

        def place(s):
            s = np.clip(s, 0, t[-1])
            way = np.interp(s, fine, gone) / gone[-1] * angle
            i = np.clip(np.searchsorted(t, s, side="right") - 1, 0, len(t) - 2)
            h = t[i + 1] - t[i]
            x = (s - t[i]) / h
            above = (
                (1 + 2 * x) * (1 - x) ** 2 * high[i]
                + x * (1 - x) ** 2 * h * sink[i]
                + x * x * (3 - 2 * x) * high[i + 1]
                + x * x * (x - 1) * h * sink[i + 1]
            )
            above = above + (height - high[0]) * (1 - s / t[-1]) ** 2
            # The app's Moon is a smooth ball. Eagle's part of the ground lies almost 2 km lower.
            # That is made up for before the last two kilometres down.
            x = np.minimum(1, s / t[len(planned) - 1])
            floor = FACTS["moon"]["siteRadius"] + (MOON_RADIUS - FACTS["moon"]["siteRadius"]) * x * x * (3 - 2 * x)
            turn = (np.sin(angle - way)[:, None] * up + np.sin(way)[:, None] * self.site) / np.sin(angle)
            return turn * (floor + above)[:, None]

        self.eagle.append(("moon", powered, landed, self.on_moon(place, powered)))
        liftoff = times["liftoff"]
        stay = self.on_moon(lambda s: np.tile(self.site * MOON_RADIUS, (len(s), 1)), landed)
        self.eagle.append(("moon", landed, liftoff, stay))

    def rendezvous(self):
        times, fact = self.times, FACTS["eagle"]["insertion"]
        liftoff, orbit = times["liftoff"], times["inOrbit"]
        length = (orbit - liftoff) * DAY
        # A push of 15.6 kN on 4,890 kg that lose 5.1 kg a second. It goes straight up for 12 seconds.
        push = lambda s: 3.05 * np.log(4890 / (4890 - 5.1 * s))
        level = lambda s: np.maximum(0, push(s) - push(12.0)) / (push(length) - push(12.0))
        speed = fact["speed"] * FOOT + 0.0046
        fine = np.linspace(0, length, 2001)
        v = level(fine) * speed
        gone = np.concatenate([[0], np.cumsum((v[1:] + v[:-1]) / 2 * np.diff(fine))]) / MOON_RADIUS
        # Along the orbit of the command module.
        axes = self.axes(orbit)[0]
        p, w = self.csm_state(orbit)
        west = np.cross(axes.T @ np.cross(p, w), self.site)
        west /= np.linalg.norm(west)
        top, rate = fact["altitude"] * NAUTICAL_MILE, fact["rate"] * FOOT
        base = FACTS["moon"]["siteRadius"]

        def place(s):
            s = np.clip(s, 0, length)
            x = s / length
            above = top * x * x * (3 - 2 * x) + x * x * (x - 1) * length * rate
            floor = MOON_RADIUS + (base - MOON_RADIUS) * x * x * (3 - 2 * x)
            way = np.interp(s, fine, gone)
            return (np.cos(way)[:, None] * self.site + np.sin(way)[:, None] * west) * (floor + above)[:, None]

        climb = self.on_moon(place, liftoff)
        self.eagle.append(("moon", liftoff, orbit, climb))
        self.report["ascent, km"] = gone[-1] * MOON_RADIUS
        h = 1 / DAY
        a, p, b = climb(np.array([orbit - 2 * h, orbit - h, orbit]))
        v = (b - a) / 2
        v *= fact["speed"] * FOOT / np.linalg.norm(v)
        raised, closing, met, docked = (times[key] for key in ("raised", "closing", "met", "docked"))
        q, w, curve = self.coast(self.by_moon, orbit, raised, b, v)
        self.eagle.append(("moon", orbit, raised, curve))
        self.report["behind at the first burn, degrees"] = np.degrees(self.lag(raised, q))
        # Below and behind, from where the command module stands 26.6 degrees above the horizon.
        p, u = self.csm_state(closing)
        r = np.linalg.norm(p)
        up, ahead = p / r, u / np.linalg.norm(u)
        target = p - up * 27.8 - ahead * 27.8 / np.tan(np.radians(26.6))
        speed = aim(self.by_moon, raised, closing, q, w * (1 + 0.0157 / np.linalg.norm(w)), target)
        self.report["burns to raise the orbit, ft/s (51.5 and 19.9)"] = np.linalg.norm(speed - w) / FOOT
        q, w, curve = self.coast(self.by_moon, raised, closing, q, speed)
        self.eagle.append(("moon", raised, closing, curve))
        p, u = self.csm_state(met)
        speed = aim(self.by_moon, closing, met, q, w, p - 0.04 * u / np.linalg.norm(u))
        self.report["burn to close in, ft/s (25.3)"] = np.linalg.norm(speed - w) / FOOT
        self.eagle.append(("moon", closing, met, self.coast(self.by_moon, closing, met, q, speed)[2]))

        def beside(days):
            days = np.asarray(days)
            ahead = self.csm(days + h) - self.csm(days - h)
            ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
            far = 0.04 * (0.012 / 0.04) ** ((days - met) / (docked - met))
            return self.csm(days) - ahead * far[:, None]

        self.eagle.append(("moon", met, docked, beside))
        left, end = times["jettisoned"], self.day(FACTS["burns"]["homeward"]["on"])
        p, u = self.csm_state(left)
        ahead = u / np.linalg.norm(u)
        # It was pushed off by the air in the tunnel. Here it leaves forwards, at 0.6 m/s.
        self.eagle.append(("moon", left, end, self.coast(self.by_moon, left, end, p + 0.012 * ahead, u + 0.0006 * ahead)[2]))

    def lag(self, day, p):
        """Angle from Eagle to the command module, along the orbit."""
        q, u = self.csm_state(day)
        ahead = np.cross(np.cross(q, u), q)
        return np.arctan2(p @ ahead / np.linalg.norm(ahead) * -1, p @ q / np.linalg.norm(q))
