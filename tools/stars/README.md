# Nearby stars

`build_stars.py` writes `src/core/stars/stars.json`, the stars near the Sun and their planets, and
`public/data/sky/star-distances.bin`, the distance in light-years of each star in `stars.bin` (0 where none is known).

```sh
python3 tools/stars/build_stars.py <ExoCat votable> <hoshi-stars stars.js> <d3-celestial data folder>
```

It needs only the standard library, and three things that are not kept here:

- `EXOSIMS/StarCatalog/mission_exocat_2019.08.22_11.37.24.votable` from the PyPI package `EXOSIMS` 3.6.6: ExoCat-1,
  Turnbull 2015, [arXiv 1510.01731](https://arxiv.org/abs/1510.01731).
- `dist/data/stars.js` from the npm package `@johnmorrisdotca/hoshi-stars` 1.3.0: the Bright Star Catalogue with the
  parallaxes of van Altena et al. 1995. It is read as text and never run.
- `data` from the npm package `d3-celestial` 0.7.35, for the borders of the constellations.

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
a least mass, `u` for an upper limit, `r` for a mass estimated from the size, `M` for a mass, `T` for a planet that passes in front of its star, and `C` for one whose existence is
disputed. `method` is `R` for the speed of the star, `T` for a transit, `I` for a picture, `A` for the sway of the star on
the sky, and `V` for the timing of other planets. `where` is the telescope as the archive names it.

`rv` is the speed away from us in km/s. In `hosts.psv` it is only filled in for stars that have none in the census.
There, `age` is in billions of years, `rotation` in days, and `metals` the iron compared with the Sun as a power of ten.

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
- Sirius and Procyon have the speed of the pair (Bond et al. 2017 and 2015). The census has that of the bright star at one
  moment. Like the others, it is not corrected for the gravity of the star, which would make it -8.47 km/s for Sirius.
- Capella has its type from the Bright Star Catalogue: ExoCat gives that of a faint companion.
- A few numbers are not from the tables above: the speeds, ages and Henry Draper numbers of the seven bright stars at the
  top of the script, the speed of Pollux, and the speed and spin of TRAPPIST-1 (the archive's spin is an old value) are from
  their pages in Wikipedia, and the speed of Luhman 16 is from Kniazev et al. 2013.
- Two speeds in the census are left out, because their errors are larger than 30 km/s: 2MASS J1416+1348 and
  2MASS J1515+4847. The archive has other signs or digits than the census for GJ 581 and GJ 1061; the census is used.
- The two wide pairs that share a distance also share one motion through space (`with`).
- Other members of a system within the census are only counted.

Horizons has no stars, so `tests/fixtures/stars.json` holds other published measurements to check against.
