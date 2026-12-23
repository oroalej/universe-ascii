"""Example flights of Starship to the Moon and to Mars, as SpaceX and NASA plan them. None of them has flown.

What was published, such as orbits, the times of a launch and the landing sites, is in starship.json with its sources.
The rest is worked out here: everything is followed back in time from the landing on the Moon through real gravity, and
the launch is on the day on which the turning Earth brings the launch pad under that orbit. The flight to Mars is solved
from both ends.
"""

import json
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from flight import EQUATOR, POLES, Flight, bezier, direction, turned, upright
from paths import DAY, GM_SUN, Gravity, Table, aim, along, carry, pole

FACTS = json.loads(Path(__file__).with_name("starship.json").read_text())
GM_EARTH, GM_MOON, GM_MARS = 398600.43550702266, 4902.80011845755, 42828.375816
# TDB is ahead of UTC by so many seconds, as long as there is no new leap second.
AHEAD_OF_UTC = 69.184
EXHAUST = FACTS["exhaust"]


def day_of(utc):
    return ((datetime.fromisoformat(utc) - datetime.fromisoformat("2000-01-01T12:00:00Z")).total_seconds() + AHEAD_OF_UTC) / DAY


def utc_of(day):
    return (datetime.fromisoformat("2000-01-01T12:00:00Z") + timedelta(seconds=day * DAY - AHEAD_OF_UTC)).isoformat()[:21]


def unit(v):
    return v / np.linalg.norm(v)


def way_to(lat, lon):
    """From the middle of the Earth to a place on a map, whose latitude counts from the upright on its flattened ground."""
    return direction(np.degrees(np.arctan((POLES / EQUATOR) ** 2 * np.tan(np.radians(lat)))), lon)


class Axes:
    """How a body is turned at any date, from rows of a date and the nine numbers that the app has for it."""

    def __init__(self, rows):
        self.days, self.axes = rows[:, 0], rows[:, 1:].reshape(-1, 3, 3)

    def spin(self, i):
        """The axis around which it turns after a row, and the angle to the next row."""
        step = self.axes[i + 1] @ self.axes[i].T
        way = np.array([step[2, 1] - step[1, 2], step[0, 2] - step[2, 0], step[1, 0] - step[0, 1]])
        return unit(way), np.arctan2(np.linalg.norm(way), np.trace(step) - 1)

    def at(self, day):
        i = int(np.clip(np.searchsorted(self.days, day) - 1, 0, len(self.days) - 2))
        axis, angle = self.spin(i)
        share = (day - self.days[i]) / (self.days[i + 1] - self.days[i])
        return np.array([turned(column, axis, angle * share) for column in self.axes[i].T]).T

    def rate(self, day):
        """Its turning, rad/s."""
        i = int(np.clip(np.searchsorted(self.days, day) - 1, 0, len(self.days) - 2))
        axis, angle = self.spin(i)
        return axis * angle / ((self.days[i + 1] - self.days[i]) * DAY)


