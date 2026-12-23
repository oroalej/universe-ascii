"""What the flights of Apollo 11 and Artemis II have in common: coasts, burns, a launch and a way down through the air.

Pieces of path are (centre, start, end, function of dates).
"""

import numpy as np

from paths import DAY, along, carry

EARTH_SPIN = 7.2921159e-5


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
        a, b = 6378.137, 6356.7523
        p0 = up * (a * b / np.hypot(b * np.cos(lat), a * np.sin(lat)) + middle)

        def turned(v, angle):
            return v * np.cos(angle) + np.cross(pole_axis, v) * np.sin(angle) + pole_axis * (v @ pole_axis) * (1 - np.cos(angle))

        spin = EARTH_SPIN
        gone = turned(p1, -spin * length) - p0
        speed = turned(v1 - spin * np.cross(pole_axis, p1), -spin * length)
        ways = []
        for way, even in ((up, push), (north, 0.0), (east, 0.0)):
            far, fast = gone @ way - even * length**2 / 2, speed @ way - even * length
            ways.append((way, even, far, np.clip(fast * length / far, 1.5, 9)))
        self.report["lift-off, exponents"] = [n for *_, n in ways]

        def at(days):
            s = (np.asarray(days) - t0) / (t1 - t0)
            t = length * s[:, None]
            places = p0 + sum((even * t**2 / 2 + far * s[:, None] ** n) * way for way, even, far, n in ways)
            return np.array([turned(p, spin * length * x) for p, x in zip(places, s)])

        return at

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
