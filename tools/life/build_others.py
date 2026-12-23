"""Writes the lives of three other stars next to the one of the Sun: src/core/stars/{redDwarf,heavyStar,heaviestStar}.json.

Each row is age in years, light, radius and mass, compared with the Sun. See README.md for where the numbers come from.
"""

import math
import sys

import numpy as np

from build_life import GYR, MYR, OUT, SOLAR_TEMPERATURE, hurley, radius, write

DAY = 1 / 365.25
SUN_RADIUS_KM = 695_700
SUN_ERG_PER_SECOND = 3.828e33
SUN_GM = 1.32712440018e11
"""km^3/s^2"""
HOLE_KM_PER_SUN = 2 * SUN_GM / 299_792.458**2

PAIR = 10.8 * MYR
GROWS = 3e5
"""Years for which a heavy star grows inside its cloud: Motte, Bontemps & Louvet 2018, section 2.3.1."""

COOLEST_SUPERGIANT = 3450
"""Levesque et al. 2005: type M5 I. The tracks of Hurley et al. go 500 degrees below any that is seen."""


def thinned(rows, tolerance=0.004):
    """Leaves out rows that a straight line between their neighbours gives as well, in logarithms."""
    rows = np.array(rows, dtype=float)
    logs = np.log(rows[:, 1:])
    kept = [0]

    def split(low, high):
        if high - low < 2:
            return
        share = (rows[low + 1 : high, 0] - rows[low, 0]) / (rows[high, 0] - rows[low, 0])
        line = logs[low] + share[:, None] * (logs[high] - logs[low])
        off = np.abs(logs[low + 1 : high] - line).max(axis=1)
        worst = int(off.argmax())
        if off[worst] < tolerance:
            return
        middle = low + 1 + worst
        split(low, middle)
        kept.append(middle)
        split(middle, high)

    split(0, len(rows) - 1)
    kept.append(len(rows) - 1)
    return [tuple(float(value) for value in rows[i]) for i in kept]


def rising(age, *columns):
    """Rows with distinct ages: COSMIC writes a moment twice when the star changes its type."""
    keep = np.append(True, np.diff(np.maximum.accumulate(age)) > 1)
    return [column[keep] for column in (age, *columns)]


def red_dwarf():
    """0.1 solar masses: Laughlin, Bodenheimer & Adams 1997, ApJ 482, 420, section 3."""
    mass = 0.1
    light_at_core = 10**-2.54
    brightest = 0.01
    # When the star is hottest is not in the paper, only that its hydrogen lasts for somewhat more than 6 trillion
    # years. What is left at 5.74 trillion, 16% of the mass, falls to just over 1%. That feeds its light for so long:
    erg = 6.4e18 * (0.16 - 0.013) * mass * 1.98841e33
    mean = (brightest - light_at_core) / math.log(brightest / light_at_core)
    core = 5740 * GYR
    hottest = core + erg / (mean * SUN_ERG_PER_SECOND) / 86_400 * DAY
    print(f"red dwarf: hottest after {hottest / 1e12:.2f} trillion years")
    # Before that it shrinks. Measured: a pair of such stars in Upper Scorpius, 0.11 solar masses each and 10.8 million years
    # old (David et al. 2016, arXiv 1510.08087). From there a power of time leads to the first model of the paper. Going
    # back to one million years, it is close to the law of Hayashi: light falls with time to the power of -2/3.
    first, young, young_size = 2 * GYR, 0.01215, 0.4335
    small = radius(10**-3.38, 2228)
    dims = math.log(10**-3.38 / young) / math.log(first / PAIR)
    shrinks = math.log(small / young_size) / math.log(first / PAIR)
    points = [
        (age, young * (age / PAIR) ** dims, young_size * (age / PAIR) ** (shrinks if age > PAIR else -1 / 3), mass)
        for age in map(float, np.geomspace(1 * MYR, first, 28)[:-1])
    ]
    points += [
        (age, light, radius(light, kelvin), mass)
        for age, light, kelvin in (
            (2 * GYR, 10**-3.38, 2228),
            (3050 * GYR, 0.00095, 2500),
            (core, light_at_core, 3450),
            (hottest, brightest, 5807),
        )
    ]
    # Then it cools: by a power of time, as Mestel 1952 found for white dwarfs, to the last model of the paper.
    end = core + 540 * GYR
    last = 10**-5.287
    size, final = radius(brightest, 5807), radius(last, 1651)
    pace = (end - hottest) / ((brightest / last) ** (5 / 7) - 1)
    for grown in np.geomspace(1.15, (brightest / last) ** (5 / 7), 12):
        points.append(
            (hottest + (grown - 1) * pace, brightest * grown**-1.4, final + (size - final) * (1 / grown) ** 1.0, mass)
        )
    points[-1] = (end, last, final, mass)
    write(OUT.with_name("redDwarf.json"), {"core": core, "hottest": hottest}, points)


def massive(born, myr):
    track = hurley(born, myr)
    age, kind, light, size, mass = rising(*(track[name] for name in ("age", "kstar", "lum", "rad", "mass")))
    kelvin = SOLAR_TEMPERATURE * (light / size**2) ** 0.25
    size = np.where(
        (size > 100) & (kelvin < COOLEST_SUPERGIANT),
        np.sqrt(light) * (SOLAR_TEMPERATURE / COOLEST_SUPERGIANT) ** 2,
        size,
    )
    return age, kind, light, size, mass


