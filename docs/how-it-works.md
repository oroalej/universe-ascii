# How it works

The parts of the app, how it stays fast, and where new features go.

## From data to characters

```
src/core     Physics and data. Plain TypeScript, no React or three.js (ESLint enforces this).
src/app      Simulation: clock, camera, views, trails, moments, share links.
src/render   ASCII pipeline and shaders.
src/scene    Everything that is drawn, one class each, and its names.
src/ui       Menus, cards, labels, time bar, input.
src/state    View settings.
tools        Offline scripts that build public/data.
```

[How the code fits together](code.md) shows the classes to build on, for a new layer, name, view or clock.

1. `EphemerisStore` loads the 25-year chunk of JPL data for the current date and evaluates its Chebyshev polynomials.
2. `SolarSystem` adds the moons and turns the result into positions in kilometres (ICRF axes).
3. `Simulation` subtracts the camera position in double precision, so the view stays stable at any scale.
4. The scene renders with 3x5 samples per character cell. A shader compares the light pattern in
   each cell with the ink of all 95 printable characters, and draws the closest one with a glow.
   Each pixel of a character takes the colour of the scene behind it, so one character can hold several
   colours. "Stronger colours" under Display spreads faint colour differences, as NASA's
   enhanced-colour pictures do. Switch it off for calmer colours.

## Speed

- **The first picture** needs the program, one font and the planets of today, which `index.html` asks for together. Whatever
  lies further away joins the scene after it, one part per frame (`src/scene/OneByOne.tsx`). Libraries and tables are files of their own, which browsers keep
  between visits (`vercel.json`).
- **Heavy preparation** of nebulae, galaxies and noise runs on a second thread (`src/app/background.ts`), or in short
  slices where a page may not have one. The jobs are in `src/core/background`.
- **New shaders** take the graphics card up to a second. What needs one is left out of the picture until it is ready
  (`src/render/ShaderGate.ts`), so the camera never stops. After the first picture the rest are prepared ahead of time.
- **Satellites on old dates** would take SGP4 thousands of steps per frame, so those are kept
  (`src/core/ephemeris/spacecraft/ResonanceSteps.ts`).
- **Detail adapts.** Below 45 pictures a second, `src/app/Quality.ts` takes fewer steps through gas and dust, then renders
  fewer pixels, then draws larger characters. It only does so if the graphics card is what is slow, and goes back
  when it can. "Less detail when slow" under Display switches this off, and says "(now)" while it is in use.

## Menus

Each menu answers one question, so a new feature has one place to go:

- **Where?** Five steps on top go from near to far, and the lit one follows the camera. Each has its own list on the left,
  with one group open at a time (`src/ui/placeLists.ts`).
- **What?** One card on the right is about the place in view. On top are the views of it (`src/app/placeViews.ts`), then
  four facts, then chapters to open. Choosing a view opens the chapter about it.
- **When?** "Events" stands next to the date.
- **Stories** play from start to end: how the Moon came to be, the life of a star, space missions, your birthday, the visitors
  from other stars, the asteroid Apophis in 2029, how long a vehicle takes to a place, the biggest stars and black holes, two
  black holes that collide, two neutron stars that collide, your own fall into a black hole, how far our light and our radio
  get, the Earth through time, a star and a moon that are torn apart, our way through space, the Milky Way and Andromeda, a comet that hits Jupiter,
  and a spacecraft that hits an asteroid.

"Find anything" (`/`) also finds views, stories and events. "Display" only has the switches that change something in the
view of the moment (`src/app/layers.ts`).

## Adding a body

Add an entry to `src/core/bodies/catalog` and a source for its position: a row in
`tools/ephemeris/small_bodies.json`, or a satellite model in `src/core/ephemeris/satellites`. For spacecraft
see [tools/spacecraft](../tools/spacecraft/README.md). Each body also needs a story with its source in
`src/core/bodies/stories`, or the tests fail.
