# The Milky Way meets Andromeda

Works out two possible futures of the Milky Way and the Andromeda Galaxy, and what the stars do when the two merge.
It writes `src/core/galaxy/meeting.json` (the paths) and `public/data/meeting/stars.bin` (the stars).

```sh
mkdir work && cd work
gcc -O2 -fopenmp -o orbits ../tools/meeting/orbits.c -lm
gcc -O3 -march=native -ffast-math -fopenmp -o nbody ../tools/meeting/nbody.c -lm
./orbits 2 10000 merge.txt                             # the future in which they merge
./orbits 0 10000 /dev/null miss.txt                    # the one in which they miss
python ../tools/meeting/start.py 3000 merge.txt start.bin 1 # needs numpy
./nbody start.bin full.bin 3000 8000 25 1              # over an hour on four cores; full.bin.save lets it go on
cd .. && python tools/meeting/build_meeting.py work
npm run format
```

A last number of 0.3 for `start.py` and `build_meeting.py` makes a quick try with fewer particles.

## Paths

`orbits.c` is the model of Sawala et al. 2025 (arXiv 2408.00064, Nature Astronomy): four galaxies that pull on each other as
balls 20 kpc wide, slowed down inside each other's dark halo (Chandrasekhar 1943). Two galaxies count as merged when their
middles are within 20 kpc.

| Measured values                                           | Study, chance of a merger | Here  | Study, middle time | Here  |
| --------------------------------------------------------- | ------------------------- | ----- | ------------------ | ----- |
| 0: Sawala et al. 2025                                     | 54%                       | 55.9% | 7.6 billion years  | 7.7   |
| 1: Wu et al. 2026, arXiv 2603.22863                       | 90%                       | 93%   | 6.5                | 6.5   |
| 2: Wu, Zhang & Huang 2026, arXiv 2612.10982, not reviewed | 94.3%                     | 96%   | 5.1                | 5.0   |
| 3: Gaia Collaboration 2026, arXiv 2612.04025              | not given                 | 0%    |                    | never |

- The merger uses the middle values of set 2. The miss is the future of set 0, out of those without a merger, that is closest
  to their average: 287 kpc apart 6.56 billion years from now.
- The growth of the universe is left out, as in the study.
- Häkkinen et al. 2026 (arXiv 2612.24092, only the abstract was read) find that models like this one give about the right
  odds on average, but depend much on how dense the halos are, and that full simulations of the universe give more mergers.

## The past

The story of how we move through space needs the way of the same four galaxies until today.

```sh
./orbits 2 past past.txt
cd .. && python tools/meeting/build_past.py work/past.txt # writes src/core/galaxy/past.json
npm run format
```

Going back, the Large Magellanic Cloud is inside the halo of the Milky Way most of the time. So only the part of a halo that is
closer to its middle pulls, as in Vasiliev et al. 2021 (arXiv 2009.10726, MNRAS 501, 2279). The friction is the one that Correa
Magnus & Vasiliev 2022 (arXiv 2110.00018) compared with full simulations. The Milky Way is denser in the middle than in the
future runs, 3.9 × 10¹¹ Suns inside 50 kpc, because that paper measured 4.5 ± 0.4 × 10¹¹. The speed of the Sun is that of
`src/core/physics/solarMotion.ts`. An own simulation with particles for both halos has the Large Magellanic Cloud 103 to 105 kpc
away 450 million years ago, and this model 106.

| What                                                     | Published                                                                         | Here                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------- |
| Closest that the Large Magellanic Cloud came             | about 45 kpc, 50 million years ago (Garavito-Camargo et al. 2019, 1902.05089)     | 47 kpc, 50 million        |
| Speed that it gave the Milky Way in half a billion years | about 50 km/s to the south (Vasiliev et al. 2021), 75 at most (Gómez et al. 2015) | 47 km/s, nearly all south |

## Stars

`start.py` builds both galaxies 3 billion years from now, when they are still far apart. By then the Milky Way has swallowed
the Large Magellanic Cloud, whose mass counts as part of its halo. The Triangulum Galaxy stays far away and is left out here.

| Part           | Milky Way                                                | Andromeda                                                    |
| -------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| Stars          | 5 × 10¹⁰ Suns, 30% in the middle                         | 1.1 × 10¹¹ Suns, 35% in the middle                           |
| Disc           | scale length 2.6 kpc                                     | 5.3 kpc                                                      |
| After          | Bland-Hawthorn & Gerhard 2016, arXiv 1602.07702          | Tamm et al. 2012, 1208.5712; Courteau et al. 2011, 1106.3564 |
| Speed at 8 kpc | 217 km/s                                                 | 258 km/s                                                     |
| Halo           | NFW with the mass and density of the set of values above | the same                                                     |
| Spin           | towards the galactic south pole                          | van der Marel et al. 2012, arXiv 1205.6865                   |

`nbody.c` lets 622,000 particles pull on each other with a tree code (Barnes & Hut 1986), in steps of a million years and with
a softening length of 0.35 kpc. Without gas, the energy of the whole keeps to within 0.25%.

## Gas

| Part                 | Milky Way                                                     | Andromeda                                                                     |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Gas with helium      | 1.22 × 10¹⁰ Suns                                              | 1.05 × 10¹⁰ Suns: 7.33 × 10⁹ of atoms, 3.6 × 10⁸ of molecules, and 36% on top |
| Thickest             | 5 kpc from the middle                                         | 10 kpc, the ring of Andromeda                                                 |
| After                | McMillan 2017, arXiv 1608.00971 (both parts with one profile) | Braun et al. 2009, 0901.4154; Nieten et al. 2006, astro-ph/0512563            |
| Stars born each year | 1.65 ± 0.19 Suns measured (Licquia & Newman 2015, 1407.1078)  | 0.4 to 1 Suns measured (Yin et al. 2009, 0906.4821)                           |

- The gas is made of particles that feel pressure and shocks (SPH; Monaghan 1992, Springel 2010). Its warmth stands for how fast
  clouds move about, 12 km/s, and more where it is dense.
- Gas denser than 0.1 atoms per cm³ turns into stars, faster where it is denser (Schmidt 1959, Kennicutt 1998). `USED_UP` is
  set so that both galaxies begin with about the rates measured today.
- It begins with as much gas as there is today. Nobody knows how much is left in 4 billion years: Cox & Loeb 2008 (arXiv
  0705.1170) expect most of it to be used up, but galaxies also gain fresh gas.
- Left out: exploding stars, winds from the black holes, and the thin hot gas around the galaxies.

`build_meeting.py` keeps 31,380 stars and 12,200 pieces of gas in 113 frames. Each frame is stored as the difference from
where the last one leads, which makes the file about half as large. Stars like the Sun are those 7.8 to 8.6 kpc out, on orbits as even as its own.

## Checks

| What                                       | Published                               | Here |
| ------------------------------------------ | --------------------------------------- | ---- |
| Stars like the Sun that end up further out | about 85%, van der Marel et al. 2012    | 77%  |
| Stars like the Sun beyond 50 kpc           | about 10%, the same                     | 2%   |
| Speed towards us today                     | 109 ± 4 km/s, van der Marel et al. 2012 | 115  |

`tests/meeting.test.ts` keeps them fixed. JPL Horizons does not cover galaxies.
