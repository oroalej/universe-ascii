"""What the flights of Apollo 11 and Artemis II have in common: coasts, burns, a launch and a way down through the air.

Pieces of path are (centre, start, end, function of dates).
"""

import numpy as np

from paths import DAY, along, carry

EARTH_SPIN = 7.2921159e-5
EQUATOR, POLES = 6378.137, 6356.7523
MU_EARTH = 398600.4418


def upright(direction):
    """Up, north and east at a place, on the axes of the body."""
    up = direction / np.linalg.norm(direction)
    east = np.cross([0, 0, 1.0], up)
    east /= np.linalg.norm(east)
    return up, np.cross(up, east), east


def direction(lat, lon):
    lat, lon = np.radians([lat, lon])
    return np.array([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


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


def turned(v, axis, angle):
    """Turned around an axis."""
    return v * np.cos(angle) + np.cross(axis, v) * np.sin(angle) + axis * (v @ axis) * (1 - np.cos(angle))


# U.S. Standard Atmosphere 1976: kg/m3 every 5 km from the sea to 120 km.
DENSITY = np.log([
    1.225, 0.7364, 0.4135, 0.1948, 0.08891, 0.04008, 0.01841, 0.008463, 0.003996, 0.001966, 0.001027, 5.681e-4, 3.097e-4,
    1.633e-4, 8.283e-5, 3.992e-5, 1.846e-5, 8.220e-6, 3.416e-6, 1.393e-6, 5.604e-7, 2.325e-7, 9.708e-8, 4.289e-8, 2.222e-8,
])  # fmt: skip


def air_density(height):
    return np.exp(np.interp(height, 5.0 * np.arange(len(DENSITY)), DENSITY))


class Flight:
    """Between the Earth and the Moon. Needs `moon`, where that is, and `earth_axes`, how the Earth was turned at the launch."""

    def __init__(self):
        self.report = {}

    def moon_at(self, day):
        """Position and speed of the Moon."""
        h = 1e-3
        a, p, b = self.moon.at(np.array([day - h, day, day + h]))[0]
        return p, (b - a) / (2 * h * DAY)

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

    def lift_off(self, pad, later, middle, push=0.0):
        """From the launch pad: slow at first, on the axes of the turning Earth. It rises with at least `push`, km/s2."""
        (t0, p0, _), (t1, p1, v1) = pad, later
        length, pole_axis = (t1 - t0) * DAY, self.earth_axes[:, 2]
        up, north, east = upright(self.earth_axes.T @ p0)
        up, north, east = (self.earth_axes @ way for way in (up, north, east))
        # On the ground of the app, on its launcher: the middle of the rocket is this far above the ground, km.
        lat = np.arcsin(p0 @ pole_axis / np.linalg.norm(p0))
        p0 = up * (EQUATOR * POLES / np.hypot(POLES * np.cos(lat), EQUATOR * np.sin(lat)) + middle)

        spin = EARTH_SPIN
        gone = turned(p1, pole_axis, -spin * length) - p0
        speed = turned(v1 - spin * np.cross(pole_axis, p1), pole_axis, -spin * length)
        ways = []
        for way, even in ((up, push), (north, 0.0), (east, 0.0)):
            far, fast = gone @ way - even * length**2 / 2, speed @ way - even * length
            ways.append((way, even, far, np.clip(fast * length / far, 1.5, 9)))
        self.report["lift-off, exponents"] = [n for *_, n in ways]

        def at(days):
            s = (np.asarray(days) - t0) / (t1 - t0)
            t = length * s[:, None]
            places = p0 + sum((even * t**2 / 2 + far * s[:, None] ** n) * way for way, even, far, n in ways)
            return np.array([turned(p, pole_axis, spin * length * x) for p, x in zip(places, s)])

        return at

    def through_air(self, t0, t1, p0, v0, p1, capsule):
        """
        From the entry to where the parachutes open, as a capsule falls through real air: gravity, drag and lift. It
        rolls to point its lift up or down. How much of it counts at each moment is not published, so this looks for the
        least change of it that ends at the right time and place, and that brakes no harder than it did.

        `capsule` has its lift against its drag, its mass against drag coefficient and area in kg/m2, and the largest load
        in g. Returns the path and the speed at its end.
        """
        lift, load, most = (capsule[name] for name in ("lift", "load", "most"))
        axis = self.earth_axes[:, 2]
        length = (t1 - t0) * DAY
        start, fast = p0, v0 - EARTH_SPIN * np.cross(axis, p0)
        end = turned(p1, axis, -EARTH_SPIN * length)

        def ground(way):
            s = way @ axis
            return EQUATOR * POLES / np.sqrt(POLES**2 * (1 - s * s) + (EQUATOR * s) ** 2)

        u0, u1 = start / np.linalg.norm(start), end / np.linalg.norm(end)
        whole = np.arccos(u0 @ u1)
        aside = np.cross(u0, u1) / np.sin(whole)
        ahead = np.cross(aside, u0)
        level = fast - (fast @ u0) * u0
        # It does not quite fly towards the end of its way at first.
        veers = np.arctan2(level @ aside, level @ ahead) * whole

        def over(angle):
            way = angle / whole
            place = np.cos(angle) * u0 + np.sin(angle) * ahead + veers * way * (1 - way) ** 2 * aside
            return place / np.linalg.norm(place)

        height = np.linalg.norm(start) - ground(u0)
        turning = np.linalg.norm(level) / np.linalg.norm(start)
        sinks = fast @ u0 - (ground(over(turning)) - ground(u0))
        speed = np.hypot(np.linalg.norm(level), sinks)
        first = np.array([height, 0.0, speed, np.arcsin(sinks / speed)])
        count = int(np.ceil(length / 0.5))
        h = length / count
        knots = length * np.array([0, 0.06, 0.12, 0.2, 0.32, 0.5, 0.72, 1])

        def carried(angle):
            """How fast the turning Earth carries the air in the direction of the flight."""
            there = np.cos(angle) * ahead - np.sin(angle) * u0
            return EARTH_SPIN * EQUATOR * np.cross(axis, over(angle)) @ there

        taken = np.linspace(0, 1.2 * whole, 60)
        moves = np.array([carried(angle) for angle in taken])

        def pull(t, state, turns):
            height, angle, speed, climb = state
            r = EQUATOR + height
            drag = 500 * air_density(height) * speed**2 / load
            wind = np.interp(angle, taken, moves)
            # On axes that turn with the Earth, whatever flies east weighs less.
            g = MU_EARTH / r**2 - (2 * speed * np.cos(climb) + wind) * wind / r
            up = np.tanh(np.interp(t, knots, turns)) * lift * drag
            return np.array([
                speed * np.sin(climb),
                speed * np.cos(climb) / r,
                -drag - g * np.sin(climb),
                (up - (g - speed**2 / r) * np.cos(climb)) / speed,
            ])  # fmt: skip

        def fly(turns):
            rows = [first]
            for i in range(count):
                t, x = i * h, rows[-1]
                a = pull(t, x, turns)
                b = pull(t + h / 2, x + h / 2 * a, turns)
                c = pull(t + h / 2, x + h / 2 * b, turns)
                d = pull(t + h, x + h * c, turns)
                rows.append(x + h / 6 * (a + 2 * b + 2 * c + d))
            return np.array(rows)

        def loads(rows):
            """What the crew feels, g."""
            return np.hypot(1, lift) * 500 * air_density(rows[:, 0]) * rows[:, 2] ** 2 / load / 0.00980665

        low = np.linalg.norm(end) - ground(u1)
        usual = np.full(len(knots), 0.25)

        def misses(turns):
            rows = fly(turns)
            ends = [(rows[-1][1] - whole) * EQUATOR / 2, (rows[-1][0] - low) / 0.05, 8 * max(0, loads(rows).max() - most)]
            return np.concatenate([ends, 0.2 * (turns - usual), 0.4 * np.diff(turns)])

        turns = usual.copy()
        damp = 1.0
        miss = misses(turns)
        for _ in range(60):
            slopes = np.array([(misses(turns + 1e-4 * unit) - miss) / 1e-4 for unit in np.eye(len(knots))]).T
            step = np.linalg.solve(slopes.T @ slopes + damp * np.eye(len(knots)), -slopes.T @ miss)
            step *= min(1, 0.5 / np.abs(step).max())
            tried = misses(turns + step)
            if tried @ tried < miss @ miss:
                gain = miss @ miss - tried @ tried
                turns, miss, damp = turns + step, tried, damp / 4
                if gain < 1e-6:
                    break
            else:
                damp *= 6
        rows = fly(turns)
        slopes = np.array([pull(i * h, row, turns) for i, row in enumerate(rows)])
        self.report["entry: misses, km, along the way and in height"] = (miss[0] * 2, miss[1] * 0.05)
        self.report["entry: share of the lift that points up"] = np.tanh(turns)
        self.report["entry: largest load, g, after s"] = (loads(rows).max(), loads(rows).argmax() * h)
        self.report["entry: heights every 30 s, km"] = rows[:: int(round(30 / h)), 0]
        self.report["entry: speeds every 30 s, km/s"] = rows[:: int(round(30 / h)), 2]

        def at(days):
            t = (np.asarray(days) - t0) * DAY
            i = np.clip((t / h).astype(int), 0, count - 1)
            s = (t / h - i)[:, None]
            a, b, u, w = rows[i, :2], rows[i + 1, :2], slopes[i, :2] * h, slopes[i + 1, :2] * h
            height, angle = ((1 + 2 * s) * (1 - s) ** 2 * a + s * (1 - s) ** 2 * u + s * s * (3 - 2 * s) * b + s * s * (s - 1) * w).T
            places = np.array([over(x) * (ground(over(x)) + y) for x, y in zip(angle, height)])
            return np.array([turned(place, axis, EARTH_SPIN * x) for x, place in zip(t, places)])

        step = 0.05 / DAY
        before, last = at(np.array([t1 - step, t1]))
        return at, (last - before) / (step * DAY)
