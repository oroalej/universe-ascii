# The Earth of the past

Turns published reconstructions into the 237 maps in `public/data/earth`, and into `src/core/earth/tracks.json` (where
places of today were) and `src/core/earth/climate.json` (mean temperatures).

## Files to fetch

All of them are under CC BY 4.0. Unpack each into its folder.

| Folder     | File                                                                                    | From                                                              |
| ---------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `dem6/`    | `Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip`, 207 MB                      | [Scotese & Wright 2018](https://zenodo.org/records/5460860)       |
| `atlas/`   | `Scotese_PaleoAtlas_v3.zip`, 58 MB: painted maps and the PALEOMAP plate model           | the same                                                          |
| `temps/`   | `gmst_scotese02a_v21321_nc.zip`, 22 MB                                                  | [Scotese et al. 2021](https://zenodo.org/records/5718392)         |
| `cao/`     | `1.8Ga_model_GSF.zip`, 21 MB: plate model of 1.8 billion years                          | [Cao et al. 2024](https://zenodo.org/records/13628813)            |
| `climate/` | `High_Resolution_Climate_Simulation_Dataset_540_Myr.nc`, 754 MB: rain and warmth        | [Li et al. 2022](https://doi.org/10.6084/m9.figshare.19920662.v1) |
| `in/ice/`  | `global_grid/reconstruction_1_degree.nc` out of `Gowan_ice_reconstruction.zip` (3.5 GB) | [PaleoMIST 1.0](https://doi.org/10.1594/PANGAEA.905800)           |

```sh
pip install numpy scipy pillow netCDF4 pygplates
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python tools/earth/build_maps.py <folder>
npm run format
```

It takes about 20 minutes on four cores. pyGPlates is under the GPL. It only runs here, and nothing of it is part of the app.

## A map

One grey picture each. From top to bottom: heights at 1440 x 720; five fields of 288 x 144 side by side; the size of the
rivers at 720 x 360, with two more fields of 288 x 144 at its right.

| Field             | From                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| Height            | PaleoDEM, or the plate model with heights of our own before 690 million years ago                            |
| Warmth            | Li et al. 2022, mean of the year as if at the height of the sea: the app takes 6 degrees off for every km    |
| Moisture          | Rain against what a place needs not to be dry, by the rule of Köppen (Peel et al. 2007)                      |
| Ice               | On land the white ground on the painted maps of the PaleoAtlas, on the sea the share of the year with ice    |
| Motion, two parts | The plate model: how far the ground moves until the next map. Between plates it is stretched smoothly        |
| Rivers            | Computed here, see below                                                                                     |
| Warmest month     | Li et al. 2022                                                                                               |
| Rain              | Li et al. 2022. Before 540 million years ago estimated: winds pick up water over the sea and lose it on land |

The app moves two maps along this motion and blends them, so that continents drift instead of fading
(`src/render/shaders/earth.ts`).

`land.py` makes the smooth maps finer. Ridges and hills come from noise that is stronger where the ground is high, and bays
move coasts by up to 1.5 degrees. Both stick to their plates, and the bays fade out over the last 20 million years. Then
every hollow is filled to its outlet (Barnes et al. 2014), rain runs down the steepest way, and what evaporates is taken
off (Budyko 1974). `ice-ages.webp` holds 33 maps of the thickness of the ice, from 80,000 years ago to today, and below them
the lakes that the ice dams up.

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
- **Climate:** one simulation every 10 million years, carried by the plates and blended in between. The model tends to give
  the tropics two belts of rain. Its carbon dioxide was set so that the mean temperature fits, so it is no proof of either.
- **Rivers of today** end in the right places. The Amazon carries 6,357 km³ a year here, measured are about 6,600. Most
  others come out too large, the Ob by several times.
