# universe-ascii

The solar system in ASCII, computed from public astronomical data and drawn in real time in the
browser. There is no backend: the build is a folder of static files.

- 51 bodies: the Sun, 8 planets, dwarf planets, 24 moons, asteroids and comets, plus 7,074 real asteroid orbits
- Any moment from 1800 to 2200, from real time up to years per second, forwards or backwards
- Real eclipses, ring shadows, lunar phases, day and night, axial tilt and comet tails
- The curved paths of everything that moves: planets, moons, asteroids and comets coil around the moving
  Sun, the Sun loops around the centre of mass, and the whole system circles the Galaxy
- Works on phones, and a link reproduces the exact view

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # development server
npm test         # physics and data checks
npm run build    # static site in dist/
```

To publish on GitHub Pages, open Settings, Pages and set the source to "GitHub Actions". Every push to
`main` then deploys. Any other static host works too, because the build uses relative URLs.

## Stack

| Part         | Choice                              | Why                                                    |
| ------------ | ----------------------------------- | ------------------------------------------------------ |
| UI           | React 19, TypeScript, Zustand       | Components, strict types, a small settings store       |
| 3D           | three.js through @react-three/fiber | WebGL with a React scene graph                         |
| ASCII        | Own shader pipeline                 | Picks each glyph by its shape, not only its brightness |
| Build, tests | Vite, Vitest, ESLint, Prettier      |                                                        |

## How it works

```
src/core     Physics and data. Plain TypeScript, no React or three.js (ESLint enforces this).
src/app      Simulation: clock, camera, trails, moments, share links.
src/render   ASCII pipeline and shaders.
src/scene    React Three Fiber components.
src/ui       Panels, labels, time bar, input.
src/state    View settings.
tools        Offline scripts that build public/data.
```

1. `EphemerisStore` loads the 25-year chunk of JPL data for the current date and evaluates its Chebyshev polynomials.
2. `SolarSystem` adds the moons and turns the result into positions in kilometres (ICRF axes).
3. `Simulation` subtracts the camera position in double precision, so the view stays stable at any scale.
4. The scene renders with 3x5 samples per character cell. A shader compares the light pattern in
   each cell with the ink of all 95 printable characters, and draws the closest one with a glow.
   Each pixel of a character takes the colour of the scene behind it, so one character can hold several
   colours. "Stronger colours" in the View panel spreads faint colour differences, as NASA's
   enhanced-colour pictures do. Switch it off for calmer colours.

To add a body, add an entry to `src/core/bodies/catalog` and a source for its position: a row in
`tools/ephemeris/small_bodies.json`, or a satellite model in `src/core/ephemeris/satellites`.

### Paths through space

The Motion panel (or the `M` key) follows a body's path. The Sun covers 246 km/s through the Galaxy and
Earth only 30 km/s around the Sun, so at real length the coils are stretched until they look straight.
The app therefore shortens the way forward, says by how much, and keeps the orbits themselves to scale.
"Real length" turns that off. Two of these views rest on more than an ephemeris:

- **The Sun, up close** shows its path around the centre of mass of the solar system, straight from DE440.
- **The Sun around the Galaxy** integrates its path back 280 million years in a smooth, symmetric model of
  the Galaxy's gravity (`src/core/physics/galacticOrbit.ts`). It is a calculation, not a record, and it
  leaves out the pull of the spiral arms and the bar. The spiral arms are a sketch
  (`src/core/galaxy/milkyWay.ts`): measured on our side, a guess on the far side.

## Accuracy

Differences from JPL's own values, measured when the data was built. The tests keep a sample of them fixed.

| Body                                 | Source                       | Largest difference                                 |
| ------------------------------------ | ---------------------------- | -------------------------------------------------- |
| Sun, Moon, planets                   | JPL DE440, refitted          | 0.32 km from DE440                                 |
| Moons other than ours                | Published theories and fits  | 0.4% of the orbit radius, checked 1950 to 2050     |
| Main-belt and trans-Neptunian bodies | DE441 and n-body integration | under 300 km                                       |
| Halley, Hale-Bopp, Apophis, Eros     | N-body integration           | 51 km                                              |
| Encke                                | N-body integration           | about 1,600 km                                     |
| 67P/Churyumov-Gerasimenko            | N-body integration           | 25 km in 2015, up to 270,000 km near 1984 and 2050 |

Known limits:

- Apophis is only shown for 1950 to 2060, Encke and 67P for 1980 to 2060. Their orbits are not predictable enough outside that.
- Moons outside 1950 to 2050 are extrapolated and unchecked.
- Asteroids in the background cloud follow fixed ellipses, without planetary pulls.
- Brightness is compressed so that Neptune is visible next to the Sun. Bodies too small to see are drawn larger, and the Info panel says by how much; close up, every size is true.

## Data and credits

Sources and licences are in [public/credits.html](public/credits.html), which the app links to. The data
pipelines are described in [tools/ephemeris](tools/ephemeris/README.md) and [tools/assets](tools/assets/README.md).
