# The Earth of the past

Turns published reconstructions into the 237 pictures in `public/data/earth`, and into `src/core/earth/tracks.json` (where
places of today were) and `src/core/earth/climate.json` (mean temperatures).

## Files to fetch

All of them are under CC BY 4.0. Unpack each into its folder.

| Folder    | File                                                                                    | From                                                        |
| --------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `dem6/`   | `Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip`, 207 MB                      | [Scotese & Wright 2018](https://zenodo.org/records/5460860) |
| `atlas/`  | `Scotese_PaleoAtlas_v3.zip`, 58 MB: painted maps and the PALEOMAP plate model           | the same                                                    |
| `temps/`  | `gmst_scotese02a_v21321_nc.zip`, 22 MB                                                  | [Scotese et al. 2021](https://zenodo.org/records/5718392)   |
| `cao/`    | `1.8Ga_model_GSF.zip`, 21 MB: plate model of 1.8 billion years                          | [Cao et al. 2024](https://zenodo.org/records/13628813)      |
| `in/ice/` | `global_grid/reconstruction_1_degree.nc` out of `Gowan_ice_reconstruction.zip` (3.5 GB) | [PaleoMIST 1.0](https://doi.org/10.1594/PANGAEA.905800)     |

```sh
pip install numpy scipy pillow netCDF4 pygplates
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python tools/earth/build_maps.py <folder>
npm run format
```

It takes about five minutes on four cores. pyGPlates is under the GPL. It only runs here, and nothing of it is part of the app.

## A map

One grey picture each: heights at 1440 x 720 on top, and below them five fields of 288 x 144 side by side.

| Field             | From                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Height            | PaleoDEM, or the plate model with heights of our own before 690 million years ago                          |
| Temperature       | Scotese et al. 2021. By latitude and height only, before 540 million years ago                             |
| Rain              | Estimated here: winds pick up water over the sea and lose it over land and mountains, less so in warm ages |
| Ice               | White ground on the painted maps of the PaleoAtlas                                                         |
| Motion, two parts | The plate model: how far the ground moves until the next map. Between plates it is stretched smoothly      |

The app moves two maps along this motion and blends them, so that continents drift instead of fading
(`src/render/shaders/earth.ts`).

`ice-ages.webp` holds 33 maps of the thickness of the ice, from 80,000 years ago to today.

`wave.bin` holds the hours until the wave of the great impact arrives, as half floats, for every half degree from the south
pole on. It is the fastest way over water from the crater, at the speed of long waves, the root of g times the depth, on the
map of 65 million years ago. The first 220 km take ten minutes, as in Range et al. 2022. Land holds the hour of the closest
coast. `src/core/earth/wave.json` says where the crest is closest to the middle of the view, for its name.

## Choices

- **540 million years ago to today:** 109 maps of PaleoDEM. The painted atlas has two more, for 600 and 690 million years.
  Their colours were turned into rough heights, and the plates carry them to the ages in between.
- **690 million to 1.8 billion years ago:** the outlines of the continents of Cao et al. Bays, mountains and heights come
  from noise that sticks to its plate.
- **The join** lies at 690 million years, below the ice of the first snowball. Nobody knows longitudes for that time, so the
  older model is turned around the axis until most continents stay where they are.
- **Left out:** the temperature map of 65 and the painted ice of 1 and 66 million years. They show the winter after the impact and
  an ice age, which the story draws itself.
- **West Antarctica** 90 million years ago comes out at 79 degrees south. Klages et al. 2020 give 82.
- **Rain** was tuned by eye until today's deserts and forests came out roughly right, warm ages had forests near the poles
  (Klages et al. 2020), and the middle of Pangaea was dry. India comes out too dry for today, where the app shows a satellite map instead.
