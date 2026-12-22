"""Build src/core/gravity/firstWave.json: how the two black holes of GW150914 fell together.

Model: SEOBNRv4, Bohe et al. 2017, Phys. Rev. D 95, 044028, which is fitted to solutions of
Einstein's equations on supercomputers. LALSuite computes it. Masses and spin: GWTC-1, Phys. Rev. X
9, 031040, table III.

Lengths and times are in G M / c^2 and G M / c^3 for the mass M of both holes together, and the time is
zero when the wave is strongest.

Usage: python build_first_wave.py
"""

import json
from pathlib import Path

import lal
import lalsimulation
import numpy as np

OUT = Path(__file__).parents[2] / "src/core/gravity/firstWave.json"
MASSES = 35.6, 30.6
# The part of the spins along the axis of the orbit, averaged over both holes.
SPIN = -0.01
MODEL = 4  # SEOBNRv4
FIRST, LAST = -1700, 140
START_HZ = 11.0
STEP_SECONDS = 1 / 32768


def solve():
    """Times, distances and angles of the orbit, and the strongest part of the wave (l = m = 2)."""
    heavy, light = (mass * lal.MSUN_SI for mass in MASSES)
    empty = lal.CreateREAL8Vector(10)
    empty.data = np.zeros(10)
    far = 1e6 * lal.PC_SI
    *_, modes, orbit, end = lalsimulation.SimIMRSpinAlignedEOBModes(
        STEP_SECONDS, heavy, light, START_HZ, far, SPIN, SPIN, MODEL,
        0, 0, 0, 0, 0, 0, 0, 0, 1, 1, empty, 0, None, None,
    )  # fmt: skip
    while (modes.l, modes.m) != (2, 2):
        modes = modes.next
    total = sum(MASSES)
    wave = modes.mode.data.data * far / (total * lal.MRSUN_SI)
    wave_times = np.arange(len(wave)) * STEP_SECONDS / (total * lal.MTSUN_SI)
    coarse, fine = (part.data.reshape(5, -1)[:3] for part in (orbit, end))
    path = np.concatenate([coarse[:, coarse[0] < fine[0, 0]], fine], axis=1)
    return path, wave_times, wave


def settle(times, distances, angles, wave_times, amplitude, phase, grid):
    """Lets the two halves melt into one, at the pace at which the wave dies away.

    The model follows two points only until they are one hole. What is left of the distance after that
    stands for the bulge of the new hole, which turns with the wave.
    """
    last = times[-1]
    ringing = (wave_times > last + 15) & (wave_times < last + 60)
    decay = -np.polyfit(wave_times[ringing], np.log(amplitude[ringing]), 1)[0]
    print(f"Hole forms at {last:.1f}, distance {distances[-1]:.2f}; ringing fades in {1 / decay:.2f}")
    turn = np.interp(grid, wave_times, phase) / 2
    turn += angles[-1] - np.interp(last, wave_times, phase) / 2
    after = grid > last
    distance = np.interp(grid, times, distances)
    distance[after] = distances[-1] * np.exp(-(grid[after] - last) * decay)
    angle = np.where(after, turn, np.interp(grid, times, angles))
    return distance, angle


def main():
    (times, distances, angles), wave_times, wave = solve()
    amplitude = np.abs(wave)
    peak = wave_times[amplitude.argmax()]
    times, wave_times = times - peak, wave_times - peak
    # The pattern in the plane of the orbit is amplitude * cos(2 * longitude - phase).
    phase = -np.unwrap(np.angle(wave))
    # Once the wave has faded, only the noise of the computation is left of its phase.
    gone = (wave_times > 0) & (amplitude < 1e-3 * amplitude.max())
    pace = np.polyfit(wave_times[(wave_times > 40) & ~gone], phase[(wave_times > 40) & ~gone], 1)[0]
    phase[gone] = phase[~gone][-1] + pace * (wave_times[gone] - wave_times[~gone][-1])
    grid = np.arange(FIRST, LAST + 1.0)
    distance, angle = settle(times, distances, angles, wave_times, amplitude, phase, grid)
    turns = 2 * np.pi * np.floor(angle[0] / (2 * np.pi))
    angle -= turns
    phase = np.interp(grid, wave_times, phase)
    phase -= 4 * np.pi * np.round((phase[0] - 2 * angle[0]) / (4 * np.pi))
    print("Wave ahead of twice the orbit at the start:", phase[0] - 2 * angle[0])

    columns = {
        "distance": distance,
        "angle": angle,
        "amplitude": np.interp(grid, wave_times, amplitude),
        "phase": phase,
    }
    data = {"first": FIRST, **{name: np.round(row, 4).tolist() for name, row in columns.items()}}
    OUT.write_text(json.dumps(data) + "\n")


if __name__ == "__main__":
    main()
