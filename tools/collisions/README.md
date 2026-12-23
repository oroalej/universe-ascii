# Two collisions that people watched

Data for "A comet hits Jupiter" (Shoemaker-Levy 9, 1994) and "DART hits an asteroid" (2022). Each script writes into
`public/data/collisions`, and `fragments.py` also into `src/core/collisions/comet.json`.

```sh
cd tools/collisions
pip install numpy scipy jplephem naif_de440
python fragments.py
python dart.py
python asteroids.py
g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/breakup breakup.cpp
mkdir -p /tmp/broken && /tmp/breakup 7600 1.5 0.55 93655 0 1.8 /tmp/broken
python pack_breakup.py /tmp/broken
npm run format
```

The first three take seconds to a minute, the break-up about a quarter of an hour on three cores.

## Ways of the comet and of the spacecraft

`horizons.json` and `dart_horizons.json` hold places and speeds from JPL Horizons, and say what they are relative to. The
queries were `EPHEM_TYPE=VECTORS&REF_PLANE=FRAME&CSV_FORMAT=YES` with a list of dates in `TLIST` instead of a start, an end
and a step, because long addresses are refused.
Between those dates everything falls around Jupiter or the Sun, with the pull of the planets from JPL DE440. The scripts
print how far off they arrive at the next date.

- **Shoemaker-Levy 9:** Horizons and the accepted times of the impacts (Chodas & Yeomans 1996) differ by about a minute. From
  the last date on, the speed of each piece is corrected by up to 19 m/s so that it arrives at the published time and place.
- **DART and Hera:** what their engines changed is spread between two dates.
- **Hera:** after 1 November 2026 Horizons holds the planned way.

## The break-up

Grains that push and rub where they touch (Cundall & Strack 1979), pull on each other and are pulled by Jupiter.

| Number           | Value      | Why                                                                                 |
| ---------------- | ---------- | ----------------------------------------------------------------------------------- |
| Width            | 1.5 km     | Asphaug & Benz 1996, from the length of the train                                   |
| Density          | 0.55 g/cm³ | They found about 0.5 to 0.6. Movshovitz et al. 2012 found 0.3 to 0.4 for odd shapes |
| Closest distance | 93,655 km  | Horizons gives 94,140 km for piece G                                                |
| Spin             | none       | Assumed there, too                                                                  |
| Grains           | 7,407      | What is left of 7,600 in the shape of a comet. They are 39 to 118 m wide            |

It breaks into about 20 clumps, as in Asphaug & Benz 1996. The outer shape is made up.

## The asteroids

The shape models of the DART team lie at NASA's Planetary Data System, which refused the machine this was written on. So
`asteroids.py` draws both: with the measured axes (Daly et al. 2024, Richardson et al. 2024), the ridge of Didymos, and
boulders of the measured numbers and sizes (Pajola et al. 2024) at random places. Whoever gets hold of the real models
can write them in the same format: the script says how the file is built.
