# What tides tear apart

Two computations: a star that passes a black hole (AT2019qiz), and Phobos on its way down to Mars. `pack.py` turns what
they write into `public/data/tides/*.bin` and `src/core/tides/*.json`.

```sh
cd tools/tides
g++ -O3 -march=native -fopenmp -o /tmp/star star.cpp
g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/moon moon.cpp
/tmp/star 20000 800255 0.86 1.917 1.5 30 /tmp/star-run
/tmp/moon 5200 7330 22 3 /tmp/moon-run
pip install numpy
python pack.py star /tmp/star-run 12000
python pack.py moon /tmp/moon-run
npm run format
```

On four cores the star takes about three minutes and the moon eleven. The number of threads changes the last digits, and with them single grains.

## The star

Smoothed particle hydrodynamics (Monaghan 1992; Springel & Hernquist 2002) with gravity from a tree. Units: G, the mass
and the radius of the star are 1.

| Number                     | Value   | From                                                                                     |
| -------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| Mass of the hole, stars    | 800,255 | 10^5.89 Suns over 0.97 Suns, Nicholl et al. 2020, table 2                                |
| Radius of the star, Suns   | 0.859   | Tout et al. 1996, for that mass                                                          |
| Closest approach           | 0.86    | Nicholl et al. 2020: tidal radius over closest distance                                  |
| G M / c^2, radii of a star | 1.917   | The two masses above                                                                     |
| Polytropic index           | 1.5     | A star that boils all through. The outside of a star like this is closer to 3, see below |
| Pull of the hole           |         | Nelson & Papaloizou 2000: turns an orbit as Einstein's theory does, to first order       |

- It loses 89% of its mass. The formula of Guillochon & Ramirez-Ruiz 2013 for this index gives 76% at 0.86 and all of it
  at 0.9, so the result hangs on small differences: the extra pull of Einstein's theory, and the number of grains.
- 12,000 of the grains are kept, all with the same chance.
- After the last moment every grain is on its own. `src/core/tides/fall.ts` follows it on an ellipse or hyperbola that
  turns; the test compares that with small steps.

## The moon

Grains that push and rub where they touch (Cundall & Strack 1979), as in Agrusa & Michel 2026, whose numbers for Phobos
are used. All pull on each other and are pulled by Mars, with its flattening from JPL's MAR097.

| Number            | Value           | Why                                                                   |
| ----------------- | --------------- | --------------------------------------------------------------------- |
| Grains            | 4,905           | What is left of 5,200 after they settle in the shape of Phobos        |
| Radius of a grain | 0.33 to 0.98 km | As small as this number of them allows. Theirs were finer             |
| Start             | 7,330 km        | Outside the published limit                                           |
| Sinks per lap     | 22 km           | In reality about 16 cm a year. It stops once half of the moon is gone |
| Friction          | 0.65, 0.25      | Slopes of about 35 degrees, no glue                                   |

- Half of it is gone at 7,257 km, 2.137 radii of Mars. Agrusa & Michel found about 2.09 for a moon without glue.
- After the last moment each boulder follows its own ellipse, turned by the flattening of Mars. Bumps between boulders are
  left out from there on.
