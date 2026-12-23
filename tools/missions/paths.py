"""Paths of spacecraft between known positions.

Every state is carried forwards to the next one, and that one backwards, through the gravity of what is
around. The two paths differ by what the thrusters and the measuring errors did. The joined path goes
from the first to the second where they are closest, which is at a flyby if there was one.
"""

import numpy as np
from jplephem.spk import SPK

from common import J2000, de440

DAY = 86400.0
GM_SUN = 132712440041.279
KERNEL = SPK.open(de440())
# Steps are this part of the time that the nearest mass needs to turn the path by a radian.
FINENESS = 0.03


def pole(ra, dec):
    ra, dec = np.radians([ra, dec])
    return np.array([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)])


class Table:
    """Positions of one or more bodies at even steps, with the speeds to go between them."""

    def __init__(self, start, step, rows):
        """`rows` is shaped (body, date, 6)."""
        self.start, self.step, self.rows = start, step, rows

    @staticmethod
    def of(start, end, step, segments):
        """From the planetary kernel. `segments` lists (factor, centre, target), which are added up."""
        days = np.arange(start - step, end + 2 * step, step)
        total = np.zeros((6, days.size))
        for factor, centre, target in segments:
            p, v = KERNEL[centre, target].compute_and_differentiate(days + J2000)
            total += factor * np.concatenate([p, v / DAY])
        return Table(days[0], step, total.T[None])

    def at(self, days):
        """Shaped (body, date, 3)."""
        x = (days - self.start) / self.step
        i = np.clip(np.floor(x).astype(int), 0, self.rows.shape[1] - 2)
        s = (x - i)[None, :, None]
        a, b = self.rows[:, i], self.rows[:, i + 1]
        h = self.step * DAY
        return (
            (1 + 2 * s) * (1 - s) ** 2 * a[..., :3]
            + s * (1 - s) ** 2 * h * a[..., 3:]
            + s * s * (3 - 2 * s) * b[..., :3]
            + s * s * (s - 1) * h * b[..., 3:]
        )


class Gravity:
    """What pulls on a craft near a body: that body with its flattening, and others further away.

    Called with dates and positions from the centre of the body, it returns the acceleration, km/s², and
    the time scale of the motion, s.
    """

    def __init__(self, gm, others=(), radius=1.0, zonal=(), axis=None, extra=None):
        """`others` lists (GMs, Table). `zonal` holds J2, J4 and J6, as far as they are known."""
        self.gm, self.others, self.radius, self.zonal, self.axis = gm, others, radius, zonal, axis
        self.extra = extra

    def __call__(self, days, p):
        r = np.linalg.norm(p, axis=1, keepdims=True)
        u = p / r
        radial, across = 1.0, 0.0
        if self.axis is not None:
            s = (u @ self.axis)[:, None]
            q = (self.radius / r) ** 2
            # Legendre polynomials of the latitude, and their derivatives.
            terms = (
                (1.5 * s**2 - 0.5, 3 * s),
                ((35 * s**4 - 30 * s**2 + 3) / 8, (35 * s**3 - 15 * s) / 2),
                ((231 * s**6 - 315 * s**4 + 105 * s**2 - 5) / 16, (693 * s**5 - 630 * s**3 + 105 * s) / 8),
            )
            for k, (j, (value, slope)) in enumerate(zip(self.zonal, terms), start=1):
                radial = radial - (2 * k + 1) * j * q**k * value
                across = across + j * q**k * slope
            across = across * (self.axis - s * u)
        a = -self.gm / r**2 * (radial * u + across)
        if self.extra:
            a += self.extra(days, p)
        scale = np.sqrt(r[:, 0] ** 3 / self.gm)
        for gms, table in self.others:
            there = table.at(days)
            d = there - p[None]
            far = np.linalg.norm(d, axis=2)
            gms = np.asarray(gms, dtype=float)
            # These pull on the body in the middle too.
            a += np.einsum("m,mdk->dk", gms, d / far[..., None] ** 3 - there / np.linalg.norm(there, axis=2)[..., None] ** 3)
            scale = np.minimum(scale, np.sqrt(np.maximum(far, 200) ** 3 / gms[:, None]).min(axis=0))
        return a, scale


