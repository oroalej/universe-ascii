"""Shared helpers: locate the JPL kernels, fit Chebyshev tracks, write packs."""

import importlib.util
import json
import os
from pathlib import Path

import numpy as np
from numpy.polynomial import chebyshev

J2000 = 2451545.0
OUTPUT = Path(__file__).resolve().parents[2] / "public" / "data" / "ephemeris"
MANIFEST = OUTPUT / "manifest.json"


def kernel(package: str, filename: str) -> str:
    """Path of a kernel shipped in a PyPI package, or in $EPHEMERIS_KERNELS if that is set."""
    override = os.environ.get("EPHEMERIS_KERNELS")
    if override:
        return str(next(Path(override).rglob(filename)))
    spec = importlib.util.find_spec(package)
    if spec is None or spec.origin is None:
        raise SystemExit(f"Install {package} (see requirements.txt)")
    return str(Path(spec.origin).parent / filename)


def de440() -> str:
    return kernel("naif_de440", "de440.bsp")


def sb441() -> str:
    return kernel("jpl_small_bodies_de441_n16", "sb441-n16.bsp")


def year_to_tdb(year: float) -> float:
    """TDB days since J2000 of 1 January, 00:00, for a Gregorian year."""
    y = int(year) - 1
    ordinal = 365 * y + y // 4 - y // 100 + y // 400 + 1
    return ordinal + 1721424.5 - J2000


def fit_uniform(sample, start, end, length, terms):
    """Fit equal segments. `sample(t)` maps an array of TDB days to km positions shaped (3, n)."""
    count = max(1, int(np.ceil((end - start) / length - 1e-9)))
    breaks = np.linspace(start, end, count + 1)
    return breaks, _fit_segments(sample, breaks[:-1], breaks[1:], terms)


def _fit_segments(sample, lo, hi, terms):
    nodes = np.cos(np.pi * (np.arange(terms) + 0.5) / terms)[::-1]
    t = (lo[:, None] + (nodes + 1) / 2 * (hi - lo)[:, None])
    order = np.argsort(t.ravel())
    values = np.empty((3, t.size))
    values[:, order] = sample(t.ravel()[order])
    values = values.reshape(3, len(lo), terms)
    basis = chebyshev.chebvander(nodes, terms - 1)
    inverse = np.linalg.inv(basis)
    return np.einsum("kn,dsn->sdk", inverse, values)


def max_errors(sample, breaks, coefficients):
    return _segment_errors(sample, breaks[:-1], breaks[1:], coefficients)


def _segment_errors(sample, lo, hi, coefficients, probes=9):
    """Largest position error in km for each segment, measured between the fit nodes."""
    x = np.linspace(-0.999, 0.999, probes)
    t = lo[:, None] + (x + 1) / 2 * (hi - lo)[:, None]
    truth = sample(t.ravel()).reshape(3, len(lo), probes)
    basis = chebyshev.chebvander(x, coefficients.shape[2] - 1)
    fitted = np.einsum("nk,sdk->dsn", basis, coefficients)
    return np.sqrt(((fitted - truth) ** 2).sum(axis=0)).max(axis=1)


def fit_adaptive(sample, start, end, length, terms, tolerance_km, max_passes=16):
    """Like fit_uniform, but halves every segment whose error exceeds the tolerance."""
    count = max(1, int(np.ceil((end - start) / length - 1e-9)))
    edges = np.linspace(start, end, count + 1)
    lo, hi = edges[:-1], edges[1:]
    done, worst = [], 0.0
    for _ in range(max_passes):
        coefficients = _fit_segments(sample, lo, hi, terms)
        errors = _segment_errors(sample, lo, hi, coefficients)
        good = errors <= tolerance_km
        done += zip(lo[good], hi[good], coefficients[good])
        worst = max(worst, float(errors[good].max(initial=0)))
        if good.all():
            done.sort(key=lambda segment: segment[0])
            breaks = np.array([segment[0] for segment in done] + [end])
            return breaks, np.array([segment[2] for segment in done]), worst
        lo, hi = lo[~good], hi[~good]
        middle = (lo + hi) / 2
        lo, hi = np.sort(np.concatenate([lo, middle])), np.sort(np.concatenate([middle, hi]))
    raise RuntimeError(f"No convergence: {errors.max():.2f} km left")


def write_pack(name, tracks):
    """`tracks` is a list of (id, centre, breaks, coefficients). Returns the manifest entry."""
    blocks, entries, offset = [], [], 0
    for track_id, centre, breaks, coefficients in tracks:
        data = np.concatenate([breaks, coefficients.ravel()]).astype("<f8")
        entries.append(
            {
                "id": track_id,
                "center": centre,
                "offset": offset,
                "segments": len(breaks) - 1,
                "terms": coefficients.shape[2],
            }
        )
        blocks.append(data)
        offset += data.size
    OUTPUT.mkdir(parents=True, exist_ok=True)
    np.concatenate(blocks).tofile(OUTPUT / name)
    start = min(float(b[0]) for _, _, b, _ in tracks)
    end = max(float(b[-1]) for _, _, b, _ in tracks)
    return {"file": name, "start": start, "end": end, "tracks": entries}


def read_manifest():
    return json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"version": 1}


def update_manifest(section, value):
    manifest = read_manifest()
    manifest[section] = value
    MANIFEST.write_text(json.dumps(manifest, indent=1) + "\n")


def update_section(section, key, value):
    """Replaces one entry, by its `id`, and keeps the order of the others."""
    entries = {entry["id"]: entry for entry in read_manifest().get(section, [])}
    entries[key] = value
    update_manifest(section, list(entries.values()))
