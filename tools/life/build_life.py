"""Writes src/core/stars/sunLife.json: size, light and mass of the Sun from its first million years on.

The published models of the Sun give numbers for a dozen moments. Between those, this follows the shape of the
analytic tracks of Hurley, Pols & Tout 2000, which were fitted to the same stellar evolution code that Schröder &
Smith 2008 used for the Sun. See README.md.
"""

import json
import math
import sys
import warnings
from pathlib import Path

import numpy as np

warnings.filterwarnings("ignore")

OUT = Path(__file__).resolve().parents[2] / "src/core/stars/sunLife.json"
SOLAR_TEMPERATURE = 5772
MYR = 1e6
GYR = 1e9
KYR = 1e3

# Ages count from the start of steady hydrogen burning, as in the papers.
TODAY = 4.58 * GYR
TIP = 12.167 * GYR
"""Tip of the red giant branch: Schröder & Smith 2008, section 2."""

CLOUD_FALLS = 100_000
"""Years in which a cloud falls in freely: sqrt(3 pi / 32 G rho) for 100,000 molecules of hydrogen, and the helium with
them, per cubic centimetre: the upper end for such clouds in Bergin & Tafalla 2007, table 1."""
FIRST_CORE = 1500
"""The first ball of gas in the middle of the cloud is 7 au in radius: Bhandare 2023, arXiv 2312.03039."""
# Million years since birth, light, radius, mass.
GROWING = [
    (0, 0.1, 1.5, 0.01),
    (0.02, 0.4, 1.9, 0.07),
    (0.05, 0.8, 2.3, 0.17),
    (0.1, 1.5, 2.9, 0.33),
    (0.16, 2.2, 3.2, 0.5),
    (0.4, 2.3, 3.0, 0.8),
    (0.7, 2.2, 2.7, 0.98),
]

# Bahcall, Pinsonneault & Basu 2001, model BP2000: age in Gyr, radius, light.
MAIN_SEQUENCE = """
0.0 0.869 0.677; 0.2 0.882 0.721; 0.6 0.892 0.744; 1.0 0.901 0.764; 1.4 0.910 0.786; 1.8 0.920 0.808
2.2 0.929 0.831; 2.6 0.940 0.856; 3.0 0.951 0.882; 3.4 0.962 0.910; 3.8 0.974 0.939; 4.2 0.987 0.970
4.58 1.0 1.0; 5.0 1.016 1.037; 5.4 1.031 1.073; 5.8 1.048 1.112; 6.2 1.066 1.152; 6.6 1.085 1.193
7.0 1.105 1.235; 7.4 1.127 1.278; 8.0 1.166 1.363
"""

# Miller Bertolami 2016, tables 2 and 3, for one solar mass and Z = 0.02.
HELIUM = 131.6 * MYR
EARLY_AGB = 11.161 * MYR
PULSING = 0.65512 * MYR
PULSES = 4
TO_7000_K = 9.14 * KYR
TO_HOTTEST = 24.9 * KYR

# Renedo et al. 2010, table 2, 0.525 solar masses: log light, cooling age in Gyr with its delay.
COOLING = [(-2, 0.17), (-3, 0.80), (-4, 3.97 + 0.10), (-4.2, 6.57 + 0.64), (-4.4, 8.88 + 1.03), (-4.6, 10.69 + 1.15)]
FINAL_MASS = 0.5405


def hurley(born=1.0, myr=14000.0):
    """Age, type, mass, light and radius of a star of so many solar masses, from COSMIC's copy of the Hurley tracks."""
    import cosmic
    from cosmic.evolve import Evolve
    from cosmic.sample.initialbinarytable import InitialBinaryTable

    settings = {}
    for group in json.loads((Path(cosmic.__file__).parent / "data/cosmic-settings.json").read_text()):
        if group["category"] != "bse":
            continue
        for entry in group["settings"]:
            value = next(o["name"] for o in entry["options"] if o.get("default"))
            if entry["name"] != "natal_kick_array":
                settings[entry["name"]] = numbers(value)
    # The winds of Hurley et al. 2000: Reimers with a factor of 0.5.
    settings.update(windflag=0, neta=0.5, natal_kick_array=[[-100.0] * 4 + [0.0]] * 2)
    star = InitialBinaryTable.InitialBinaries(
        m1=born, m2=0.0, porb=-1.0, ecc=-1.0, tphysf=myr, kstar1=1, kstar2=15, metallicity=0.0188
    )
    _, track, _, _ = Evolve.evolve(initialbinarytable=star, BSEDict=settings, dtp=0.0)
    return {name: track[f"{name}_1"].to_numpy() for name in ("kstar", "mass", "lum", "rad")} | {
        "age": track["tphys"].to_numpy() * MYR
    }