def carry(gravity, t0, t1, p, v):
    """Moves many states from their own dates to others at once. Returns the steps of each."""
    t0, p, v = t0.copy(), p.copy(), v.copy()
    sign = np.where(t1 >= t0, 1, -1)
    steps = [[] for _ in t0]
    alive = np.arange(len(t0))
    while alive.size:
        t, x, w = t0[alive], p[alive], v[alive]
        a1, scale = gravity(t, x)
        for k, i in enumerate(alive):
            steps[i].append(np.concatenate([[t[k]], x[k], w[k], a1[k]]))
        left = np.abs(t1[alive] - t)
        h = np.minimum(FINENESS * scale / DAY, left)
        going = left > 1e-10
        days = h * sign[alive]
        h = days[:, None] * DAY
        a2, _ = gravity(t + days / 2, x + h / 2 * w)
        a3, _ = gravity(t + days / 2, x + h / 2 * w + h * h / 4 * a1)
        a4, _ = gravity(t + days, x + h * w + h * h / 2 * a2)
        p[alive] = x + h * w + h * h / 6 * (a1 + a2 + a3)
        v[alive] = w + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4)
        t0[alive] = t + days
        alive = alive[going]
    return [np.array(s if sign[i] > 0 else s[::-1]) for i, s in enumerate(steps)]


def aim(gravity, t0, t1, p, v, target):
    """The speed near `v` that leads to the target."""
    small = 1e-5
    for _ in range(12):
        speeds = v + np.vstack([np.zeros(3), small * np.eye(3)])
        paths = carry(gravity, np.full(4, t0), np.full(4, t1), np.tile(p, (4, 1)), speeds)
        ends = np.array([path[-1 if t1 >= t0 else 0, 1:4] for path in paths])
        miss = target - ends[0]
        if np.abs(miss).max() < 1e-4:
            return v
        v = v + np.linalg.solve((ends[1:] - ends[0]).T / small, miss)
    raise RuntimeError(f"Missed the target by {np.linalg.norm(miss):.3f} km")


def along(steps, days):
    """Positions between the steps, from the position, speed and pull at both ends of each."""
    i = np.clip(np.searchsorted(steps[:, 0], days, side="right") - 1, 0, len(steps) - 2)
    a, b = steps[i], steps[i + 1]
    h = (b[:, 0] - a[:, 0])[:, None] * DAY
    s = ((days - a[:, 0]) * DAY)[:, None] / np.where(h == 0, 1, h)
    p0, v0, a0 = a[:, 1:4], a[:, 4:7] * h, a[:, 7:10] * h * h
    p1, v1, a1 = b[:, 1:4], b[:, 4:7] * h, b[:, 7:10] * h * h
    c3 = 10 * (p1 - p0) - 6 * v0 - 4 * v1 - 1.5 * a0 + 0.5 * a1
    c4 = -15 * (p1 - p0) + 8 * v0 + 7 * v1 + 1.5 * a0 - a1
    c5 = 6 * (p1 - p0) - 3 * (v0 + v1) - 0.5 * a0 + 0.5 * a1
    return p0 + s * (v0 + s * (a0 / 2 + s * (c3 + s * (c4 + s * c5))))


class Joined:
    """The path through a list of states: rows of date, position in km and speed in km/s."""

    def __init__(self, rows, gravity):
        self.rows = rows
        first, last = rows[:-1], rows[1:]
        self.forwards = carry(gravity, first[:, 0], last[:, 0], first[:, 1:4], first[:, 4:7])
        self.backwards = carry(gravity, last[:, 0], first[:, 0], last[:, 1:4], last[:, 4:7])
        self.switch, self.gap = [], []
        for a, b, f, g in zip(first, last, self.forwards, self.backwards):
            days = np.linspace(a[0], b[0], 2001)
            apart = np.linalg.norm(along(f, days) - along(g, days), axis=1)
            best = apart[4:-4].argmin() + 4
            self.switch.append(days[best])
            self.gap.append(apart[best])

    def between(self, k, days):
        """Positions between the states k and k + 1."""
        f, g = along(self.forwards[k], days), along(self.backwards[k], days)
        start, end, switch = self.rows[k, 0], self.rows[k + 1, 0], self.switch[k]
        length = min(0.1 * (end - start), 2 * (switch - start), 2 * (end - switch))
        x = np.clip((days - switch) / length + 0.5, 0, 1)[:, None]
        return f + (g - f) * x**3 * (10 - 15 * x + 6 * x * x)

    def pieces(self):
        """(start, end, function of dates), one for each pair of states."""
        for k in range(len(self.rows) - 1):
            yield self.rows[k, 0], self.rows[k + 1, 0], lambda days, k=k: self.between(k, days)
