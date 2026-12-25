# Milky Way

`build_gravity.py` writes `src/core/galaxy/gravity.json`: the circular speed and the potential in the plane of the
Galaxy, from the densities in table 1 of Khalil et al. 2025 ([arXiv 2411.12800](https://arxiv.org/abs/2411.12800)). It
needs numpy and takes half a minute.

```sh
python tools/galaxy/build_gravity.py
```

`build_streams.py` writes `src/core/galaxy/starStreams.json` from the tracks of
[galstreams](https://github.com/cmateu/galstreams) 1.2.1 (Mateu 2023, BSD-3-Clause) and from `sagittarius_stream.json`.
Download the package from PyPI, unpack it, and give its folder. It is only read, not installed or run.

```sh
pip download galstreams==1.2.1 --no-deps --no-binary :all:
python tools/galaxy/build_streams.py galstreams-1.2.1/galstreams
```

`sagittarius_stream.json` holds places along the Sagittarius stream, in kpc on galactic axes, worked out from the distances of
its RR Lyrae stars in Hernitschek et al. 2017 ([arXiv 1710.09436](https://arxiv.org/abs/1710.09436)), tables 4 and 5, and
Ramos et al. 2020 ([arXiv 2002.11142](https://arxiv.org/abs/2002.11142)). Four streams have one distance in the package and
two in the script, from [arXiv 2604.10844](https://arxiv.org/abs/2604.10844) and Li et al. 2022
([arXiv 2110.06950](https://arxiv.org/abs/2110.06950)).

The other lists in `src/core/galaxy` were typed in from published tables and have no script:

| File                    | Rows | Columns                                                                                                                                                     | From                                                                                                                                                                     |
| ----------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `starForming.json`      | 199  | galactic longitude and latitude [degrees], parallax [mas]                                                                                                   | Reid et al. 2019, table 1, [arXiv 1910.03357](https://arxiv.org/abs/1910.03357)                                                                                          |
| `globularClusters.json` | 166  | name, right ascension, declination [degrees], distance [kpc], speed away from us [km/s], motion across the sky to the east and north [mas/yr]               | [Orbits table](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/orbits.html) of H. Baumgardt's database, December 2026                                              |
| `sagittariusA.ts`       | 39   | orbits: size, eccentricity, three angles, year of closest pass                                                                                              | GRAVITY Collaboration 2022, [arXiv 2112.07478](https://arxiv.org/abs/2112.07478), and Gillessen et al. 2017, [arXiv 1611.09144](https://arxiv.org/abs/1611.09144)        |
| `coreClouds.json`       | 29   | name, galactic longitude and latitude [degrees], how far behind the black hole [pc], mass [10,000 Suns], radius [pc]                                        | Walker et al. 2025, [arXiv 2410.17320](https://arxiv.org/abs/2410.17320), table 1, and Lipman et al. 2026, [arXiv 2603.23327](https://arxiv.org/abs/2603.23327), table 1 |
| `coreThreads.json`      | 59   | name, galactic longitude and latitude [degrees], length [pc], lean [degrees], number of threads, width of the group [pc]                                    | Yusef-Zadeh et al. 2022, MNRAS 515, 3059, table 1; Nord et al. 2004, AJ 128, 1646, table 7; Law et al. 2008, ApJS 177, 515                                               |
| `youngStars.json`       | 51   | 18 orbits: name, size [arcseconds], eccentricity, three angles [degrees], year of closest pass; 33 stars: name, arcseconds east and north of the black hole | von Fellenberg et al. 2022, table 4, [arXiv 2205.07595](https://arxiv.org/abs/2205.07595), and table 1 of [arXiv 2606.05521](https://arxiv.org/abs/2606.05521)           |
| `nearClouds.json`       | 95   | name, place on galactic axes from the Sun [pc]                                                                                                              | Zucker et al. 2020, A&A 633, A51, table A.1, [arXiv 2001.00591](https://arxiv.org/abs/2001.00591)                                                                        |
| `radcliffeWave.json`    | 26   | places along it on galactic axes from the Sun [pc]                                                                                                          | Worked out from the formula of Konietzka et al. 2024, extended data table 2, [arXiv 2402.12596](https://arxiv.org/abs/2402.12596)                                        |
