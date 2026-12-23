# Ephemeris pipeline

Offline scripts that turn public JPL data into the small binary files the browser loads. You only
need to run them to change the time span, the accuracy or the list of small bodies. The generated files in
`public/data/ephemeris` are committed.

```sh
python3 -m venv tools/.venv && . tools/.venv/bin/activate
pip install -r tools/ephemeris/requirements.txt
python tools/ephemeris/build_planets.py       # JPL DE440 -> 25-year Chebyshev chunks
python tools/ephemeris/build_small_bodies.py  # ASSIST integration -> one file per body
python tools/ephemeris/build_spacecraft.py    # states from Horizons -> one file per probe
```

| Output                                   | Input                                                 | Method                                                                                                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sun, Moon, planet barycentres, 1800-2200 | `de440.bsp` (PyPI `naif-de440`)                       | Chebyshev refit, checked to 0.5 km                                                                                                                                                         |
| Ceres, Vesta, Pallas, Hygiea, Psyche     | `sb441-n16.bsp` (PyPI `jpl-small-bodies-de441-n16`)   | Chebyshev refit, checked to 1 km                                                                                                                                                           |
| Other dwarf planets, asteroids, comets   | JPL SBDB elements in `small_bodies.json`              | N-body integration with [ASSIST](https://github.com/matthewholman/assist) (Sun, planets, Moon, 16 asteroids, relativity, J2, non-gravitational forces), then a 1 km Chebyshev fit          |
| Visitors from other stars                | JPL SBDB elements in `small_bodies.json`              | The same for hyperbolas. The push of the gas of Borisov and 3I/ATLAS peaks before or after perihelion, which ASSIST does not have: `Delayed` adds it, in the form of Yeomans & Chodas 1989 |
| Telescopes and probes                    | States from JPL Horizons in `tools/spacecraft/states` | N-body integration with ASSIST from each state to the next. The start speed is adjusted by a little, in place of engine burns, so that the path ends on the next state                     |

## File format

Each `.bin` holds little-endian float64 values. `manifest.json` lists the tracks in each file:
`offset` (in doubles), `segments` (S) and `terms` (N). A track is `S + 1` breakpoints in TDB days since J2000,
followed by `S * 3 * N` Chebyshev coefficients (x, y, z per segment) in km, ICRF axes.