def spline(x, y, first, last):
    """A curve through points whose slope and bend never jump, with given slopes at both ends."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    h, n = np.diff(x), len(x)
    a, b = np.eye(n), np.zeros(n)
    b[0], b[-1] = first, last
    for i in range(1, n - 1):
        a[i, i - 1 : i + 2] = 1 / h[i - 1], 2 / h[i - 1] + 2 / h[i], 1 / h[i]
        b[i] = 3 * ((y[i] - y[i - 1]) / h[i - 1] ** 2 + (y[i + 1] - y[i]) / h[i] ** 2)
    slopes = np.linalg.solve(a, b)

    def at(t):
        t = np.asarray(t, float)
        i = np.clip(np.searchsorted(x, t, side="right") - 1, 0, n - 2)
        s = (t - x[i]) / h[i]
        return (1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * h[i] * slopes[i] + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * h[i] * slopes[i + 1]

    return at


class Ground:
    """Places next to a point on a flattened body: along a great circle from there, to the left of it, and above the ground, km."""

    def __init__(self, axes, equator, poles, start, heading):
        self.axes, self.radii = axes, np.array([equator, equator, poles])
        self.start = start
        self.turn(heading)

    def turn(self, heading):
        up, north, east = upright(self.start)
        self.ahead = np.cos(heading) * north + np.sin(heading) * east
        self.left = np.cross(up, self.ahead)

    def fixed(self, along_way, aside, height):
        """On the axes of the body."""
        mean = self.radii.mean()
        up = np.cos(along_way / mean) * self.start + np.sin(along_way / mean) * self.ahead
        up = unit(up + np.tan(aside / mean) * self.left)
        place = up / np.linalg.norm(up / self.radii)
        return place + unit(place / self.radii**2) * height

    def seen(self, day, place):
        """The other way round: how far along, how far to the left and how high, km."""
        fixed = self.axes.at(day).T @ place
        ground = unit(fixed)
        for _ in range(6):
            ground = ground / np.linalg.norm(ground / self.radii)
            up = unit(ground / self.radii**2)
            height = (fixed - ground) @ up
            ground = fixed - up * height
        way, mean = unit(ground), self.radii.mean()
        ahead, back = way @ self.ahead, way @ self.start
        return np.array([np.arctan2(ahead, back) * mean, np.arctan2(way @ self.left, np.hypot(ahead, back)) * mean, height])

    def rates(self, day, p, v, h=0.5):
        """Those three, and how fast they change, km/s."""
        a, b = (self.seen(day + t / DAY, p + v * t) for t in (-h, h))
        return self.seen(day, p), (b - a) / (2 * h)

    def path(self, zero, places):
        """From functions of the seconds since `zero`, a function of dates."""

        def at(days):
            days = np.asarray(days, float)
            t = (days - zero) * DAY
            return np.array([self.axes.at(d) @ self.fixed(*three) for d, three in zip(days, np.array([f(t) for f in places]).T)])

        return at


def state_of(path, day, h=0.05 / DAY):
    a, p, b = path(np.array([day - h, day, day + h]))
    return p, (b - a) / (2 * h * DAY)


def orbit_of(p, v, gm):
    """Lowest and highest radius, inclination in degrees, and the time since the lowest point, s."""
    r, energy = np.linalg.norm(p), v @ v / 2 - gm / np.linalg.norm(p)
    a = -gm / 2 / energy
    turn = np.cross(p, v)
    way = np.cross(v, turn) / gm - p / r
    e = np.linalg.norm(way)
    if e < 1:
        around = np.arctan2(p @ v / np.sqrt(gm * a), 1 - r / a)
        since = (around - p @ v / np.sqrt(gm * a)) * np.sqrt(a**3 / gm)
    else:
        around = np.arcsinh(p @ v / np.sqrt(-gm * a) / e)
        since = (p @ v / np.sqrt(-gm * a) - around) * np.sqrt(-(a**3) / gm)
    return a * (1 - e), a * (1 + e), np.degrees(np.arccos(turn[2] / np.linalg.norm(turn))), since


class ToMoon(Flight):
    """From pad 39A to the south pole, with a depot, a higher orbit and Orion on the way."""

    def __init__(self, axes):
        super().__init__()
        self.axes = {name: Axes(np.array(rows)) for name, rows in axes.items()}
        self.touchdown = day_of(FACTS["moon"]["touchdown"])
        first, last = self.touchdown - 12, self.touchdown + 2
        self.moon = Table.of(first, last, 0.02, [(1, 3, 301), (-1, 3, 399)])
        earth = Table.of(first, last, 0.02, [(-1, 3, 301), (1, 3, 399)])
        sun = Table.of(first, last, 0.25, [(1, 0, 10), (-1, 0, 3), (-1, 3, 399)])
        sun_of_moon = Table.of(first, last, 0.25, [(1, 0, 10), (-1, 0, 3), (-1, 3, 301)])
        self.near_earth = Gravity(GM_EARTH, [([GM_MOON], self.moon), ([GM_SUN], sun)], EQUATOR, (1.0826e-3,), pole(0, 90))
        self.near_moon = Gravity(GM_MOON, [([GM_EARTH], earth), ([GM_SUN], sun_of_moon)])
        self.times, self.pieces = {}, []

    def descent(self, heading):
        """The last ten minutes: engines against the flight, and straight down in the end. Heading: where it flies to, from north over east."""
        facts = FACTS["moon"]
        radius, whole, last = facts["radius"], facts["seconds"], facts["straightDown"]
        ground = Ground(self.axes["moon"], radius, radius, direction(facts["latitude"], facts["longitude"]), np.radians(heading))
        long = whole - last
        high, low, sink = facts["from"], facts["straightFrom"], -2 * facts["straightFrom"] / last + facts["touches"]
        r = radius + high
        speed = np.sqrt(GM_MOON * (2 / r - 2 / (r + radius + facts["orbit"]))) * radius / r
        fall = spline([0, long], [high, low], 0, sink)
        slow = spline([long, whole], [low, 0], sink, -facts["touches"])
        middle = facts["middle"]
        ahead = lambda t: -speed * long / 3 * (1 - np.clip(t / long, None, 1)) ** 3  # noqa: E731
        up = lambda t: np.where(t < long, fall(t), slow(t)) + middle  # noqa: E731
        start = self.touchdown - whole / DAY
        return start, ground.path(start, (ahead, lambda t: 0 * t, up))

    def to_perigee(self, heading, hours, size):
        """Back from the landing to the lowest point above the Earth before the flight to the Moon."""
        facts = FACTS["moon"]
        pieces, times = [], {"touchdown": self.touchdown}
        start, down = self.descent(heading)
        pieces.append(("moon", start, self.touchdown, down))
        times["braking"] = start
        p, v = state_of(down, start + 0.05 / DAY)
        p = down(np.array([start]))[0]
        # Half an orbit earlier it was at its highest point.
        half = np.pi * np.sqrt((facts["radius"] + (facts["from"] + facts["orbit"]) / 2) ** 3 / GM_MOON) / DAY
        for _ in range(3):
            q, w, _ = self.coast(self.near_moon, start, start - half, p, v)
            half += (q @ w) / (np.linalg.norm(q) ** 2 * GM_MOON / np.linalg.norm(q) ** 3 - w @ w) / DAY * -1
        q, w, coast = self.coast(self.near_moon, start, start - half, p, v)
        lowered = start - half
        pieces.append(("moon", lowered, start, coast))
        away = np.linalg.norm(q)
        change = np.sqrt(GM_MOON / away) - np.linalg.norm(w)
        length = 12 / DAY
        q, w, burn = self.burn(self.near_moon, lowered - length, lowered, np.array([-change, 0, 0]), EXHAUST, q, w, back=True, along_path=True, count=20)
        pieces.append(("moon", lowered - length, lowered, burn))
        times["lowered"] = lowered - length
        arrived = self.touchdown - hours / 24
        q, w, coast = self.coast(self.near_moon, lowered - length, arrived, q, w)
        pieces.append(("moon", arrived, lowered - length, coast))
        length = facts["arrivalSeconds"] / DAY
        q, w, burn = self.burn(self.near_moon, arrived - length, arrived, np.array([-size, 0, 0]), EXHAUST, q, w, back=True, along_path=True)
        pieces.append(("moon", arrived - length, arrived, burn))
        times["arrival"] = arrived - length
        return pieces, times, arrived - length, q, w

    def seen_from_earth(self, day, p, v, back=1.4):
        """Followed on back to where the Earth pulls most. Returns that state and its orbit."""
        q, w, coast = self.coast(self.near_moon, day, day - back, p, v)
        there, speed = self.moon_at(day - back)
        return day - back, q + there, w + speed, coast

    def misses(self, x):
        heading, hours, size = x
        _, _, day, p, v = self.to_perigee(heading, hours, size)
        day, p, v = self.low_point(*self.seen_from_earth(day, p, v)[:3], far=True)
        low, high, tilt, _ = orbit_of(p, v, GM_EARTH)
        return low - EQUATOR, tilt, day, high

    def solve(self, wanted, x):
        """Hours in orbit around the Moon, and size of the braking burn, for a heading, so that it comes from low above the Earth."""
        x = np.array(x, float)
        for _ in range(12):
            low, tilt, *_ = self.misses(x)
            miss = np.array([(low - wanted) / 100, tilt - FACTS["moon"]["tilt"]])
            if np.abs(miss).max() < 1e-3:
                return x
            slopes = []
            for k, step in ((1, 0.002), (2, 0.0005)):
                y = x.copy()
                y[k] += step
                a, b, *_ = self.misses(y)
                slopes.append((np.array([(a - wanted) / 100, b - FACTS["moon"]["tilt"]]) - miss) / step)
            change = np.linalg.solve(np.array(slopes).T, -miss)
            x[1:] += change * min(1, 1 / np.abs(change / [0.03, 0.01]).max())
        raise RuntimeError("No way to the Moon")

    def low_point(self, day, p, v, far=False):
        """Where it was closest to the Earth, near this moment or, from `far` away, before it."""
        for _ in range(6):
            low, high, _, since = orbit_of(p, v, GM_EARTH)
            if far and since < 0 < high:
                since += 2 * np.pi * np.sqrt(((low + high) / 2) ** 3 / GM_EARTH)
            far = False
            p, v, _ = self.coast(self.near_earth, day, day - since / DAY, p, v)
            day -= since / DAY
            if abs(since) < 1e-3:
                break
        return day, p, v

    def lowered(self, day, p, v, high, seconds):
        """Back through a burn at the lowest point that brought it here from an orbit up to `high`, km above the ground."""
        away = np.linalg.norm(p)
        size = np.linalg.norm(v) - np.sqrt(2 * GM_EARTH * (1 / away - 1 / (away + EQUATOR + high)))
        end, start = day + seconds / 2 / DAY, day - seconds / 2 / DAY
        q, w, _ = self.coast(self.near_earth, day, end, p, v)
        q, w, burn = self.burn(self.near_earth, start, end, np.array([size, 0, 0]), EXHAUST, q, w, back=True, along_path=True, count=60)
        return start, end, q, w, burn, size

    def one_round(self, day, p, v):
        """Back to the lowest point one round earlier."""
        low, high, *_ = orbit_of(p, v, GM_EARTH)
        round_days = 2 * np.pi * np.sqrt(((low + high) / 2) ** 3 / GM_EARTH) / DAY
        q, w, _ = self.coast(self.near_earth, day, day - round_days, p, v)
        return self.low_point(day - round_days, q, w)

    def around_earth(self, high):
        """The two higher orbits, the last one up to `high`, and the low one, back from the burn to the Moon."""
        facts, found = FACTS["earth"], []
        day, p, v = self.departure
        for name, top, seconds in (("departure", high, 60), ("raised", facts["tanking"], 60), ("tanking", facts["low"], 150)):
            start, end, q, w, burn, size = self.lowered(day, p, v, top, seconds)
            found.append((name, start, end, burn, size, (q, w)))
            if name != "tanking":
                day, p, v = self.one_round(start, q, w)
        return found

    def under_plane(self, day, p, v):
        """The last times before a date at which the launch pad was under the orbit."""
        pad = way_to(FACTS["pad"]["latitude"], FACTS["pad"]["longitude"])
        q, w, _ = self.coast(self.near_earth, day, day - 0.25, p, v)
        flat, before = unit(np.cross(p, v)), unit(np.cross(q, w))
        off = lambda t: self.axes["earth"].at(t) @ pad @ unit(flat + (before - flat) * (day - t) / 0.25)  # noqa: E731
        days = day - np.arange(0.03, 1.5, 0.002)
        values = np.array([off(t) for t in days])
        times = []
        for i in np.where(np.sign(values[1:]) != np.sign(values[:-1]))[0]:
            a, b = days[i + 1], days[i]
            for _ in range(40):
                middle = (a + b) / 2
                a, b = (middle, b) if np.sign(off(middle)) == np.sign(off(a)) else (a, middle)
            times.append(a)
        return times

    def insertion(self, launch, tanking):
        """The state when the engines stop after the climb, from the low orbit that it has a round later."""
        facts = FACTS["launch"]
        _, start, _, _, _, (q, w) = tanking
        stops = launch + facts["seconds"] / DAY
        end = stops + facts["coast"] / DAY
        p, v, low = self.coast(self.near_earth, start, end, q, w)
        away = np.linalg.norm(p)
        size = np.linalg.norm(v) - np.sqrt(2 * GM_EARTH * (1 / away - 1 / (away + EQUATOR + facts["height"])))
        round_up = end - facts["circles"] / DAY
        p, v, burn = self.burn(self.near_earth, round_up, end, np.array([size, 0, 0]), EXHAUST, p, v, back=True, along_path=True, count=20)
        p, v, coast = self.coast(self.near_earth, round_up, stops, p, v)
        pieces = [("earth", stops, round_up, coast), ("earth", round_up, end, burn), ("earth", end, start, low)]
        return stops, p, v, pieces, size

    def way_there(self, high):
        """The orbits for a highest point, and how far the first one begins from the launch pad: along the ground, and to the left, km."""
        found = self.around_earth(high)
        hours = FACTS["launch"]["before"]
        launch = min(self.under_plane(found[-1][1], *found[-1][5]), key=lambda t: abs((found[-1][1] - t) * 24 - hours))
        stops, p, v, pieces, size = self.insertion(launch, found[-1])
        pad = FACTS["pad"]
        ground = Ground(self.axes["earth"], EQUATOR, POLES, way_to(pad["latitude"], pad["longitude"]), 0.0)
        there = unit(self.axes["earth"].at(stops).T @ p)
        up, north, east = upright(ground.start)
        ground.turn(np.arctan2(there @ east, there @ north))
        return found, launch, stops, p, v, pieces, size, ground

    def solve_height(self, guess):
        """The highest orbit whose round lasts just so long that the launch pad is where the climb has to begin."""
        wanted = FACTS["launch"]["downrange"]

        def miss(high):
            _, _, stops, p, v, _, _, ground = self.way_there(high)
            return ground.rates(stops, p, v)[0][0] - wanted

        x0, x1 = guess, guess + 5
        y0, y1 = miss(x0), miss(x1)
        for _ in range(8):
            if abs(y1) < 0.01:
                return x1
            x0, y0, x1 = x1, y1, x1 - y1 * (x1 - x0) / (y1 - y0)
            y1 = miss(x1)
        raise RuntimeError("No launch")

    def climb(self, launch, stops, p, v, ground):
        """Speeds and heights of a real launch, bent a little to end in the right orbit. Straight up until past the tower."""
        rows = np.array(FACTS["climb"])
        goal, rates = ground.rates(stops, p, v)
        length = (stops - launch) * DAY
        t = np.linspace(0, length, 4 * int(length) + 1)
        h = t[1] - t[0]
        turns = np.array(FACTS["launch"]["turns"], float)
        whole = np.hypot(rates[0], rates[2])
        level = np.degrees(np.arctan2(rates[2], rates[0]))
        stiff = np.array([1.0 if row[0] < 60 else 0.5 for row in rows])

        def flown(x):
            speeds, angles = x[: len(rows)], np.radians(x[len(rows) :])
            speed = spline(rows[:, 0], speeds, FACTS["launch"]["push"], 0.0005)(t)
            angle = spline(turns, angles, 0, 0)(t)
            level_speed, up_speed = speed * np.cos(angle), speed * np.sin(angle)
            total = lambda y: np.concatenate([[0], np.cumsum((y[1:] + y[:-1]) / 2 * h)])  # noqa: E731
            return speed, angle, total(level_speed), total(up_speed)

        def misses(x):
            _, _, far, high = flown(x)
            told = np.interp(rows[:, 0], t, high)
            heights = (told - np.maximum(0, rows[:, 2] - 0.08)) * np.where(rows[:, 0] < 25, 0, 0.4)
            angles = x[len(rows) :]
            return np.concatenate([
                (x[: len(rows)] - rows[:, 1]) * 40 * stiff,
                heights,
                np.diff(angles, 2) * 0.01,
                [(far[-1] - goal[0]) * 5, (high[-1] + FACTS["pad"]["middle"] - goal[2]) * 50, (x[len(rows) - 1] - whole) * 1e4],
                (angles[:3] - 90) * 10,
                [(angles[-1] - level) * 100],
            ])

        x = np.concatenate([rows[:, 1], np.interp(turns, [0, 10, 20, 60, 100, 140, 200, 300, 360, 400, length], [90, 90, 70, 57, 39, 32, 25, 8, 0, 0, level])])
        for _ in range(12):
            miss = misses(x)
            slopes = np.array([(misses(x + e) - miss) / 1e-4 for e in 1e-4 * np.eye(len(x))]).T
            change = np.linalg.lstsq(slopes, -miss, rcond=None)[0]
            x = x + change
            if np.abs(change).max() < 1e-6:
                break
        speed, angle, far, high = flown(x)
        self.report["climb: largest difference in height from the real one, km"] = np.abs(np.interp(rows[:, 0], t, high) - rows[:, 2]).max()
        self.report["climb: largest difference in speed, km/s"] = np.abs(x[: len(rows)] - rows[:, 1]).max()
        self.report["climb: degrees above level"] = x[len(rows) :]
        ahead = spline(t[::2], far[::2], 0, speed[-1] * np.cos(angle[-1]))
        up = spline(t[::2], high[::2] + FACTS["pad"]["middle"], 0, speed[-1] * np.sin(angle[-1]))
        last = FACTS["launch"]["staging"]
        # Straight on up to there, and then over into the plane of the orbit.
        turn = (length - last) * rates[1] - 3 * goal[1]

        def aside(t):
            x = np.clip((np.asarray(t, float) - last) / (length - last), 0, 1)
            return (goal[1] - turn) * x**3 + turn * x**4

        return ahead, aside, up

    def booster(self, climb):
        """Super Heavy turns around, falls back through the air and comes down between the arms of the tower."""
        facts, pad = FACTS["booster"], FACTS["pad"]
        first, last = FACTS["launch"]["staging"], facts["caught"]
        ahead, _, up = climb

        def shape(f):
            return [float(f(np.array([first + k]))[0]) for k in (-1, 0, 1)]

        (a, b, c), (d, e, g) = shape(ahead), shape(up)
        # It is the lower part of what flew as one: along the way of the push.
        push = unit(np.array([a - 2 * b + c, d - 2 * e + g + 9.6e-3]))
        far, high = np.array([b, e]) - push * facts["below"]
        fast, rising = (c - a) / 2, (g - d) / 2
        burn, done = facts["boostback"]
        slows, stops = facts["slows"], facts["above"]
        t = np.linspace(first, last, 4 * int(last - first) + 1)

        def level(home):
            return np.interp(t, [first, burn, done, *np.linspace(slows, stops, 6), last], [fast, fast, -home, *(-home * np.array([1, 0.62, 0.34, 0.15, 0.04, 0])), 0])

        # It has to end where it began.
        soft = lambda y: np.convolve(np.pad(y, 12, mode="edge"), np.hanning(25) / np.hanning(25).sum(), mode="valid")  # noqa: E731
        whole = lambda home: np.trapezoid(soft(level(home)), t)  # noqa: E731
        home = (whole(0) + far) / (whole(0) - whole(1))
        speeds = soft(level(home))
        way = far + np.concatenate([[0], np.cumsum((speeds[1:] + speeds[:-1]) / 2 * np.diff(t))])
        self.report["booster: its way back, km/s"] = home
        rows = np.array([[first, high]] + facts["heights"] + [[last, pad["caught"]]])
        return spline(t[::4], way[::4], fast, 0), spline(rows[:, 0], rows[:, 1], rising, -facts["touches"])

    def fly(self):
        """All of it, as pieces of path for both craft."""
        facts = FACTS["moon"]
        there, times, day, p, v = self.to_perigee(facts["heading"], *self.solve(FACTS["earth"]["low"], [facts["heading"], facts["hours"], facts["braking"]])[1:])
        far, p, v, falling = self.seen_from_earth(day, p, v)
        self.departure = self.low_point(far, p, v, far=True)
        high = self.solve_height(FACTS["earth"]["high"])
        self.report["high orbit, km"] = high
        found, launch, stops, p1, v1, first, size, ground = self.way_there(high)
        climb = self.climb(launch, stops, p1, v1, ground)
        back = self.booster(climb)
        # Within 5 cm, as the tower stands next to both.
        ship = [("earth", launch, stops, ground.path(launch, climb), 5e-5)] + first
        self.report["burns around the Earth, m/s"] = [1000 * size] + [1000 * burn[4] for burn in found]
        self.report["braking at the Moon, m/s"] = 1000 * facts["braking"]
        times |= {"launch": launch, "climbed": stops, "circled": first[1][1]}
        between = []
        after = (far, p, v)
        for name, start, end, burn, _, (q, w) in found:
            _, _, coast = self.coast(self.near_earth, after[0], end, *after[1:])
            between = [("earth", start, end, burn), ("earth", end, after[0], coast)] + between
            times |= {name: start, f"{name} done": end}
            after = (start, q, w)
        ship += between + [("moon", far, day, falling)] + there[::-1]
        first_day = FACTS["launch"]["staging"]
        booster = [("earth", launch + first_day / DAY, launch + FACTS["booster"]["caught"] / DAY, ground.path(launch, (back[0], lambda t: 0 * t, back[1])), 5e-5)]
        for a, b in zip(ship, ship[1:]):
            assert abs(a[2] - b[1]) < 1e-7, (a[:3], b[:3])
        self.times = dict(sorted(times.items(), key=lambda item: item[1]))
        return {"moon-starship": ship, "super-heavy": booster}


def lambert(r1, r2, seconds, gm=GM_SUN):
    """Speeds at both ends of the way around the Sun between two places. Universal variables: Curtis, "Orbital mechanics for engineering students"."""
    n1, n2 = np.linalg.norm(r1), np.linalg.norm(r2)
    angle = np.arccos(np.clip(r1 @ r2 / n1 / n2, -1, 1))
    if np.cross(r1, r2) @ pole(270, 66.56) < 0:
        angle = 2 * np.pi - angle
    size = np.sin(angle) * np.sqrt(n1 * n2 / (1 - np.cos(angle)))

    def terms(z):
        if abs(z) < 1e-6:
            return 1 / 2, 1 / 6
        x = np.sqrt(abs(z))
        return ((1 - np.cos(x)) / z, (x - np.sin(x)) / x**3) if z > 0 else ((np.cosh(x) - 1) / -z, (np.sinh(x) - x) / x**3)

    def way(z):
        c, s = terms(z)
        y = n1 + n2 + size * (z * s - 1) / np.sqrt(c)
        return y, -np.inf if y < 0 else ((y / c) ** 1.5 * s + size * np.sqrt(y)) / np.sqrt(gm)

    low, high = -30.0, 4 * np.pi**2 - 1e-6
    for _ in range(80):
        middle = (low + high) / 2
        low, high = (middle, high) if way(middle)[1] < seconds else (low, middle)
    y, _ = way(low)
    g = size * np.sqrt(y / gm)
    return (r2 - (1 - y / n1) * r1) / g, ((1 - y / n2) * r2 - r1) / g


class ToMars(Flight):
    """From a low orbit around the Earth to Arcadia Planitia. Solved from both ends, until they fit together."""

    def __init__(self, axes):
        super().__init__()
        facts = self.facts = FACTS["mars"]
        self.axes = Axes(np.array(axes["mars"]))
        self.leaves, self.lands = day_of(facts["departure"]), day_of(facts["touchdown"])
        first, last = self.leaves - 40, self.lands + 160
        self.planets = {
            "sun": Table.of(first, last, 2, [(1, 0, 10)]),
            "earth": Table.of(first, last, 0.25, [(1, 0, 3), (1, 3, 399)]),
            "mars": Table.of(first, last, 1, [(1, 0, 4)]),
        }
        seen = lambda other, middle, step: Table.of(first, last, step, [(1, 0, other), *[(-1, *leg) for leg in middle]])  # noqa: E731
        sun, earth, mars = [(0, 10)], [(0, 3), (3, 399)], [(0, 4)]
        self.moon = Table.of(self.leaves - 1, self.leaves + 6, 0.02, [(1, 3, 301), (-1, 3, 399)])
        self.near_earth = Gravity(GM_EARTH, [([GM_MOON], self.moon), ([GM_SUN], seen(10, earth, 0.25))], EQUATOR, (1.0826e-3,), pole(0, 90))
        self.near_mars = Gravity(GM_MARS, [([GM_SUN], seen(10, mars, 1))], 3396.19, (1.9566e-3,), pole(317.68, 52.89))
        # GMs of the Venus, Earth with Moon, Mars, Jupiter and Saturn systems: DE440.
        others = [(324858.592, 2), (403503.2356, 3), (GM_MARS, 4), (126712764.1, 5), (37940584.8418, 6)]
        self.around_sun = Gravity(GM_SUN, [([gm], seen(which, sun, 1)) for gm, which in others])
        self.times = {}

    def where(self, name, day):
        """Position and speed of a body, from the middle of the solar system."""
        h = 0.01
        a, p, b = self.planets[name].at(np.array([day - h, day, day + h]))[0]
        return p, (b - a) / (2 * h * DAY)

    def through_air(self, day, p, v):
        """Belly first through the air, until the engines light. Rows of seconds, place and speed."""
        facts = self.facts
        spin = self.axes.rate(day)
        axis, whole = unit(spin), facts["landing"]

        def height(p):
            """Above the flattened ball of Mars."""
            r = np.linalg.norm(p)
            across = p @ axis / r
            return r - 1 / np.sqrt((1 - across**2) / 3396.19**2 + across**2 / 3376.2**2)

        def pull(t, p, v, bank):
            """The pull of Mars, of the air ahead and of the lift, which points up or down as the ship rolls. km/s2."""
            wind = v - np.cross(spin, p)
            speed, up = np.linalg.norm(wind), unit(p)
            ahead = wind / speed
            lift = unit(up - (up @ ahead) * ahead)
            lift = np.cos(bank) * lift + np.sin(bank) * np.cross(ahead, lift)
            drag = 0.5 * facts["air"] * np.exp(-height(p) / scale) * speed**2 * heavy
            return self.near_mars(np.array([day + t / DAY]), p[None])[0][0] + drag * (facts["lift"] * lift - ahead), drag

        def steer(t, p, v):
            """Rolls so that the braking stays below a limit, and later so that it does not sink too fast."""
            wind = v - np.cross(spin, p)
            speed, high, climbs = np.linalg.norm(wind), height(p), wind @ unit(p)
            drag = pull(t, p, v, 0.0)[1]
            thin = scale * np.log(facts["air"] * speed**2 * heavy / 2 / facts["brakes"])
            soft = np.exp((thin - facts["floor"]) / 2)
            goal, sinks = facts["floor"] + 2 * np.log(1 + soft), -2 * scale / speed * drag * soft / (1 + soft)
            r, pace = np.linalg.norm(p), 0.045
            wanted = pace**2 * (goal - high) + 1.6 * pace * (sinks - climbs) + GM_MARS / r**2 - (speed**2 - climbs**2) / r
            share = wanted / max(drag * facts["lift"], 1e-9) if high < 80 else -1
            return np.arccos(np.clip(share, np.cos(np.radians(facts["mostBank"])), 1))

        def left(p, v):
            """How far above the height from which an even push stops it on the ground, km."""
            return height(p) - facts["middle"] + (v - np.cross(spin, p)) @ unit(p) * whole / 2

        def step(t, h, p, v, a1, bank):
            a2, _ = pull(t + h / 2, p + h / 2 * v, v + h / 2 * a1, bank)
            a3, _ = pull(t + h / 2, p + h / 2 * v + h * h / 4 * a1, v + h / 2 * a2, bank)
            a4, _ = pull(t + h, p + h * v + h * h / 2 * a2, v + h * a3, bank)
            return p + h * v + h * h / 6 * (a1 + a2 + a3), v + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4)

        heavy, scale = facts["dragArea"] / facts["tonnes"], facts["scaleHeight"]
        rows, t, h, bank, rolling = [], 0.0, 1.0, np.radians(facts["mostBank"]), 0.0
        fastest, change = np.radians(facts["rolls"]), np.radians(facts["rollsUpBy"])
        while t < 1500:
            # Something this heavy does not begin or stop to roll all at once.
            wanted = np.clip((steer(t, p, v) - bank) / facts["rollsWithin"], -fastest, fastest)
            rolling += np.clip(wanted - rolling, -change * h, change * h)
            bank += rolling * h
            a1, drag = pull(t, p, v, bank)
            rows.append(np.concatenate([[day + t / DAY], p, v, a1, [drag * np.hypot(1, facts["lift"]) / 9.80665e-3, np.degrees(bank)]]))
            here, last = left(p, v), h
            q, w = step(t, h, p, v, a1, bank)
            while (there := left(q, w)) < -1e-9:
                last *= here / (here - there)
                q, w = step(t, last, p, v, a1, bank)
            t, p, v = t + last, q, w
            if there < 1e-9:
                a1, drag = pull(t, p, v, bank)
                rows.append(np.concatenate([[day + t / DAY], p, v, a1, [drag * np.hypot(1, facts["lift"]) / 9.80665e-3, np.degrees(bank)]]))
                break
        return np.array(rows)

    def entry(self, coming, turn, day):
        """The state where the air begins, for a speed far from Mars, the turn of the plane of its path around that, and a date."""
        facts = self.facts
        r = 3396.19 + facts["airFrom"]
        far = np.linalg.norm(coming)
        speed = np.sqrt(far**2 + 2 * GM_MARS / r)
        spun = r * speed * np.cos(np.radians(facts["angle"]))
        e = np.sqrt(1 + (far * spun / GM_MARS) ** 2)
        s = coming / far
        side = unit(np.cross([0, 0, 1.0], s))
        normal = turned(side, s, turn)
        # From where it comes to the lowest point, and from there back to where the air begins.
        lowest = turned(-s, normal, np.arccos(-1 / e))
        before = -np.arccos((spun**2 / GM_MARS / r - 1) / e)
        up = turned(lowest, normal, before)
        level = np.cross(normal, up)
        return r * up, speed * (np.cos(np.radians(facts["angle"])) * level - np.sin(np.radians(facts["angle"])) * up)

    def ground(self, place):
        return Ground(self.axes, 3396.19, 3376.2, place, 0.0)

    def lands_at(self, rows):
        """Where the engines bring it down after a fall through the air, on the axes of Mars."""
        start, p, v = rows[-1, 0], rows[-1, 1:4], rows[-1, 4:7]
        ground = self.ground(unit(self.axes.at(start).T @ p))
        _, (ahead, aside, _) = ground.rates(start, p, v)
        speed = np.hypot(ahead, aside)
        ground.turn(np.arctan2(-aside, ahead))
        # The push to the side fades to nothing at the ground, so that it stands upright there.
        return unit(ground.fixed(speed * self.facts["landing"] / 3, 0, 0)), speed

    def arrive(self, coming, guess):
        """The turn and the date of the entry that lead to the landing place, for a speed far from Mars."""
        wanted = np.array([self.facts["latitude"], self.facts["longitude"]])

        def miss(x):
            rows = self.through_air(x[1], *self.entry(coming, *x))
            place, _ = self.lands_at(rows)
            lat, lon = np.degrees(np.arcsin(place[2])), np.degrees(np.arctan2(place[1], place[0]))
            return np.array([lat - wanted[0], (lon - wanted[1] + 180) % 360 - 180]), rows

        x = np.array(guess, float)
        for round_ in range(20):
            away, rows = miss(x)
            if np.abs(away).max() < 1e-7:
                return x, rows
            if self.slopes is None or (round_ < 6 and np.abs(away).max() > 0.5):
                steps = np.array([1e-3, 1e-3])
                self.slopes = np.array([(miss(x + step)[0] - away) / step.max() for step in np.diag(steps)]).T
            change = np.linalg.solve(self.slopes, -away)
            x = x + change * min(1, 1 / np.abs(change / [0.3, 0.1]).max())
        raise RuntimeError("No way to the landing place")

    def leave(self, wanted):
        """From the low orbit to a state a few days later with this speed. The orbit has its highest latitude where the plan says."""
        facts = self.facts
        first, last = self.leaves, self.leaves + facts["burn"] / DAY
        away, tilt = EQUATOR + facts["low"], np.radians(facts["tilt"])
        north = np.array([0, 0, 1.0])

        def start(x):
            node, around, _ = x
            side = np.array([np.cos(node), np.sin(node), 0])
            level = np.cos(tilt) * np.cross(north, side) + np.sin(tilt) * north
            up = np.cos(around) * side + np.sin(around) * level
            return away * up, np.sqrt(GM_EARTH / away) * (np.cos(around) * level - np.sin(around) * side)

        def flown(x):
            p0, v0 = start(x)
            p, v, burn = self.burn(self.near_earth, first, last, np.array([x[2], 0, 0]), EXHAUST, p0, v0, along_path=True)
            q, w, coast = self.coast(self.near_earth, last, first + facts["leavesEarth"], p, v)
            return q, w, (p0, v0, burn, coast)

        x = self.leaving
        if x is None:
            s = unit(wanted)
            far = np.sqrt(max(1, wanted @ wanted - 2 * GM_EARTH / (np.linalg.norm(wanted) * facts["leavesEarth"] * DAY)))
            shape = np.arccos(-1 / (1 + away * far**2 / GM_EARTH))
            # The plane has to hold the way out. Of its two places, the plan takes one.
            sine = np.arcsin(np.clip(s[2] / np.sin(tilt), -1, 1))
            along_orbit = [sine, np.pi - sine][facts["plane"]]
            node = np.arctan2(s[1], s[0]) - np.arctan2(np.sin(along_orbit) * np.cos(tilt), np.cos(along_orbit))
            size = np.sqrt(far**2 + 2 * GM_EARTH / away) - np.sqrt(GM_EARTH / away)
            x = np.array([node, along_orbit - shape - 0.17, size])
        for _ in range(15):
            q, w, rest = flown(x)
            miss = w - wanted
            if np.abs(miss).max() < 1e-9:
                break
            slopes = np.array([(flown(x + step)[1] - w) / 1e-5 for step in 1e-5 * np.eye(3)]).T
            change = np.linalg.solve(slopes, -miss)
            x = x + change * min(1, 0.3 / np.abs(change).max())
        self.leaving = x
        return q, w, rest, x[2]

    def fly(self):
        """All of it, as pieces of path."""
        facts = self.facts
        out, near = self.leaves + facts["leavesEarth"], facts["nearsMars"]
        (e, ve), (m, vm) = self.where("earth", self.leaves), self.where("mars", self.lands)
        (s0, w0), (s1, w1) = self.where("sun", self.leaves), self.where("sun", self.lands)
        go, come = lambert(e - s0, m - s1, (self.lands - self.leaves) * DAY)
        go, coming, x = go + w0 - ve, come + w1 - vm, np.array([facts["turn"], self.lands])
        self.slopes = self.leaving = None
        for _ in range(12):
            q, w, (p0, v0, burn, coast), size = self.leave(go)
            x, rows = self.arrive(coming, x)
            entry = x[1]
            p, v, falling = self.coast(self.near_mars, entry, entry - near, rows[0, 1:4], rows[0, 4:7])
            (e, ve), (m, vm) = self.where("earth", out), self.where("mars", entry - near)
            (s0, w0), (s1, w1) = self.where("sun", out), self.where("sun", entry - near)
            a, b = q + e - s0, p + m - s1
            first = aim(self.around_sun, out, entry - near, a, lambert(a, b, (entry - near - out) * DAY)[0], b)
            _, last, cruise = self.coast(self.around_sun, out, entry - near, a, first)
            wrong = [first - (w + ve - w0), last - (v + vm - w1)]
            self.report.setdefault("changes, m/s", []).append([1000 * np.linalg.norm(change) for change in wrong])
            if max(np.linalg.norm(change) for change in wrong) < 2e-7:
                break
            go, coming = go + wrong[0], coming + wrong[1]
        lights = rows[-1, 0]
        lands = lights + facts["landing"] / DAY
        sun = lambda days: self.planets["sun"].at(np.asarray(days))[0]  # noqa: E731
        _, _, waiting = self.coast(self.near_earth, self.leaves, self.leaves - facts["waits"] / 24, p0, v0)
        ends = self.leaves + facts["burn"] / DAY
        self.times = {"filled": self.leaves - facts["waits"] / 24, "departure": self.leaves, "departed": ends, "entry": entry, "lights": lights, "touchdown": lands}
        self.air = rows
        self.report |= {"departure burn, km/s": size, "speed at the entry, km/s": np.linalg.norm(rows[0, 4:7]), "largest load, g": rows[:, 10].max()}
        return {
            "mars-starship": [
                ("earth", self.times["filled"], self.leaves, waiting),
                ("earth", self.leaves, ends, burn),
                ("earth", ends, out, coast),
                ("ssb", out, entry - near, lambda days: cruise(days) + sun(days)),
                ("mars", entry - near, entry, falling),
                ("mars", entry, lights, lambda days: along(rows[:, :10], np.asarray(days)), 5e-5),
                ("mars", lights, lands, self.landing(rows)),
            ]
        }

    def landing(self, rows):
        """Upright on its engines: an even push up, and one against the flight that fades until the ground."""
        whole = self.facts["landing"]
        start, p, v = rows[-1, 0], rows[-1, 1:4], rows[-1, 4:7]
        touch, _ = self.lands_at(rows)
        ground = self.ground(touch)
        ahead, aside, _ = ground.seen(start, p)
        # The start of the burn is straight behind it.
        ground.turn(np.arctan2(-aside, ahead) + np.pi)
        places, rates = ground.rates(start, p, v)
        middle = self.facts["middle"]
        left = lambda t: 1 - np.clip(np.asarray(t, float) / whole, None, 1)  # noqa: E731

        def fades(k, power, end):
            """From a place and a speed to rest at `end`, after a push that is even in height and fades to the side."""
            far = places[k] - end
            return lambda t: end + left(t) ** power * (far + (rates[k] * whole + power * far) * (1 - left(t)))

        return ground.path(start, (fades(0, 3, 0), fades(1, 3, 0), fades(2, 2, middle)))
