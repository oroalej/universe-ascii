# Asset pipeline

Offline scripts for everything in `public/data` except the ephemeris. The outputs are committed.

- `build_textures.py <stellarium-textures-dir> <three-globe-img-dir>`: shrinks the surface maps. The ASCII grid has far fewer
  cells than a map has pixels, so 512x256 is plenty.
- `build_stars.py <d3-celestial-data-dir>`: packs naked-eye stars and constellation lines.
- `build_asteroids.py <kstars-asteroids.dat>`: packs real orbits from a JPL Small-Body Database export.

Where each input comes from, and its licence, is listed in [`public/credits.html`](../../public/credits.html).
