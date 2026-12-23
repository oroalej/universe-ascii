# Story of the Moon

Three parts: the collision that the Moon probably came from, its distance and the length of the day ever since, and
where and when lava flowed on it.

```sh
cd tools/moon
g++ -O3 -march=native -mprefer-vector-width=512 -ffast-math -fopenmp -o /tmp/impact impact.cpp
g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/gather gather.cpp
mkdir -p /tmp/collision /tmp/debris
/tmp/impact 80000 0.887 0.133 0.73 1.0 16.8 /tmp/collision
OMP_NUM_THREADS=1 /tmp/gather /tmp/collision/136.bin 120 /tmp/debris
pip install numpy scipy pillow
python pack.py /tmp/collision /tmp/debris
python build_past.py
npm run format
```

On four cores the collision takes about an hour with 80,000 pieces and two minutes with 8,000. The rest takes a few
minutes. The number of threads changes the last digits, and with them where single clumps end up and how large the Moon
gets. The debris was followed from eight moments between 15.2 and 19.3 hours. The largest moon then had 0.32 to 0.95
Moons, and the app shows the one closest to ours.

## The collision

`impact.cpp`: smoothed particle hydrodynamics (Monaghan 1992; Springel & Hernquist 2002) with gravity from a tree. Rock is
basalt and the cores are iron, with the equation of state of Tillotson 1962.

| Number                         | Value                | From                                               |
| ------------------------------ | -------------------- | -------------------------------------------------- |
| Masses, Earths                 | 0.887 and 0.133      | Kegerreis et al. 2022, ApJL 937, L40               |
| Share of iron                  | 30%                  | The same                                           |
| Warmth of the surface before   | 2000 K               | The same                                           |
| How far off the middle it hits | 0.73 of a full graze | Canup 2004, Icarus 168, 433: 0.67 to 0.76          |
| Speed at contact               | 1.0 × escape speed   | The same: 1.0 to 1.1                               |
| Rock and iron under pressure   | constants of basalt  | Reinhardt & Stadel 2017, MNRAS 467, 4252, table A1 |

Simplified: no melting curve and no true vapour, no strength of the rock, planets that do not turn before the collision.
Thin vapour gets a limit to how far it reaches (`WIDEST`), or one step would take minutes. Finer computations, from
about three million pieces on, can end differently: with a Moon that forms whole within hours (Kegerreis et al. 2022).

## The debris

`gather.cpp`: what is left in orbit, as about 1,800 solid balls that pull on each other, bump and stick as in Kokubo,
Ida & Makino 2000. Two balls stick if the tide of the Earth lets them (Canup & Esposito 1995). Hot vapour would slow this
down to about 100 years (Salmon & Canup 2012), which is not computed.

`pack.py` thins both out for the app: `public/data/moon/birth.bin` holds every piece that leaves the Earth, the shape and
warmth of the Earth's surface, and the balls. `src/core/moon/birth.json` holds what the texts say about them.

## Distance and day

`src/core/moon/drift.json` is a thinned copy of AstroGeo22 (Farhat et al. 2022, A&A 665, L1). To make it again, download
the table from the AstroGeo pages of IMCCE and run `python build_drift.py <file>`.

## Lava

`build_past.py` finds the dark seas on `moon.webp` and gives each point an age between the oldest and youngest lava that
Hiesinger et al. 2011 (GSA Special Paper 477) measured in that sea. The order within a sea is an example.
