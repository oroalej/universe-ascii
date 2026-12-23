# Radiation belts

`build_earth.py` writes `public/data/radiation`: the usual belts of the Earth, from two models by NASA.

| Part        | What                                                        | Model                     |
| ----------- | ----------------------------------------------------------- | ------------------------- |
| `protons`   | Protons above 10 MeV, by distance and magnetic latitude     | AP-8, Sawyer & Vette 1976 |
| `electrons` | Electrons above 1 MeV, by distance and magnetic latitude    | AE-8, Vette 1991          |
| `anomaly`   | Protons above 10 MeV over the map, 500 km up, on 1 Jul 2025 | AP-8, for a quiet Sun     |

```sh
pip install aep8==1.1.2
python tools/radiation/build_earth.py
```

`aep8` (BSD-3-Clause) contains the models as NASA published them, through the IRBEM library. Only the results are in this
repository. A byte is the logarithm of the flux in steps of 1/32 of a factor of ten, per cm² and second. The first two parts
are the mean of a quiet and an active Sun.

The models never change with time. How storms move the electrons is worked out in the app
(`src/core/physics/radialDiffusion.ts`). The belts of the other planets are typed in from papers
(`src/core/physics/radiationBelts.ts`).
