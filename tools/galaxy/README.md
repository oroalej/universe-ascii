# Milky Way

`build_gravity.py` writes `src/core/galaxy/gravity.json`: the circular speed and the potential in the plane of the
Galaxy, from the densities in table 1 of Khalil et al. 2025 ([arXiv 2411.12800](https://arxiv.org/abs/2411.12800)). It
needs numpy and takes half a minute.

```sh
python tools/galaxy/build_gravity.py
```

The other lists in `src/core/galaxy` were typed in from published tables and have no script:

| File                    | Rows | Columns                                                                                                                                       | From                                                                                                                                                              |
| ----------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `starForming.json`      | 198  | galactic longitude and latitude [degrees], parallax [mas]                                                                                     | Reid et al. 2019, table 1, [arXiv 1910.03357](https://arxiv.org/abs/1910.03357)                                                                                   |
| `globularClusters.json` | 166  | name, right ascension, declination [degrees], distance [kpc], speed away from us [km/s], motion across the sky to the east and north [mas/yr] | [Orbits table](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/orbits.html) of H. Baumgardt's database, December 2026                                       |
| `sagittariusA.ts`       | 39   | orbits: size, eccentricity, three angles, year of closest pass                                                                                | GRAVITY Collaboration 2022, [arXiv 2112.07478](https://arxiv.org/abs/2112.07478), and Gillessen et al. 2017, [arXiv 1611.09144](https://arxiv.org/abs/1611.09144) |
