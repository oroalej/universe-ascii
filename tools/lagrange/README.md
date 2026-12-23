# Trojans

`build_trojans.py` writes `public/data/trojans`: the orbits of 551 asteroids that share the orbit of Mars, Jupiter, Saturn,
Uranus or Neptune, every five years from 1800 to 2200.

- **Jupiter:** the Trojans in `public/data/asteroids`, which are the brightest ones.
- **The others:** `trojans.json`, from the JPL Small-Body Database, retrieved on 23 December 2026.

All are followed through the pull of the Sun, the planets and the Moon with [ASSIST](https://github.com/matthewholman/assist).
One fixed ellipse for each would not do: the swarms of Jupiter
would dissolve within a century.

```sh
python tools/lagrange/build_trojans.py   # with the Python of ../ephemeris
```

Trojans with a card of their own come from [tools/ephemeris](../ephemeris/README.md), like the other small bodies.
`tests/lagrange.test.ts` compares the paths with JPL Horizons.
