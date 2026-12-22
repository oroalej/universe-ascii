# Spacecraft orbits

Turns positions from JPL Horizons into mean orbital elements for the SGP4 model, which the app evaluates by itself.

- `horizons-samples.json`: five states of each spacecraft over two days, relative to the centre of the Earth.
- `fit-elements.mjs`: fits elements to them, prints the largest error, and writes
  `src/core/ephemeris/spacecraft/elements.json`. With `--fetch` it first downloads states for today from Horizons.

Orbits near the Earth age within weeks. To bring them up to date, run

```sh
node tools/spacecraft/fit-elements.mjs --fetch
```

and then replace the states in `tests/fixtures/horizons-spacecraft.json` with new ones, a week before and after.

To add a spacecraft, find its number in [Horizons](https://ssd.jpl.nasa.gov/horizons/), add it to
`horizons-samples.json` with an empty `rows` list, run the command above, and describe it in
`src/core/bodies/catalog/spacecraft.ts`.
