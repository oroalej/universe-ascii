"""Build src/core/galaxy/gravity.json: the smooth part of the Milky Way's gravity in its disc.

Densities: Khalil et al. 2025, arXiv 2411.12800, table 1, fitted to the motions of Gaia's stars. The
file holds the circular speed squared [(km/s)^2] and the potential [(km/s)^2] in the plane, for
distances from the centre in even steps.

Usage: python build_gravity.py
"""

import json
from pathlib import Path

import numpy as np

OUT = Path(__file__).parents[2] / "src/core/galaxy/gravity.json"
G = 4.30091e-6  # kpc (km/s)^2 per solar mass

FIRST, LAST, STEP = 4.0, 14.0, 0.25
# Surface density at the centre [solar masses per kpc^2], scale length and height [kpc].
DISCS = [(1.19e9, 2.4, 0.30), (0.07e9, 4.8, 0.13)]


def bulge(r):
    return 1.08e8 * (r / 8.16) ** -1.3 * (1 + r / 8.16) ** (1.3 - 2.9) * np.exp(-((r / 0.83) ** 2))


def halo(r):
    return 4.56e8 * np.exp(-((r / 0.65) ** 0.5))


HALO_FLATTENING = 0.8


def bessel1(x):
    t = (np.arange(400) + 0.5) * np.pi / 400
    return np.cos(t - np.outer(np.atleast_1d(x), np.sin(t))).mean(axis=1)


def middle(edges):
    return (edges[1:] + edges[:-1]) / 2, np.diff(edges)


def disc(radius):
    """Binney & Tremaine 2008, section 2.6, with the thickness of an exponential layer."""
    k, dk = middle(np.linspace(0, 30, 24001))
    waves = bessel1(k * radius)
    total = 0
    for surface, length, height in DISCS:
        share = (1 + (k * length) ** 2) ** -1.5 / (1 + k * height)
        total += 2 * np.pi * G * surface * length**2 * radius * np.sum(waves * k * share * dk)
    return total


def spheroid(density, flattening, radius):
    """Binney & Tremaine 2008, equation 2.132. The substitution takes away the infinite end."""
    e2 = 1 - flattening**2
    angle, step = middle(np.linspace(0, np.arcsin(np.sqrt(e2)) if e2 else 1, 20001))
    if e2:
        a = radius * np.sin(angle) / np.sqrt(e2)
        return 4 * np.pi * G * flattening * np.sum(density(a) * a**2 * step) / np.sqrt(e2)
    a = radius * angle
    return 4 * np.pi * G * np.sum(density(a) * a**2 * step * radius) / radius


def speed2(radius):
    return disc(radius) + spheroid(bulge, 1, radius) + spheroid(halo, HALO_FLATTENING, radius)


def main():
    radii = np.arange(FIRST, LAST + STEP / 2, STEP)
    squares = np.array([speed2(r) for r in radii])
    # The potential is zero far away: all mass is inside 200 kpc.
    far = np.geomspace(LAST, 400, 160)
    outer = np.array([speed2(r) for r in far])
    beyond = np.sum((outer[1:] / far[1:] + outer[:-1] / far[:-1]) / 2 * np.diff(far)) + outer[-1]
    slope = squares / radii
    inner = np.concatenate([[0], np.cumsum((slope[1:] + slope[:-1]) / 2 * STEP)])
    potential = inner - inner[-1] - beyond
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "first": FIRST,
                "step": STEP,
                "speedSquared": [round(float(v), 1) for v in squares],
                "potential": [round(float(v), 1) for v in potential],
            }
        )
        + "\n"
    )
    for r in (6, 8.25, 10, 14):
        i = int(round((r - FIRST) / STEP))
        print(r, "kpc:", round(float(np.sqrt(squares[i])), 1), "km/s", round(float(potential[i])))


if __name__ == "__main__":
    main()
