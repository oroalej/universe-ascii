"""Refit JPL DE440 into 25-year chunks for the browser."""

import json
from pathlib import Path

import numpy as np
from jplephem.spk import SPK

from common import J2000, de440, fit_uniform, max_errors, update_manifest, write_pack, year_to_tdb

FIRST_YEAR, LAST_YEAR, YEARS_PER_CHUNK = 1800, 2200, 25
TOLERANCE_KM = 0.5

# id, NAIF target, segment length in days, Chebyshev terms. Lengths were chosen by scanning for the
# fewest coefficients that keep the error under TOLERANCE_KM.
BARYCENTRIC = [
    ("sun", 10, 128, 14),
    ("mercury", 1, 32, 20),
    ("venus", 2, 128, 15),
    ("earth-moon-barycenter", 3, 128, 14),
    ("mars-barycenter", 4, 256, 16),
    ("jupiter-barycenter", 5, 512, 12),
    ("saturn-barycenter", 6, 512, 10),
    ("uranus-barycenter", 7, 512, 8),
    ("neptune-barycenter", 8, 512, 8),
    ("pluto-barycenter", 9, 512, 8),
]
MOON = ("moon", 16, 15)


def main():
    kernel = SPK.open(de440())
    segments = {(s.center, s.target): s for s in kernel.segments}

    def barycentric(target):
        return lambda t: segments[0, target].compute(J2000, t)

    def moon(t):
        return segments[3, 301].compute(J2000, t) - segments[3, 399].compute(J2000, t)

    chunks, worst = [], {}
    for year in range(FIRST_YEAR, LAST_YEAR, YEARS_PER_CHUNK):
        start, end = year_to_tdb(year), year_to_tdb(year + YEARS_PER_CHUNK)
        tracks = []
        jobs = [(i, "ssb", barycentric(n), length, terms) for i, n, length, terms in BARYCENTRIC]
        jobs.append((MOON[0], "earth", moon, MOON[1], MOON[2]))
        for track_id, centre, sample, length, terms in jobs:
            breaks, coefficients = fit_uniform(sample, start, end, length, terms)
            error = max_errors(sample, breaks, coefficients).max()
            worst[track_id] = max(worst.get(track_id, 0), float(error))
            if error > TOLERANCE_KM:
                raise SystemExit(f"{track_id} {year}: {error:.3f} km exceeds {TOLERANCE_KM} km")
            tracks.append((track_id, centre, breaks, coefficients))
        chunks.append(write_pack(f"de440-{year}.bin", tracks))

    update_manifest("planets", {"source": "JPL DE440", "maxErrorKm": TOLERANCE_KM, "chunks": chunks})
    print({k: round(v, 3) for k, v in worst.items()})
    write_fixture(segments)


def write_fixture(segments):
    """Reference states straight from the kernel, used by tests/ephemeris.test.ts."""
    rng = np.random.default_rng(440)
    days = sorted(rng.uniform(year_to_tdb(1801), year_to_tdb(2199), 12).round(4).tolist())
    rows = []
    for t in days:
        for track_id, target, *_ in BARYCENTRIC:
            p, v = segments[0, target].compute_and_differentiate(J2000, t)
            rows.append([track_id, t, *p.tolist(), *(v / 86400).tolist()])
        pm, vm = segments[3, 301].compute_and_differentiate(J2000, t)
        pe, ve = segments[3, 399].compute_and_differentiate(J2000, t)
        rows.append(["moon", t, *(pm - pe).tolist(), *((vm - ve) / 86400).tolist()])
    path = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "de440-states.json"
    path.write_text(json.dumps({"source": "JPL DE440 kernel, km and km/s, ICRF", "rows": rows}))


if __name__ == "__main__":
    main()
