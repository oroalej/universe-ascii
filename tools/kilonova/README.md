# Two neutron stars that collide

`crash.cpp` computes the crash of GW170817 as pieces of gas (smoothed particle hydrodynamics), and `pack.cpp` turns it
into the film that the app shows: `public/data/kilonova/crash.bin` and `src/core/kilonova/film.json`.

```sh
cd tools/kilonova
g++ -O3 -march=native -ffast-math -fopenmp -o crash crash.cpp
g++ -O3 -march=native -fopenmp -o pack pack.cpp
mkdir moments
# pieces, both masses, first distance, speed of light, end, time between two moments, folder
./crash 20000 1.0696 0.9304 3.2 2.43 160 0.4 moments
# radius of a star in km, mean mass in Suns, folder, film, table
./pack 11.9 1.365 moments crash.film ../../src/core/kilonova/film.json
gzip -9nc crash.film > ../../public/data/kilonova/crash.bin
```

The crash takes about an hour on four cores. With 3,000 pieces it takes two minutes and looks almost the same from afar.
Its units are the gravitational constant, the mean mass of both stars and their radius.

## What it takes into account

- **Masses** of 1.46 and 1.27 Suns (GWTC-1) and a radius of 11.9 km for both (Abbott et al. 2018).
- **Matter** whose pressure grows fourfold when it gets twice as dense, and that heats up in shocks. A star of such matter has the same radius
  whatever its mass. Before the crash the stars do not spin.
- **Gravity** after Newton, from all pieces on all others.
- **Waves** carry energy away, as from two points (Peters 1964), until the stars touch. This is how Rosswog et al. 1999 did it.

## What it leaves out

- Einstein's gravity. The stars merge at a wider distance than they should, and the waves reach a lower pitch: compare
  `tests/fixtures/kilonova.json`.
- Neutrinos, magnetic fields and the energy of new atoms. They drive most of the wind from the disc, so far less matter
  escapes here than was seen in the light.
- The collapse to a black hole. The app draws that on top.

Heat comes from the energy that shocks left in the matter, shared by neutrons and light. Below a density of about
10⁸ g/cm³ the pieces are too few to say much.

## The film

A grid around the axis: 96 directions, 48 rings up to 450 km and 12 layers above the plane; both halves are averaged. Each
cell has a byte for density (10⁸ to 3 × 10¹⁵ g/cm³) and one for heat (10⁹ to 10¹² K), in even steps of the logarithm.
Between two moments, the app turns every ring as far as its gas went, and only then blends. `film.json` has these turns,
and for each moment: milliseconds after the strongest wave, distance and direction of the two stars, strength of the waves,
the highest density and heat, and at the top how much matter escapes and how much stays around.
