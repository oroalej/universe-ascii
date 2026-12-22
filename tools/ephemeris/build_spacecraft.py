"""Build trajectories for telescopes and probes that leave the neighbourhood of the Earth.

JPL Horizons gives a state every few weeks (see ../spacecraft/states). Between two states the craft
coasts: ASSIST integrates it through the gravity of the Sun, planets and Moon plus sunlight, and the
start velocity is adjusted by a few cm/s until the path ends exactly on the next state. That small
adjustment stands for the thruster firings, which nobody publishes in detail.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import assist
import numpy as np
import rebound

from common import J2000, de440, fit_adaptive, read_manifest, sb441, update_manifest, write_pack

AU_KM = 149597870.7
KM_S = 86400 / AU_KM
STATES = Path(__file__).resolve().parents[1] / "spacecraft" / "states"
TOLERANCE_KM = 1.0
# Sunlight pushes a craft away from the Sun. Fitted only where the states are close enough to show it.
SUNLIGHT = {"jwst", "roman", "euclid", "gaia", "kepler", "spitzer", "soho", "herschel", "planck", "tess"}
STEP = 1e-7  # au/day, about 0.2 m/s: the offset used for the numerical derivative


class Coast:
    """The path between two known states."""

    def __init__(self, ephem, first, last):
        self.ephem, self.t0, self.t1 = ephem, first[0], last[0]
        self.p, self.v = first[1:4], first[4:7]
        self.target = last[1:4]
        self.kick = np.zeros(3)

    def _run(self, times, offsets, a1):
        sim = rebound.Simulation()
        for offset in offsets:
            v = self.v + self.kick + offset
            sim.add(x=self.p[0], y=self.p[1], z=self.p[2], vx=v[0], vy=v[1], vz=v[2])
        sim.t = self.t0
        # The Earth's oblateness terms are noisy at this precision and would shrink the step without need.
        sim.ri_ias15.epsilon = 1e-6
        sim.ri_ias15.min_dt = 1e-4
        extras = assist.Extras(sim, self.ephem)
        if a1:
            extras.particle_params = np.array([a1, 0.0, 0.0] * len(offsets))
        out = np.empty((len(times), len(offsets), 3))
        for i, t in enumerate(times):
            extras.integrate_or_interpolate(t)
            out[i] = [(q.x, q.y, q.z) for q in sim.particles]
        return out

    def solve(self, a1):
        """Find the start velocity that ends on the next state. Returns the change in au/day."""
        self.kick = np.zeros(3)
        offsets = np.vstack([np.zeros(3), STEP * np.eye(3)])
        for _ in range(5):
            end = self._run([self.t1], offsets, a1)[0]
            miss = self.target - end[0]
            self.kick = self.kick + np.linalg.solve((end[1:] - end[0]).T / STEP, miss)
            if np.abs(miss).max() * AU_KM < 0.05:
                break
        return self.kick

    def positions(self, times, a1):
        return self._run(times, np.zeros((1, 3)), a1)[:, 0].T * AU_KM


def load_states(craft, ephem):
    """Rows of (day, x, y, z, vx, vy, vz), barycentric, in days from the kernel reference and au.

    A line may name a planet in its last column: that state is counted from the planet. Horizons itself
    places Voyager 2 up to 14,000 km apart from Neptune when both are asked for from the barycentre.
    """
    rows = []
    for line in (STATES / f"{craft}.csv").read_text().splitlines():
        cells = line.split(",")
        row = np.array(cells[:7], dtype=float)
        row[0] -= ephem.jd_ref
        row[1:4] /= AU_KM
        row[4:7] *= KM_S
        if len(cells) > 7:
            p = ephem.get_particle(cells[7], row[0])
            row[1:] += (p.x, p.y, p.z, p.vx, p.vy, p.vz)
        rows.append(row)
    return np.array(rows)


def sunlight(coasts):
    """The radiation term A1 (au/day^2 at 1 au) that leaves the smallest velocity corrections."""
    trial = 1e-9
    base = np.array([c.solve(0.0) for c in coasts])
    change = np.array([c.solve(trial) for c in coasts]) - base
    a1 = 0.0
    for _ in range(4):
        # Coasts with an engine burn in them stand out. They say nothing about sunlight.
        left = np.linalg.norm(base + change * a1 / trial, axis=1)
        calm = left <= 3 * np.median(left)
        a1 = -(base[calm] * change[calm]).sum() / (change[calm] ** 2).sum() * trial
    return max(0.0, float(a1))


def path(craft, skip=()):
    """The solved coasts of one craft, leaving out the states with the given row numbers."""
    ephem = assist.Ephem(de440(), sb441())
    rows = load_states(craft, ephem)
    kept = [row for i, row in enumerate(rows) if i not in skip]
    coasts = [Coast(ephem, a, b) for a, b in zip(kept, kept[1:])]
    a1 = sunlight(coasts) if craft in SUNLIGHT else 0.0
    kicks = np.array([np.linalg.norm(c.solve(a1)) for c in coasts]) / KM_S * 1000
    return ephem, rows, coasts, a1, kicks


def build(craft):
    ephem, _, coasts, a1, kicks = path(craft)
    shift = J2000 - ephem.jd_ref
    breaks, blocks, worst = [], [], 0.0
    for coast in coasts:
        start, end = coast.t0 - shift, coast.t1 - shift

        def sample(times, coast=coast):
            return coast.positions(np.asarray(times) + shift, a1)

        # Each coast gets its own segments, so that the small velocity steps fall on their edges.
        edges, coefficients, error = fit_adaptive(sample, start, end, end - start, 14, TOLERANCE_KM)
        breaks += list(edges[:-1])
        blocks.append(coefficients)
        worst = max(worst, error)
    breaks = np.array([*breaks, coasts[-1].t1 - shift])
    coefficients = np.concatenate(blocks)
    entry = write_pack(f"{craft}.bin", [(craft, "ssb", breaks, coefficients)])
    print(
        f"{craft}: {len(coasts)} coasts, corrections median {np.median(kicks):.2f} m/s, largest {kicks.max():.2f} m/s, "
        f"A1 {a1:.2e}, {len(breaks) - 1} segments, {(breaks.size + coefficients.size) * 8 // 1024} KB, fit {worst:.2f} km",
        flush=True,
    )
    return entry | {"source": f"JPL Horizons, {len(coasts) + 1} states, joined with ASSIST"}


def check(craft):
    """Leave out every second state and measure how far the path misses it: a pessimistic test."""
    ephem, rows, *_ = path(craft)
    skip = set(range(1, len(rows) - 1, 2))
    _, _, coasts, a1, _ = path(craft, skip)
    misses = []
    for i in sorted(skip):
        coast = next(c for c in coasts if c.t0 <= rows[i][0] <= c.t1)
        misses.append((np.linalg.norm(coast.positions([rows[i][0]], a1)[:, 0] - rows[i][1:4] * AU_KM), rows[i][0] + ephem.jd_ref))
    worst = max(misses)
    return f"{craft}: without half of the states, median miss {np.median([m[0] for m in misses]):.0f} km, worst {worst[0]:.0f} km at JD {worst[1]}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="*", help="rebuild just these craft")
    parser.add_argument("--check", action="store_true", help="measure the error instead of building")
    args = parser.parse_args()
    everything = sorted(f.stem for f in STATES.glob("*.csv"))
    selected = args.only or everything
    with ProcessPoolExecutor(max_workers=4) as pool:
        if args.check:
            for line in pool.map(check, selected):
                print(line, flush=True)
            return
        entries = {e["tracks"][0]["id"]: e for e in read_manifest().get("spacecraft", [])}
        for craft, entry in zip(selected, pool.map(build, selected)):
            entries[craft] = entry
    update_manifest("spacecraft", [entries[i] for i in everything if i in entries])


if __name__ == "__main__":
    main()