def numbers(value):
    """Settings of COSMIC are written as text, some with lists of fractions."""
    if not isinstance(value, str):
        return value
    inner = value.strip("[]")
    parts = [float(a) / float(b or 1) for a, _, b in (part.partition("/") for part in inner.split(","))]
    return parts if value.startswith("[") else parts[0]


def radius(light, kelvin):
    return math.sqrt(light) * (SOLAR_TEMPERATURE / kelvin) ** 2


def dwarf_radius(mass):
    """Hurley et al. 2000, equation 91."""
    ratio = (1.44 / mass) ** (2 / 3)
    return 0.0115 * math.sqrt(ratio - 1 / ratio)


def main():
    track = hurley()
    # age in years, light, radius, mass
    points = []
    add = lambda age, light, size, mass: points.append((age, light, size, mass))

    # The star is born in the middle of a falling cloud, and grows for as long as such stars are seen inside their clouds:
    # 0.16 and then 0.54 million years (Evans et al. 2009). At the end of the first time half of the mass is there (André
    # et al. 2000). It starts with 1.5 radii (Kunitomo et al. 2017), and models that grow at this pace have 2.5 to 4.9
    # radii in the end (Hosokawa & Omukai 2009; Kunitomo et al. 2017). The light in between is estimated.
    birth = -50 * MYR
    add(birth - CLOUD_FALLS, 0, FIRST_CORE, 1)
    add(birth - 1, 0, FIRST_CORE, 1)
    for age, light, size, mass in GROWING:
        add(birth + age * MYR, light, size, mass)

    # Before hydrogen burns: D'Antona & Mazzitelli 1994 at one million years, then light falls as t^(-2/3), as for
    # any star that shrinks at a steady temperature (Hayashi 1961).
    for age in np.geomspace(1, 12, 8):
        light = 2.0 * age ** (-2 / 3)
        add(birth + age * MYR, light, radius(light, 4440), 1)

    rows = [row.split() for row in MAIN_SEQUENCE.replace("\n", ";").split(";") if row.strip()]
    for age, size, light in rows:
        add(float(age) * GYR, float(light), float(size), 1)
    # Schröder & Smith 2008, table 1.
    add(10.0 * GYR, 1.84, 1.37, 1)
    # Sackmann, Boothroyd & Kraemer 1993, as quoted by Pogge 2006.
    add(10.9 * GYR, 2.21, 1.575, 1)

    # Red giant: the track by the time that is left until the tip.
    giant = track["kstar"] == 3
    left = track["age"][giant].max() - track["age"][giant]
    light, size, mass = (track[name][giant] for name in ("lum", "rad", "mass"))
    base = TIP - 11.6 * GYR
    at = lambda values, when: float(np.exp(np.interp(-when, -left, np.log(values))))
    print(f"track {base / MYR:.0f} Myr before the tip: light {at(light, base):.2f}, radius {at(size, base):.2f}")
    start = (radius_light := 2.3**2 * (4902 / SOLAR_TEMPERATURE) ** 4, 2.3)
    print(f"model of the Sun: light {radius_light:.2f}, radius 2.3")
    lost = 1 - mass.min()
    for when in np.append(np.geomspace(base, 0.01 * MYR, 60), 0):
        share = math.log(at(light, when) / at(light, base)) / math.log(light.max() / at(light, base))
        fit = lambda begin, end: math.exp((1 - share) * math.log(begin) + share * math.log(end))
        add(
            TIP - when,
            at(light, when) * fit(start[0] / at(light, base), 2730 / light.max()),
            at(size, when) * fit(start[1] / at(size, base), 256 / size.max()),
            1 - (1 - at(mass, when)) * 0.332 / lost,
        )

    # The core lights its helium, and the envelope settles within about a million years.
    for share in (0.02, 0.1, 0.3, 0.6):
        settled = 1 - math.exp(-share * 5)
        add(
            TIP + share * MYR,
            math.exp(math.log(2730) + settled * math.log(53.7 / 2730)),
            math.exp(math.log(256) + settled * math.log(11.2 / 256)),
            0.668,
        )

    # Helium in the core. Ends as in Sackmann et al. 1993, with the shape of the track in between.
    calm = track["kstar"] == 4
    begin, end = track["age"][calm][0], track["age"][calm][-1]
    envelope = lambda now: 0.546 + (0.668 - 0.546) * (now - 0.5138) / (track["mass"][calm][0] - 0.5138)
    for share in np.linspace(0, 1, 16):
        when = begin + share * (end - begin)
        read = lambda name: float(np.interp(when, track["age"][calm], track[name][calm]))
        course = lambda name, a, b: (
            a * (b / a) ** (math.log(read(name) / track[name][calm][0]) / math.log(track[name][calm][-1] / track[name][calm][0]))
        )
        add(TIP + MYR + share * (HELIUM - MYR), course("lum", 53.7, 110), course("rad", 11.2, 18), envelope(read("mass")))

    # Second climb, to where the pulses begin.
    climb = track["kstar"] == 5
    begin, end = track["age"][climb][0], track["age"][climb][-1]
    done = TIP + HELIUM
    pulsing = done + EARLY_AGB
    after = envelope(track["mass"][calm][-1])
    quiet = lambda light: 18 * (light / 110) ** (math.log(149 / 18) / math.log(2090 / 110))
    first = 1500
    for share in np.linspace(0, 1, 16)[1:]:
        when = begin + share * (end - begin)
        value = float(np.interp(when, track["age"][climb], track["lum"][climb]))
        rise = math.log(value / track["lum"][climb][0]) / math.log(track["lum"][climb][-1] / track["lum"][climb][0])
        level = 110 * (first / 110) ** rise
        add(done + share * EARLY_AGB, level, quiet(level), after + (0.55 - after) * share**4)

    # Pulses: a short flash, a dip, a slow recovery. The last one reaches 4170 times today's light and 179 radii
    # (Schröder & Smith 2008). The shape is a sketch.
    gap = PULSING / PULSES
    for pulse in range(PULSES):
        level = first + (2090 - first) * (pulse + 1) / PULSES
        peak = 2 * level
        begin = pulsing + pulse * gap
        mass = 0.55 - 0.004 * pulse / PULSES
        for share, value in ((0.02, 0.62 * level), (0.3, 0.75 * level), (0.7, 0.95 * level), (0.95, level)):
            add(begin + share * gap, value, quiet(value), mass)
        if pulse == PULSES - 1:
            add(begin + 0.98 * gap, 2090, 149, 0.546)
            add(begin + gap, 4170, 179, 0.544)
        else:
            add(begin + gap, peak, quiet(peak) * 179 / quiet(4170), mass)

    # The envelope is gone. The core shows, at first as bright as before.
    end = pulsing + PULSING
    level = 2090
    turn = 10**3.85
    for share in (0.15, 0.4, 0.7, 1):
        light = 4170 * (level / 4170) ** min(1, share * 2)
        add(end + share * TO_7000_K, light, radius(light, 3467 * (turn / 3467) ** (share**2)), 0.544 - 0.003 * share)
    hottest = 100_000
    for share in (0.2, 0.4, 0.6, 0.8, 0.9, 1):
        kelvin = turn * (hottest / turn) ** share
        # The light fades once the shell that burns hydrogen goes out, just before the greatest heat.
        light = level * (60 / level) ** max(0, (share - 0.8) / 0.2)
        add(end + TO_7000_K + share * TO_HOTTEST, light, radius(light, kelvin), FINAL_MASS)

    # White dwarf: only cooling is left.
    zero = end + TO_7000_K + TO_HOTTEST
    size = dwarf_radius(FINAL_MASS)
    for age in np.geomspace(0.1, 120, 9):
        light = 10 ** (1.2 - 3.2 * math.log(age / 0.1) / math.log(170 / 0.1))
        add(zero + age * MYR, light, size * (1 + 0.12 * math.exp(-age)), FINAL_MASS)
    for light, age in COOLING:
        add(zero + age * GYR, 10**light, size, FINAL_MASS)

    write(
        OUT,
        {
            "today": TODAY,
            "birth": birth,
            "steady": 0,
            "tip": TIP,
            "helium": TIP + MYR,
            "secondClimb": done,
            "pulses": pulsing,
            "bare": end,
            "dwarf": zero,
        },
        points,
    )


def write(path, moments, points, digits=None):
    """One line per point. `digits` is how finely ages are kept: whole years unless given."""
    ages = [point[0] for point in points]
    assert all(b > a for a, b in zip(ages, ages[1:])), "ages must rise"
    rows = ",\n".join(
        f"    {json.dumps([round(age, digits), *(float(f'{value:.5g}') for value in rest)])}" for age, *rest in points
    )
    head = "".join(f'  "{name}": {round(value, digits)},\n' for name, value in moments.items())
    path.write_text(f'{{\n{head}  "track": [\n{rows}\n  ]\n}}\n')
    print(f"{path.name}: {len(points)} points, {len(path.read_text())} bytes")


if __name__ == "__main__":
    sys.exit(main())
