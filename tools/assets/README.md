# Asset pipeline

Offline scripts for everything in `public/data` except the ephemeris. The outputs are committed.

- `build_textures.py <stellarium-textures-dir> <three-globe-img-dir> <solar-system-scope-dir> <wakusei-textures-dir> <chikyu-textures-dir> <astraeus-textures-dir>`:
  shrinks the surface maps. Bodies with a good public map get up to 2048x1024, and the ones with relief data also
  get a normal map. The rest stay at 512x256. The third and fourth folder come from the Ubuntu package `qt3d5-examples`
  and the npm package `@johnmorrisdotca/wakusei-planets`. Do not use the maps in that npm package whose gaps were
  painted by an image model (Io, Europa, Ganymede, Callisto, Titan, Ceres, Pluto, Charon, Phoebe, Uranus's moons).
  The city lights come from the npm package `@johnmorrisdotca/chikyu-earth` (NASA Black Marble 2016): red holds the
  lights, green their glow. Io, Europa, Titan and Pluto come from the npm package `astraeus-data` 0.15.1, which ships the
  USGS and NASA mosaics as published, gaps included, and records where each one came from. The script turns three of
  them half a turn, colours the grey ones and paints what was never photographed in one plain colour.
- `build_shapes.py <CG_SPC_SHAP5_006K_CART.WRL>`: packs the measured shape of comet 67P, with the height of the horizon
  around every point for the shadows. The input is in ESA's archive under
  [SPC_LAM_PSI/SHAP5](http://comsim.esac.esa.int/rossim/SHAPE_MODEL_DRAFTS/RO-C-MULTI-5-67P-SHAPE-V3.0/DATA/TRIPLATE/SPC_LAM_PSI/SHAP5/).
- `build_visitor_shapes.py`: draws a lumpy ground for ’Oumuamua, Borisov and 3I/ATLAS. Only their widths are published;
  the bumps and pits are made up, from fixed seeds.
- `build_apophis.py <shape.txt>`: packs the shape of Apophis, model 6 of its tumbling bodies in the
  [DAMIT](https://astro.troja.mff.cuni.cz/projects/damit/) database (CC BY 4.0), scaled to its measured size.
- `build_stars.py <d3-celestial-data-dir>`: packs naked-eye stars and constellation lines.
- `build_asteroids.py <kstars-asteroids.dat>`: packs real orbits from a JPL Small-Body Database export.

Where each input comes from, and its licence, is listed in [`public/credits.html`](../../public/credits.html).
