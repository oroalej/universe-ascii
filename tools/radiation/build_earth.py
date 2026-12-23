"""Writes public/data/radiation: the usual radiation belts of the Earth, from NASA's models AE-8 and AP-8.

    pip install aep8==1.1.2
    python tools/radiation/build_earth.py
"""

import json
from pathlib import Path

import numpy as np
from aep8 import model
from astropy import units as u
from astropy.coordinates import EarthLocation
from astropy.time import Time

OUT = Path(__file__).resolve().parents[2] / "public/data/radiation"
FLUX = 1 / (u.cm**2 * u.s)

# Distance from the magnetic axis at the equator, in Earth radii, and magnetic latitude, degrees.
SHELLS = np.linspace(1.0, 10.0, 128)
LATITUDES = np.linspace(0, 70, 48)
# The map 500 km up, where most satellites meet the inner belt.
HEIGHT_KM = 500
MAP_DATE = "2025-07-01"
LONGITUDES = np.arange(-180, 180, 2.0) + 1
MAP_LATITUDES = np.arange(-90, 90, 2.0) + 1

# A byte holds the logarithm of the flux in steps of 1/32 of a decade; 0 means less than 1 per cm2 and s.
STEPS_PER_DECADE = 32


def as_bytes(flux) -> np.ndarray:
    values = np.nan_to_num(np.asarray(flux.to_value(FLUX)), nan=0.0)
    logs = np.log10(np.maximum(values, 1.0))
    return np.clip(np.round(logs * STEPS_PER_DECADE), 0, 255).astype(np.uint8)


def section(particle: str, energy_mev: float) -> np.ndarray:
    """Flux on a cut through the belts: one row for each latitude. The mean of a calm and an active Sun."""
    shells, latitudes = np.meshgrid(SHELLS, np.radians(LATITUDES))
    # Along a line of a dipole.
    ratio = np.sqrt(4 - 3 * np.cos(latitudes) ** 2) / np.cos(latitudes) ** 6
    fluxes = [
        model(particle=particle, solar=solar).integral_flux_for_geomagnetic_coordinates(
            shells.ravel(), ratio.ravel(), energy_mev * u.MeV
        )
        for solar in ("min", "max")
    ]
    return as_bytes((fluxes[0] + fluxes[1]) / 2).reshape(shells.shape)


def anomaly() -> np.ndarray:
    """Protons above 10 MeV over the map, from south to north."""
    longitudes, latitudes = np.meshgrid(LONGITUDES, MAP_LATITUDES)
    places = EarthLocation.from_geodetic(
        longitudes.ravel() * u.deg, latitudes.ravel() * u.deg, HEIGHT_KM * u.km
    )
    flux = model(particle="p", solar="min").integral_flux(places, Time(MAP_DATE), 10 * u.MeV)
    return as_bytes(flux).reshape(longitudes.shape)


def main() -> None:
    parts = {"protons": section("p", 10), "electrons": section("e", 1), "anomaly": anomaly()}
    OUT.mkdir(parents=True, exist_ok=True)
    index = {
        "source": "NASA AE-8 (Vette 1991) and AP-8 (Sawyer & Vette 1976), through aep8 and IRBEM",
        "stepsPerDecade": STEPS_PER_DECADE,
        "shells": [float(SHELLS[0]), float(SHELLS[-1])],
        "latitudes": [float(LATITUDES[0]), float(LATITUDES[-1])],
        "anomaly": {"heightKm": HEIGHT_KM, "date": MAP_DATE},
        "parts": [],
    }
    offset = 0
    for name, values in parts.items():
        rows, columns = values.shape
        index["parts"].append({"name": name, "offset": offset, "columns": columns, "rows": rows})
        offset += values.size
        print(name, values.shape, "peak 10^%.2f" % (values.max() / STEPS_PER_DECADE))
    (OUT / "earth.json").write_text(json.dumps(index, indent=2) + "\n")
    (OUT / "earth.bin").write_bytes(b"".join(v.tobytes() for v in parts.values()))


if __name__ == "__main__":
    main()
