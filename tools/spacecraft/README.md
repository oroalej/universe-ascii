# Spacecraft orbits

Turns positions from JPL Horizons into mean orbital elements for the SGP4 model, which the app evaluates by itself.

- `horizons-samples.json`: five states of each satellite over two days, relative to the centre of the Earth.
- `fit-elements.mjs`: fits elements to them, prints the largest error, and writes
  `src/core/ephemeris/spacecraft/elements.json`. With `--fetch` it first downloads states for today from Horizons.

Orbits near the Earth age within weeks. To bring them up to date, run

```sh
node tools/spacecraft/fit-elements.mjs --fetch
```

and then replace the states in `tests/fixtures/horizons-spacecraft.json` with new ones, a week before and after.

To add a spacecraft, find its number in [Horizons](https://ssd.jpl.nasa.gov/horizons/), add it to
`horizons-samples.json` with an empty `rows` list, run the command above, and describe it in
`src/core/bodies/catalog/satellites.ts`.

## Telescopes and probes further out

SGP4 only works close to the Earth. Everything else has a file in `states` with positions and speeds from Horizons,
one line per date: `JD (TDB), x, y, z, vx, vy, vz` in km and km/s on ICRF axes. They count from the centre of mass of
the solar system (`500@0`), unless the line ends with the name of a planet. Use a planet close to a flyby, because
Horizons takes some spacecraft files from older solutions, with the planet itself thousands of km elsewhere.

[build_spacecraft.py](../ephemeris/README.md) joins them into a path. Positions that were left out on purpose are in
`tests/fixtures/horizons-probes.json`. After adding states, choose new ones between them.

The forecasts for SOHO and TESS end in January 2027, and those for Webb in May 2027. To go on, add newer states.
