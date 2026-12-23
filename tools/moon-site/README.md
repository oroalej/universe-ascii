# Ground at the south pole of the Moon

Two scripts work out the hills around the place where the first Starship lands, and the light on them at that moment:

- `node tools/moon-site/heights.mjs <folder>` asks the app for the directions of the Sun and the Earth on 2028-09-11 at
  06:00 UTC and for the heights, and writes both to a folder. The model of the ground is `src/core/missions/southPole.ts`,
  which also lists its sources and says what is made up. It takes about a minute.
- `python3 tools/moon-site/build_site.py <folder>` works out the sunlight with all shadows, and the faint light that other
  slopes and the Earth send into the shade. It needs `numpy`, `scipy` and `pillow`, and about six minutes on four cores.

Both write rings around the landing place. From ring to ring the distance grows by the same share, so that the ground is
stored more finely the closer it is: 0.8 m apart at 0.1 km and 1.6 km apart at 200 km.

| File in `public/data/moon` | What it holds                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| `south-pole.bin`           | Heights of 330 rings with 768 points each, and the light in the shade there, packed with `gzip` |
| `south-pole.webp`          | Sunlight on 1024 rings with 1024 points each, from the middle at the bottom to the edge         |

Heights are stored as the difference from what the neighbours suggest, in steps of 0.012% of the distance. The light is stored
as an eye sees it, to the power 1 / 2.2.

- **Sunlight**: from each point a ray goes towards the Sun over the round Moon. How far the hills rise above it says how
  much of the disc of the Sun is hidden, which makes the edges of the shadows soft.
- **Light in the shade**: from each point, 48 directions show which sunlit slopes are in view, and how large. They throw
  12% of the light back, the geometric albedo of the Moon ([NASA Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html)).
  The light of the Earth is 30 times as strong here as it really is, or nothing of it could be seen.

Run both again after a change of the model or of the landing place, and commit the two files.
