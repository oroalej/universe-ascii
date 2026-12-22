# Magnetic fields

`build_models.py` writes `src/core/physics/magneticModels.json`: the measured magnetic fields of six planets, as
Schmidt semi-normalised coefficients in nT.

| Planet  | Model                                 | Degree | From                                        |
| ------- | ------------------------------------- | ------ | ------------------------------------------- |
| Mercury | Anderson et al. 2012, JGR 117, E00L12 | 4      | typed in from the paper                     |
| Earth   | IGRF-14, and gufm1 before 1900        | 8      | the file of the PyPI package `aacgmv2`, MIT |
| Jupiter | JRM33, Connerney et al. 2022          | 10     | the published table, `jupiter_jrm33.dat`    |
| Saturn  | Cassini 11+, Cao et al. 2020          | 14     | typed in from the paper                     |
| Uranus  | Q3, Connerney et al. 1987             | 3      | typed in from the paper                     |
| Neptune | O8, Connerney et al. 1991             | 3      | typed in from the paper                     |

```sh
pip install aacgmv2==2.7.1
pip download planetmagfields==1.9.1 --no-deps --no-binary :all:   # for the table of JRM33
python tools/magnetism/build_models.py <aacgmv2>/magmodel_1590-2025.txt <planetmagfields>/data/jupiter_jrm33.dat
```

`planetMagFields` is GPL software. Only the published numbers of JRM33 are read from it; none of its code is used
here. NASA's Planetary Data System has the same table.

The Earth has one set of coefficients every 25 years from 1800 to 2025, and the app draws a straight line between
them. The Sun has no file: `src/core/physics/solarField.ts` makes its field from the measured strength at the poles.
