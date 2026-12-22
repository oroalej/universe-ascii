# Nearby stars

`build_stars.py` writes `src/core/stars/stars.json`, the stars near the Sun and their planets, and
`public/data/sky/star-distances.bin`, the distance in light-years of each star in `stars.bin` (0 where none is known).

```sh
python3 tools/stars/build_stars.py <ExoCat votable> <hoshi-stars stars.js>
```

It needs only the standard library, and two files that are not kept here:

- `EXOSIMS/StarCatalog/mission_exocat_2019.08.22_11.37.24.votable` from the PyPI package `EXOSIMS` 3.6.6: ExoCat-1,
  Turnbull 2015, [arXiv 1510.01731](https://arxiv.org/abs/1510.01731).
- `dist/data/stars.js` from the npm package `@johnmorrisdotca/hoshi-stars` 1.3.0: the Bright Star Catalogue with the
  parallaxes of van Altena et al. 1995. It is read as text and never run.

## Lists in this folder

| File                | Rows | What                                                      | From                                                                                                             |
| ------------------- | ---- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ten-parsec.psv`    | 338  | Stars and brown dwarfs within ten parsecs                 | Reylé et al. 2021, table `tenpc.main` of the [German Virtual Observatory](https://dc.g-vo.org/tenpc/q/cone/info) |
| `planets.psv`       | 237  | Planets                                                   | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), table `pscomppars`, December 2026          |
| `hosts.psv`         | 131  | Their stars; `nb` is the row in `ten-parsec.psv`          | The same                                                                                                         |
| `main-sequence.psv` | 36   | Temperature, light and absolute magnitude by type of star | Pecaut & Mamajek 2013, [arXiv 1307.2657](https://arxiv.org/abs/1307.2657)                                        |
| `double-stars.json` | 3    | Orbits of Alpha Centauri, Sirius and Procyon              | Papers named in the file                                                                                         |

The lists were read page by page from the public query pages, with only the columns that the app uses. In `planets.psv`
the letter before an epoch says what it marks: `c` a transit or conjunction, `p` the closest point to the star. The flags are `m` for
a least mass, `M` for a mass, `T` for a planet that passes in front of its star, and `C` for one whose existence is
disputed.

## Choices

- Sizes and temperatures of stars come from the archive for stars with planets, then from ExoCat, then from the type.
- Planets without a measured size have the archive's estimate from their mass. For HD 160691 and HD 40307, where it had
  none, the size is read off between other planets of the archive.
- The TRAPPIST-1 planets have the steady periods of Ducrot et al. 2020, because the archive pairs that paper's dates with
  periods that hold for one moment only.
- Where the period and the distance of a planet break Kepler's third law by more than 15%, because the archive took them
  from different papers, the distance is computed from the period.
- 55 Cancri B and Struve 2398 B are put at the distance of their partners. Their own parallaxes would set them apart.
- `rho1-cancri-b` is the star 55 Cancri B, because `55-cancri-b` is a planet.
- Capella has its type from the Bright Star Catalogue: ExoCat gives that of a faint companion.
- Other members of a system within the census are only counted.

Horizons has no stars, so `tests/fixtures/stars.json` holds other published measurements to check against.