def growing(*rows):
    """
    A heavy star before its hydrogen burns: share of its time, mass, light, radius. Estimated, and out of sight in the cloud.
    Only that it swells on the way, between 5 and 9 solar masses, is from models (Hosokawa, Yorke & Omukai 2010).
    """
    return [(-GROWS * (1 - share), light, size, mass) for share, mass, light, size in rows]


def heavy():
    """15 solar masses, up to the neutron star."""
    age, kind, light, size, mass = massive(15.0, 20.0)
    # From the end of helium in the core on: Woosley & Janka 2005, table 1.
    last_fuels = 2000 + 0.7 + 2.6 + 18 * DAY
    alive = kind < 5
    age, kind, light, size, mass = (column[alive] for column in (age, kind, light, size, mass))
    # The winds of Hurley et al. are too strong by today's measure. Ekström et al. 2012 leave 13.25 solar masses.
    mass = 15 - (15 - mass) * (15 - 13.25) / (15 - mass[-1])
    fuels = float(age[-1])
    collapse = fuels + last_fuels
    points = growing((0, 0.5, 10, 4), (0.27, 4, 600, 9), (0.5, 8, 4000, 15), (0.75, 12, 11_000, 8))
    points += thinned(list(zip(age, light, size, mass)))
    _, glow, wide, left = points[-1]
    breakout = collapse + 1.47 * DAY
    points.append((collapse, glow, wide, left))
    points.append((breakout - 0.04 * DAY, glow, wide, left))

    # The explosion: model of SN 1999em by Bersten, Benvenuto & Hamuy 2011, and for day 43 the speed and warmth that
    # Dessart & Hillier 2006 found for the same supernova. Days since the collapse.
    erg = lambda value: value / SUN_ERG_PER_SECOND
    cm = lambda value: value / 1e5 / SUN_RADIUS_KM
    ejecta = left - 1.4
    burst = (
        (1.47, erg(3e44), radius(erg(3e44), 1.1e5)),
        # Estimated: the flash is over within hours, while the surface flies apart at 12,000 km/s.
        (2, 2e9, wide + cm(1.2e9 * 0.53 * 86_400)),
        (5, erg(1.9e42), cm(5.2e14)),
        (18, erg(1.2e42), cm(9.1e14)),
        (43.3, erg(1.2e42), cm(3400e5 * 43.3 * 86_400)),
        (105, erg(1.05e42), cm(1.2e15)),
        # Only radioactive cobalt still heats the gas.
        (130, erg(1.43e43 * 0.056 * math.exp(-130 / 111.3)), cm(1.05e15)),
        (150, erg(1.43e43 * 0.056 * math.exp(-150 / 111.3)), cm(0.95e15)),
    )
    points += [(collapse + day * DAY, value, wide, ejecta) for day, value, wide in burst]

    # The neutron star, 12.3 km in radius (Raaijmakers et al. 2021). Warmth as seen from afar, from the list of Potekhin
    # et al. 2020: Cassiopeia A, Vela and RX J1856.5-3754. The first is estimated. After a million years they are at 100,000 K or less
    # (Potekhin 2010, section 3.1).
    size = 12.33 / SUN_RADIUS_KM
    for years, hot in ((151 * DAY, 2.5e6), (340, 1.44e6), (22_000, 6.7e5), (420_000, 4.4e5), (2e6, 1e5)):
        points.append((collapse + years, size**2 * (hot / SOLAR_TEMPERATURE) ** 4, size, 1.4))
    write(
        OUT.with_name("heavyStar.json"),
        {
            "giant": float(age[kind >= 2][0]),
            "fuels": fuels,
            "collapse": collapse,
            "breakout": breakout,
            "clear": collapse + 150 * DAY,
        },
        points,
        9,
    )


def heaviest():
    """40 solar masses, up to the black hole."""
    age, kind, light, size, mass = massive(40.0, 6.0)
    alive = kind < 13
    age, kind, light, size, mass = (column[alive] for column in (age, kind, light, size, mass))
    collapse = float(age[-1])
    bare = float(age[(kind >= 4) & (size < 5)][0])
    # Carbon to silicon: Hirschi, Meynet & Maeder 2004, table 1, without spin.
    fuels = collapse - (41.7 + 0.0445 + 0.0598 + 0.00193)
    points = growing((0, 0.5, 10, 4), (0.2, 8, 4000, 18), (0.45, 18, 40_000, 9), (0.75, 30, 120_000, 8.5))
    points += thinned(list(zip(age, light, size, mass)))
    _, glow, wide, left = points[-1]
    # Nothing holds the star up any more, so it falls freely: the path of a stone thrown up, run backwards.
    fall = math.pi / 2 * math.sqrt((wide * SUN_RADIUS_KM) ** 3 / (2 * SUN_GM * left)) / 86_400 * DAY
    hole = left * HOLE_KM_PER_SUN / SUN_RADIUS_KM
    for turn in np.linspace(0.3, 0.97, 8) * math.pi:
        share = (1 + math.cos(turn)) / 2
        points.append((collapse + fall * (turn + math.sin(turn)) / math.pi, glow * share**2, wide * share, left))
    points += [(collapse + fall, 0, hole, left), (collapse + 1e6, 0, hole, left)]
    print(f"heaviest: falls for {fall / DAY * 1440:.1f} minutes, hole of {hole * SUN_RADIUS_KM:.1f} km")
    write(
        OUT.with_name("heaviestStar.json"),
        {
            "giant": float(age[kind >= 2][0]),
            "bare": bare,
            "fuels": fuels,
            "collapse": collapse,
            "gone": collapse + fall,
        },
        points,
        9,
    )


if __name__ == "__main__":
    red_dwarf()
    heavy()
    heaviest()
    sys.exit()
