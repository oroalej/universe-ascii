# universe-ascii

The solar system in ASCII, computed from public astronomical data and drawn in real time in the
browser. There is no backend: the build is a folder of static files.

- 51 bodies: the Sun, 8 planets, dwarf planets, 24 moons, asteroids and comets, plus 7,074 real asteroid orbits
- 18 space telescopes, from Hubble and James Webb to Roman, launched in August 2026
- The Voyagers, New Horizons and Parker Solar Probe on their real paths since launch
- A story or more about every planet, moon, asteroid, comet, telescope, probe and satellite, and 13 flybys of the
  Voyagers and New Horizons to ride along with, from Jupiter in 1979 to Pluto in 2015
- The International Space Station, Tiangong and 16 other satellites on their real orbits
- The solar wind, the edges of the heliosphere, and the magnetic shields of the planets, all moving with the wind that
  spacecraft measured
- Any moment from 1800 to 2200, from real time up to years per second, forwards or backwards
- Real eclipses, ring shadows, lunar phases, day and night, axial tilt
- Every solar eclipse from 1800 to 2200: the Moon's shadow on its way over the Earth, with the path of totality,
  within about 2 km of NASA's tables for the eclipses of 2026 and 2027
- Comet tails: a blue one of gas and a bent one of dust, computed grain by grain, that grow near the Sun
- City lights on Earth's night side
- 54 landing sites on the Moon, Mars, Venus, Titan, Eros and comet 67P, from Luna 9 to Athena
- Plasma bursts on the Sun: flares, glowing loops, prominences and the clouds that fly off to the planets, with every
  one of the storm of May 2024 at its real time and place
- Volcanoes on Io, a hundred ice geysers on Enceladus and the dark geysers of Triton, each at its measured place
- Magnetic fields of the Sun and all eight planets, from the models that spacecraft measured
- Weather: Jupiter's Great Red Spot where it was on any date since 1831, Saturn's hexagon, and the nine dust storms that
  covered Mars since 1956
- Auroras around both magnetic poles, as strong as they were measured on the date, back to 1957
- 13 meteor showers: the streams of comet dust, the meteors over the Earth, and the date of each next peak
- The curved paths of everything that moves: planets, moons, asteroids and comets coil around the moving
  Sun, the Sun loops around the centre of mass, and the whole system goes around the Galaxy
- The Milky Way from outside, built from measured star-forming regions and star clusters, with the black hole at its
  centre and the stars that orbit it
- Two black holes that collide: the first gravitational wave ever detected, in slow motion and with its sound
- The life of the Sun, from a million years after its birth through the red giant that swallows the Earth to a cold
  white dwarf
- 413 stars near the Sun and 237 planets that circle them: fly to Proxima Centauri or TRAPPIST-1, stand next to a
  planet, and look back at the Sun as one star among the others
- Everything beyond: zoom out from the Sun through nebulae and star clusters to 9,986 galaxies, superclusters, the first
  galaxies and the oldest light, or fly into the Orion Nebula, to Andromeda and to the Sombrero Galaxy
- The biggest stars and black holes next to the Sun, all at their true size, with a tour that zooms out from the Sun to
  TON 618, 173,000 times as wide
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
src/app      Simulation: clock, camera, views, trails, moments, share links.
src/render   ASCII pipeline and shaders.
src/scene    Everything that is drawn, one class each, and its names.
src/ui       Menus, cards, labels, time bar, input.
src/state    View settings.
tools        Offline scripts that build public/data.
```

1. `EphemerisStore` loads the 25-year chunk of JPL data for the current date and evaluates its Chebyshev polynomials.
2. `SolarSystem` adds the moons and turns the result into positions in kilometres (ICRF axes).
3. `Simulation` subtracts the camera position in double precision, so the view stays stable at any scale.
4. The scene renders with 3x5 samples per character cell. A shader compares the light pattern in
   each cell with the ink of all 95 printable characters, and draws the closest one with a glow.
   Each pixel of a character takes the colour of the scene behind it, so one character can hold several
   colours. "Stronger colours" under Display spreads faint colour differences, as NASA's
   enhanced-colour pictures do. Switch it off for calmer colours.

### Speed

- **The first picture** needs the program, one font and the planets of today, which `index.html` asks for together. Whatever
  lies further away joins the scene after it, one part per frame (`src/scene/OneByOne.tsx`). Libraries and tables are files of their own, which browsers keep
  between visits (`vercel.json`).
- **Heavy preparation** of nebulae, galaxies and noise runs on a second thread (`src/app/background.ts`), or in short
  slices where a page may not have one. The jobs are in `src/core/background`.
- **New shaders** take the graphics card up to a second. What needs one is left out of the picture until it is ready
  (`src/render/ShaderGate.ts`), so the camera never stops. After the first picture the rest are prepared ahead of time.
- **Detail adapts.** Below 45 pictures a second, `src/app/Quality.ts` takes fewer steps through gas and dust, then renders
  fewer pixels, then draws larger characters. It only does so if the graphics card is what is slow, and goes back
  when it can. "Less detail when slow" under Display switches this off, and says "(now)" while it is in use.

### Menus

Each menu answers one question, so a new feature has one place to go:

- **Where?** Five steps on top go from near to far, and the lit one follows the camera. Each has its own list on the left,
  with one group open at a time (`src/ui/placeLists.ts`).
- **What?** One card on the right is about the place in view. On top are the views of it (`src/app/placeViews.ts`), then
  four facts, then chapters to open. Choosing a view opens the chapter about it.
- **When?** "Events" stands next to the date.
- **Stories** play from start to end: the life of a star, the biggest stars and black holes, two black holes that collide.

"Find anything" (`/`) also finds views, stories and events. "Display" only has the switches that change something in the
view of the moment (`src/app/layers.ts`).

To add a body, add an entry to `src/core/bodies/catalog` and a source for its position: a row in
`tools/ephemeris/small_bodies.json`, or a satellite model in `src/core/ephemeris/satellites`. For spacecraft
see [tools/spacecraft](tools/spacecraft/README.md).

### Stories and flybys

The card of each body and spacecraft has a chapter "Stories", and says who found it, where its name comes from, what has
been there, and how it compares with home: its width, what 70 kg feel like, and how wide the Sun is in its sky. The words
are in `src/core/bodies/stories`, each with its source. A new body needs an entry there too, and `tests/menus.test.ts` fails for any place in the lists
without a story, apart from stars that are only listed for their planets.

- **Real:** the flybys (`src/core/bodies/stories/flybys.ts`) replay on the paths from JPL. Each comes within 1% or 700 km
  of the published distance, and within 5 minutes of the published time.
- **Chosen:** the camera turns with the probe, so that the planet stays in the background. After a flyby that is often
  the night side, as it was for the probes.
- **Will age:** what is said about working spacecraft was read in December 2026.

### Landing sites

Pick the Moon, Mars or Venus and open the landing sites on its card, or type a name such as "Apollo" or
"Curiosity". The clock goes to the moment of touchdown and the camera stays above the place while the ground turns, so you
see the light the lander had. A click on a name on the ground goes there without changing the date. Marks appear on the
date of the landing. `S` hides them together with the spacecraft.

- **Included:** everything that came down in one piece on a body in the app, up to December 2026 (`src/core/landings`). Yellow
  marks are the six Apollo crews. Crashes are left out, and so are Hayabusa, Hayabusa2 and OSIRIS-REx, whose asteroids are not in the app.
- **Measured in pictures from orbit:** most sites, on the Moon usually to within 15 m and on Mars to about 300 m.
- **Rough:** Venus, to 100 or 150 km. Luna 9, Luna 13 and Mars 3 have not been found for certain; the card says so.
- **Checked:** the places on the turning bodies against JPL Horizons, the height of the Sun at touchdown against the values
  NASA wrote down for Apollo, and the time of day on Mars against NASA's Mars24.
- Eros has a simpler shape here than in reality, so only the direction of the place is right.

### Paths through space

"Paths in space" on the card of the solar system (or the `M` key) follows the planets on their way, and "Moon paths" on the card of a planet
follows its moons. The app opens with the planets on their paths, at 180 days per second. The Sun covers 252 km/s through the Galaxy and
Earth only 30 km/s around the Sun, so at real length the coils are stretched until they look straight.
The app therefore shortens the way forward, says by how much, and keeps the orbits themselves to scale.
"Real length" on the card turns that off. Two of these views rest on more than an ephemeris:

- **The Sun's own loops** (under the Sun in the list) show its path around the centre of mass of the solar system, straight from DE440.
- **The Sun around the Galaxy** integrates its path back 450 million years, about two laps, through the gravity that
  Khalil et al. (2025) fitted to the stars that Gaia measured, with the pull of the bar and the spiral arms
  (`src/core/physics/galacticOrbit.ts`). It is a calculation, not a record.

### Lives of stars

Pick "Life of a star" under Stories, or type "red giant" or "white dwarf". The story
plays in about two minutes. The time bar has a second slider for any point in it, and the card a button for each stage.

- **From models of the Sun:** size, light, warmth and mass (`src/core/stars/sunLife.json`). The giant is the one of
  Schröder & Smith 2008, 256 times as wide as the Sun today. Between the published points the course follows the tracks of
  Hurley et al. 2000. The giant's size at the
  moment it swallows the Earth was not put in, and comes out right.
- **To scale:** everything. The Sun of today stands next to the older one, and the Earth next to the white dwarf. Orbits
  widen as the Sun loses mass.
- **Time slows down** where a lot happens, from 400 million years per second to a few thousand. The time bar says how fast it goes.
- **Disputed:** how large the giant gets, 170 to 256 Suns, and with it whether the Earth survives. Here it does not.
- **Not known:** where a planet is on its orbit billions of years ahead, so only the orbits are drawn.
- **Sketched:** the pattern on the surface, the last pulses, and the shape of the shell of gas.

Plasma above the surface follows the age of the star (`src/core/stars/plasma.ts`): magnetic arcs and flares on young
stars, a slow wind on giants, a fast one on hot stars, a ring and jets around a young neutron star, and nothing on white
dwarfs. How much there is comes from published measurements and models. Single arcs, flares and clouds are examples,
because the story runs too fast to show real ones. `W` hides them.

The buttons at the top of the card tell the lives of three other stars. Mass decides how a star ends:

- **Red dwarf, a tenth of the Sun:** burns for six trillion years and never becomes a giant.
- **15 Suns:** a red supergiant that explodes after 14 million years and leaves a neutron star. The explosion follows the
  measured supernova SN 1999em.
- **40 Suns:** loses its outer layers and falls into a black hole. The real sky behind it is bent by the usual formula.

[tools/life](tools/life/README.md) builds the numbers and says where each comes from.

### Nearby stars

"Stars" at the top opens a map of the stars around the Sun, and a list of the closest, the brightest and
those with planets. A click flies there.

- **The map moves.** The stars drift past the Sun along straight lines, by their measured motion across the sky and
  towards or away from us, 1,000 years per second and up to 100,000 years each way. The time bar controls it while the
  map is in view, and each star trails the way it came in 6,000 years. The card lists the close passes: Scholz's
  Star 80,000 years ago, Ross 248 in 36,000 years. They agree with the published ones within 3.5% in distance and 3% in
  time (`src/core/stars/drift.ts`). For 87 dim stars nobody has measured the speed towards or away from us, so those
  only move sideways.
- **Facts about each:** constellation, age, spin, iron, speed and closest pass of a star; gravity, density, orbital
  speed, and how and with which telescope a planet was found. All the close and bright ones and
  the best known stars with planets have a short story (`src/core/stars/stories.ts`).
- **Which stars:** everything within ten parsecs (32.6 light-years) from the census of Reylé et al. 2021, every star with
  confirmed planets out to about 52 light-years, and a few bright ones up to there.
- **Measured:** place, distance and motion of the stars; period, distance and least mass of the planets. Alpha Centauri,
  Sirius and Procyon circle with their partners as published.
- **Estimated, and the card says so:** the size of a planet that never passes in front of its star, and the tilt
  of its orbit. No telescope shows a surface, so colours and patterns are made up to fit the size and the warmth
  (`src/scene/exoplanetLook.ts`). Which way an orbit is turned around our line of sight is never known.
- **The green belt** is where a planet like the Earth could have liquid water (Kopparapu et al. 2014).
- **The sky changes on the way.** The 5,044 stars that the eye sees from here are moved by their own distances, where
  one is known (939 of them), so Sirius fades and the Sun appears. The rest stay where they are.
- The solar system disappears about one light-year out, and the map gives way to the whole Galaxy further away.

[tools/stars](tools/stars/README.md) builds the lists and says where each number comes from.

### Biggest stars and black holes

"Biggest stars and black holes" under Stories (or the `6` key) flies to a line of planets, stars and black holes, from small on the
left to big on the right. A tour goes from the Sun to ever bigger ones until you take the camera.

The bar at the bottom takes the place of the time bar here. It holds all of them from small to big, each with its width in Suns:
click a name, drag the knob, or go one step with "Smaller" and "Bigger". The names of what is in the picture are lit. Below is a
scale with its length in Suns, in kilometres and in Earths or trips to the Sun, and a note on how many times too large the dot of
the Sun is.

- **True to scale:** the width of everything in the line, from the 193 km of the black hole Gaia BH3 to the 1,600 au of TON 618.
  The Sun stays as a dot when it gets too small to see, and its name says so. The line itself is made up: it stands in an empty
  place 2.6 light-years from the Sun.
- **Stars** have the radius from the paper named on the card, with its range where one is given. Only the width of a few
  was measured directly. The largest, WOH G64, is worked out from its light and is disputed. UY Scuti and Stephenson 2-18 are left
  out, because their distances turned out to be wrong or are not known.
- **Black holes** have the size that follows from their mass if they do not spin. The dark disc that you see is 2.6 times as wide
  as the point of no return, because the hole bends light. Those two agree with the rings that the Event Horizon Telescope
  photographed.
- **Which one is the biggest is not settled.** The mass of TON 618 is an estimate from the light of its gas and can be off by a
  factor of two or more. That of the Cosmic Horseshoe was measured from its pull. Phoenix A is left out: its 100 billion Suns come from
  a model.
- **Looks follow what was measured** where something is known: the size of the bubbles on the Sun and on red supergiants, clumps
  around Antares, lumps in the wind of R136a1, one arm in that of Rigel, the jet of M87\* and how it is tilted, and the flat disc
  of a quasar for TON 618.
- **Examples:** where exactly the patterns on the stars are, and the gas around the other black holes with its colours and tilt. It
  moves at the same pace around all of them; the card has the real time for one lap. Light from the stars behind is not bent here. The gas of
  a much larger neighbour stays dark until you back away, or it would fill the sky.

The list with all sources is `src/core/sizes/index.ts`.

### Milky Way

"Milky Way" at the top shows the Galaxy from above and from the side, the stars around its black hole, and the
black hole itself. You can also zoom all the way in from one to the other.

- **Measured, each at its own place:** 198 regions where stars form (Reid et al. 2019), 166 globular star clusters with
  their speeds (Vasiliev & Baumgardt 2021), and 39 stars that orbit Sagittarius A\* (GRAVITY 2022, Gillessen et al.
  2017). The last ones move with the clock.
- **It turns,** 5 million years per second and up to 450 million years each way. The time bar controls it while the whole
  Galaxy is in view (`src/core/galaxy/rotation.ts`). The bar takes 166 million years for one turn, the arms 218. The stars
  go at their own speeds, swing in and out, and pass through both. Young stars light up in an arm and fade before they
  get far from it. The star clusters fly along orbits from their measured speeds; the furthest points agree with the
  published ones within 3% for half of them (`src/core/galaxy/globularClusters.ts`).
- **Disputed:** how fast the arms turn. They keep their shape here, but may really wind up and be replaced within a lap.
- **Fitted to measurements:** the spiral arms, the bar and its peanut-shaped bulge, the thickness of the disc, the dust,
  and the bend at the edge of the disc (`src/core/galaxy/structure.ts`). The shader adds up starlight and dust along
  every line of sight, so the view from the side has real depth (`src/render/shaders/galaxy.ts`).
- **The Sun's path is no circle.** It swings between 26,000 and 31,700 light-years from the centre and bobs up and down
  by up to 400. The view draws the height 10 times larger, unless you tick "Real height" on the card. Between
  published models the far point moves by about 5%.
- **The black hole:** light is traced through the bent space around a mass of 4.3 million Suns that does not spin
  (`src/render/shaders/blackHole.ts`). Its shadow comes out 53 millionths of an arcsecond wide; the Event Horizon
  Telescope measured a ring of 51.8 ± 2.3.
- **Not known:** most of the far side is hidden by dust. The arms go on there by their shape, through the one region
  that was measured. The tilt and the clumps of the gas around the black hole are assumed. All other single stars and
  small clouds are examples, and the brightness is stretched so that faint arms and the bright middle show together.

[tools/galaxy](tools/galaxy/README.md) builds the table of gravity and explains the lists.

### Nebulae, galaxies and the edge of the universe

Zoom out from the Sun, and the map goes on: nebulae and star clusters, the whole Milky Way, the Local Group, thousands of
galaxies, superclusters, and the shell from which the oldest light comes. "Milky Way", "Galaxies" and
"Universe" at the top go there too, each with a list of its best known places. The search finds every galaxy by any of its
names, and a click on a dot flies there.

- **Nebulae, shaped after measurements:** 26 of them, as clouds with depth that you can circle (`src/core/cosmos/nebulaShapes.ts`).
  Size, tilt and the order of the layers follow the papers named on the cards: the Ring Nebula is an egg that we look into
  from its end, the Crab is heart-shaped, Orion is a hollow in the front of a dark cloud. The fine clouds and threads are
  examples.
- **Real pictures from telescopes:** all nebulae and 22 galaxies show one, taken by Webb, Hubble, and telescopes of ESO and
  NOIRLab. Their place, size and turn on the sky come from the files. From where you arrive, a nebula looks like its picture.
  A picture is flat, so the depth of each thread follows from the shape and is an estimate. Most stars were taken out and
  the contrast was raised. What lies around a picture is an example (`src/core/cosmos/pictures.ts`).
- **Pictures of galaxies:** where we see the disc, the picture lies on it, so you can fly around it. Six that we see from
  the side, or that have no disc, face us, such as the Sombrero, the Cigar and the Antennae. From other sides a drawn model
  takes over.
- **Star clusters, measured:** place, distance and width of 352. Their single stars are examples. The ten
  in the list have a story (`src/core/cosmos/clusterStories.ts`), and so does every galaxy and supercluster listed.
- **Galaxies, measured:** direction, brightness, outline and type of 9,984 from the OpenNGC catalogue, and of two ring galaxies
  that it does not list, the Cartwheel and Hoag's Object. The distances of 87
  were measured one by one, 903 have that of their group, and the rest follow from the redshift, which can be 10 to 20
  percent off close by. The catalogue ends with what amateur telescopes show, so dim galaxies are missing.
- **How galaxies look:** the tilt follows from the outline, the arms, bars and rings from measurements for the best known,
  and from the type for all others (`src/core/cosmos/galaxyLooks.ts`). The arms wind as they do in
  the pictures. Which side is nearer to us comes from papers, or from the winding and the side that moves away from us.
  Where neither is known, the card says so. A galaxy with a picture opens as we see it from here.
- **Drawn larger:** galaxies in the view of the Local Group, 2.2 times. The card says so.
- **Superclusters:** 44 at their measured places. Their dots are examples.
- **Far away:** 470 quasars, and eight named objects up to MoM-z14, whose light left 280 million years after the
  beginning. All distances are those of today, in a universe that grows by the numbers of Planck 2020
  (`src/core/cosmos/cosmology.ts`).
- **Oldest light:** the distance of the shell is computed, 45 billion light-years. The spots on it are an example with about
  the measured size, in made-up colours.

[tools/cosmos](tools/cosmos/README.md) builds the lists and the pictures.

### The first gravitational wave

"Two black holes collide" under Stories replays GW150914: two black holes of 36 and 31 Suns that became one, and
the waves that reached the Earth on 14 September 2015. It runs 20 times slower than it was, and up to 200 times slower at the crash, so that the eye
can follow. The camera pulls back with the waves, and it all starts over at the end.

- **Way and wave** come from SEOBNRv4 (Bohé et al. 2017), a model fitted to supercomputer solutions of Einstein's
  equations, for the masses in the catalogue GWTC-1 (`src/core/gravity/firstWave.ts`). The energy of its waves comes out
  at 3.1 Suns and their peak power at 3.6 × 10⁴⁹ W, both as published. The new hole rings at the pitch, and fades at the
  pace, that Berti et al. 2006 give for its mass and spin.
- **Light** is followed through the pull of both holes (`src/render/shaders/merger.ts`). Each bends it exactly as a hole
  that does not spin would alone, and the two effects are added, which is an approximation. The picture stands still while the
  light crosses it. Bohn et al. 2015 show the full solution.
- **Gas** is an assumption: nobody knows if this pair had any, and no light was confirmed. Its ring at 20 G M / c², the
  hollow with two streams, and the jets follow the simulations that Khan et al. 2018 made of this pair. The two colours
  follow NASA's picture of such a pair (Schnittman and Powell 2021). A switch on the card takes it away.
- **Space as a sheet**, from further out, after the film by LIGO and SXS: funnels where time runs slowly, and ripples for
  the waves. Pink is stretched and blue is squeezed, along the line to the middle. The pattern and speed of the waves are
  to scale, their height and the depth of the funnels are not.
- **Not known:** in which galaxy it was, and how the orbit was tilted. The sky behind the holes is a stand-in.
- **The sound** is the calculated wave at its real pitch, and once more 400 hertz higher for small speakers.

[tools/gravity](tools/gravity/README.md) builds the table.

### Solar wind and heliosphere

"Heliosphere" on the card of the solar system (or the `4` key) backs out to where the solar wind ends. The grains move
at the true speed of the wind for the date on the clock, up to a limit where they would only flicker.

- **Measured:** where the two Voyagers crossed the termination shock and the heliopause, and the direction and
  speed of the gas that the Sun flies through. The probes' own paths, from JPL, reach those edges on the right days.
- **Sounded from afar:** the IBEX satellite measured the distance to both edges in other directions. The Sun sits
  well off the centre of the termination shock, 74 au from its near side and 161 au from the far side (McComas et
  al. 2019). The heliopause is closest just south of the front, and nearer in the south than in the north
  (Reisenfeld et al. 2021, Zirnstein et al. 2022).
- **Fitted:** the shape in between. A smooth surface bends the simplest flow of one wind around another (Parker 1961) until it passes through all of those distances (`src/core/physics/heliosphere.ts`). The ripples have the
  size that IBEX found, but where each one sits is an example.
- **Moving:** both edges swell and shrink with the pressure of the solar wind, which NASA's OMNI archive has for every
  year since 1964. How far and how late follows Onubogu et al. (2026), who put the measured wind into a model: 6 to 9 au
  over the last cycle, one to two years after the wind. The ripples come and go at the pace of the same model. For years
  without a record, another cycle stands in as an example.
- **Unknown:** the tail beyond about 350 au, where IBEX loses sight of it. The edge fades out there.
- **Debated:** the bow shock of the Sun. It was expected about 230 au out until the IBEX satellite found in 2012
  that the Sun moves too slowly for one. The app draws a dim bow wave there and says so.

The Earth has a real bow shock. "Magnetic shield" on its card shows it, with the published formulas
(`src/core/physics/magnetosphere.ts`) in a wind that changes from hour to hour. Those hours are real: 27 days from
October and November 2026, one turn of the Sun, from the OMNI archive ([tools/solarwind](tools/solarwind/README.md)). On
other dates they repeat as an example, made as strong as the wind was in that year. Gusts push both edges in and out, the
whole shield turns with the wind like a windsock, and waves run down its sides, as long and as frequent as the Cluster
satellites found them.

Every other planet has the same view on its card: "Magnetic shield", or "Bow shock" for Venus and Mars, which have no
field to hold off the wind. Each follows its own published formula (`src/core/physics/planetShields.ts`).

- **Estimated:** the wind there. Nobody measures it all the time, so the hours from the Earth are carried over: the
  Sun's rotation sweeps the same stream past each planet at another moment, 400 km/s decide how much later it gets further
  out, and it thins out with the square of the distance. The averages agree with what probes found near Mercury,
  Jupiter and Uranus.
- **Mercury:** shrinks and grows once per orbit, and has waves on its evening side (MESSENGER).
- **Venus and Mars:** gusts hardly matter. The shock of Mars stands 11% further out when it is closest to the Sun (Mars
  Express), and that of Venus 12% further out when the Sun is active (Pioneer Venus).
- **Jupiter:** needs about three hours to follow the wind. The pressure inside moves its edge as well, which is not shown.
- **Saturn:** also beats once per turn, by a tenth of its distance (Cassini). When in each turn is an example.
- **Uranus:** its sides open and close as the tilted field turns. How far comes from a computer model.
- **Neptune:** dips when a magnetic pole turns towards the Sun, as Voyager 2 saw. A later computer model finds the opposite.

### Magnetic fields

Pick the Sun or a planet, and then "Magnetic field" on its card (`F` switches the fields off). Lines
leave a body where they are orange and return where they are blue, and the lights on them run the way a compass
needle points. They turn with the body.

- **Measured:** Mercury (MESSENGER), Earth (IGRF-14, back to 1800), Jupiter (Juno), Saturn (Cassini), Uranus and
  Neptune (Voyager 2). The lines are traced through the published models (`src/core/physics/planetFields.ts`), as far
  out as the planet's own field rules. The edge and the bow shock follow the wind, see above.
- **Not certain:** which side the fields of Uranus and Neptune are turned to today. Voyager 2 measured them once, and
  the length of a day was not known well enough to keep count since.
- **No global field:** Venus and Mars. The Sun's field drapes around them, in a simple model of the flow, and how the
  lines close behind the planet is a sketch. In the south of Mars, small loops stand on old magnetic ground: the
  region is measured, each loop is an example.
- **The Sun:** its poles swap about every 11 years. Their dates and strength are measured from 1981 to 2024. Before
  that the count of sunspots gives the direction, and after that an average cycle is assumed. Up to 2.5 solar radii
  the lines are a potential field, and the wind pulls them straight from there (`src/core/physics/solarField.ts`). The
  number and latitude of the sunspot groups follow the cycle, their places are made up.
- **Between the planets:** the spiral that the Sun's rotation winds, for a wind of 400 km/s (Parker 1958). Pick
  "Field spiral" on the card of the Sun to see it. The streams of the meteor showers are hidden meanwhile.

[tools/magnetism](tools/magnetism/README.md) builds the coefficients.

### Plasma bursts

Pick the Sun, and then "Plasma bursts" on its card. The clock goes to the next burst and the camera
looks at it from the side. `W` switches the bursts off together with the solar wind.

- **Measured:** 21 eruptions of 8 to 15 May 2024, with time, place, strength and speed (`src/core/physics/solarStorm.ts`).
  Eight of the clouds also have the shape that was fitted to them. "Past" under Events goes there.
- **Checked:** places on the Sun against JPL Horizons and against the daily positions of the spots. The cloud that
  began the storm reaches the Earth an hour after the real one, without drag. For all others the usual drag of the
  solar wind is assumed, which misses real arrivals by 14.5 hours on average.
- **Example:** the bursts of all other dates, and all prominences. How many there are, how strong, fast, wide and high,
  follows published averages for that part of the Sun's cycle (`src/core/physics/solarEruptions.ts`).
- **Invented:** the threads and dents of each plume. Far from the Sun the clouds are drawn much brighter than they are.

### Weather

"Great Red Spot" on the card of Jupiter, "Hexagon storm" on that of Saturn and the dust storms on that of Mars fly there.
The camera then turns with the planet. A day of Jupiter would last less than two seconds at that speed, so the light is
the average of a whole day; slow the clock down to 1 hour per second to see day and night again.

- **Great Red Spot, measured:** its longitude since 1831, its size, how fast it turns, and the winds of the belts
  (`src/core/weather/greatRedSpot.ts`). It drifts, and it has shrunk from about 40,000 km to 14,000. After June 2026
  its place is a forecast. Single clouds come and go and are not those of the date.
- **Hexagon, measured:** latitude, size, drift, and the winds along it and at the pole. It lies in the dark until 2039, so on a
  dark date the clock goes to December 2012, when Cassini filmed it. The single clouds are invented, and so is its colour
  in seasons that Cassini did not see.
- **Dust storms, on record:** the dates of all nine. Those of 2001, 2007 and 2018 spread roughly as spacecraft saw them, and in 2018
  the dusty area grows at the measured pace. The others follow the same pattern from the place where they began, if that
  is known. Where no rover measured the dust, its thickness is an estimate.
- **Dust storms, example:** smaller ones in every other year, in their usual seasons. No global storm is made up.
- The tests compare the longitudes of the spot with published times at which it crossed the middle of the disc, and the seasons
  of Mars with its position from JPL.

### Active moons

Pick Io, Enceladus or Triton, and then "Volcanoes" or "Geysers" on its card. `U` switches them off
together with auroras and meteors.

- **Io, measured:** 75 glowing spots that the Keck and Gemini telescopes saw from 2013 to 2018, and 20 plumes that
  spacecraft saw, with place, height and width (`src/core/plumes/io.ts`). "Past" under Events goes to the days on which
  Voyager 1 and New Horizons saw them.
- **Io, example:** which plumes are active on all other dates. Nobody watches them all the time. Each is active as often as
  the visiting spacecraft found it so, which makes about nine at once. The brightness of the lava lake Loki Patera
  repeats the round of 481 days that Juno watched from 2022 to 2024.
- **Enceladus, measured:** the place and lean of 100 geysers, from Cassini's pictures. About four times as much comes out
  on the far side of the orbit as on the near side. The curve in between is drawn by hand, and changes over years are left out.
- **Triton, measured:** two dark columns, 8 km high, with clouds that drift over 100 km to the west, as Voyager 2 saw them in 1989. Nobody has been there since. They are drawn on other dates while the Sun stands far enough south, as an example.
- **Physics:** the grains fly as gravity asks, in true time up to 2, 10 and 20 minutes per second. On Io the calculated speeds
  match the published 0.5 km/s of Prometheus and 1 km/s of Pele (`src/core/plumes/ballistics.ts`).
- **Checked:** where the Sun stands over each moon against JPL Horizons, to 0.01 degrees, and the times at which Enceladus is
  closest to Saturn and farthest from it.
- **Invented:** threads and puffs, how bright each jet is compared with the others, and colours. The lava shines in
  infrared, and all plumes are drawn brighter than they are. The strongest output of Enceladus is drawn twice as bright as
  the weakest, not four times.

### Auroras

The ring of auroras follows the Earth's real magnetic field, which moved over the centuries, and the Sun. How far
it reaches depends on the magnetic activity of the date (`src/core/physics/aurora.ts`).

- **Measured:** the activity (Kp) for every three hours from October 1957 to 20 July 2025. On other dates the app
  assumes an ordinary level, Kp 2, and says so.
- **Modelled:** the ring, by a published fit to many years of observations. The strongest storms follow NOAA's table instead.
- **Invented:** the folds of the curtains. Daylight hides them, as it does in reality.

[tools/aurora](tools/aurora/README.md) builds the data.

### Comet tails

Pick a comet, and then "Tails" on its card. If the comet is far from the Sun, the clock goes to
25 days before its closest passage. The dust is followed on its own orbits (`src/core/physics/cometTails.ts`):
sunlight takes away part of the Sun's pull, more so for small grains, and that bends the tail. The gas is
carried by the solar wind. Lengths come from formulas fitted to visual observations, good to about 30 percent.
Hale-Bopp's come out at 16 to 28 degrees on the sky of 1 April 1997, where observers saw 20. Encke has no dust tail and
67P none of gas, because none was seen. The strands, the bands and the waves are examples.

### Meteor showers

A comet leaves dust along its orbit, and once a year the Earth runs through it. Near the date of a shower, the
view of the inner planets (`1` key) shows its stream on the measured mean orbit of the grains
(`src/core/physics/meteors.ts`). Closer to the Earth you see the meteors: where they hit, their direction, speed
and heights follow from the same orbit, and there are more of them in stronger showers.

- Each stream is as wide as its shower lasts. The place of a single grain is an example.
- Rates are those of an ordinary year. Outbursts, such as the Leonids of 1833 and 1966, are not included.
- From afar the streaks are drawn longer than they are, because real ones would be too small to see.
- The slope and heights of the Draconids were not found and are estimates.

### Shapes

Planets are drawn with their real flattening. That is hard to see on the Earth, which is only 0.3% wider at the
equator, and plain on Saturn, at 10%. Asteroids and small moons use three measured axes. Comet 67P is drawn with its
real two lobes, as measured from Rosetta's pictures (5,678 plates, about 100 m each), and they cast shadows on each
other. No other body is lumpier than its three axes yet, so Eros, for one, is too smooth.

### Maps of Io, Europa, Titan and Pluto

These four are mosaics of spacecraft pictures, joined by the USGS and NASA. What was never photographed is left plain
instead of being made up: the far south of Pluto and Europa, and a few patches on Titan. The USGS filled in Io's poles.
Titan is drawn as infrared light shows the ground, because to the eye it is a plain orange ball. The card says
this for each of them.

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
| Telescopes beyond the Earth's orbits | Horizons states, integrated  | 7 km (SOHO) to 830 km (Herschel), except below     |
| Kepler, Spitzer                      | Horizons states, integrated  | 3,400 km and 25,900 km                             |
| Voyager 1, 2                         | Horizons states, integrated  | 23,000 km in 1983, 2,400 km                        |
| Other probes                         | Horizons states, integrated  | under 740 km                                       |
| Space stations, satellites           | SGP4, fitted to Horizons     | 1.2 km (Chandra 33 km) on 21 and 22 Dec 2026       |

Horizons has no stars or galaxies. The tests compare them with other published measurements instead:

| What                                              | Compared with                          | Largest difference           |
| ------------------------------------------------- | -------------------------------------- | ---------------------------- |
| Partners of Alpha Cen, Sirius, Procyon            | Measured angles and gaps, 1995 to 2019 | 0.03 arcseconds, 0.3 degrees |
| Places and distances of six stars                 | Values quoted from Gaia                | 3 arcseconds, 1.5%           |
| Transits of the seven TRAPPIST-1 planets          | Agol et al. 2021                       | 2.1 hours                    |
| Directions of 12 galaxies and 6 nebulae           | Published galactic coordinates         | under 0.6 degrees            |
| Age of the universe, distance of the oldest light | Planck 2020                            | 0.1%                         |

Known limits:

- Galaxies, nebulae and star clusters stand still: they are shown where they are today, on every date.
- Stars move in straight lines across the sky, without their motion towards or away from us. Close companions of a star are counted on its card, but only the three pairs above are drawn as two stars.
- Planets drift from their computed places over the years, as far as the measured period is uncertain. Some have no measured date at all, and the card says so.
- Apophis is only shown for 1950 to 2060, Encke and 67P for 1980 to 2060. Their orbits are not predictable enough outside that.
- Moons outside 1950 to 2050 are extrapolated and unchecked.
- Orbits of satellites age quickly, because of air drag and engine burns. A week away from the measurement the six we checked were 1 to 162 km off. Months away, only the height and tilt of the orbit mean anything. They are shown from launch until 2031, and the card says how old the measurement is.
- Paths of telescopes and probes run from a day or so after launch to 2027 or later. After December 2026 they are JPL's forecast. SOHO's and TESS's forecasts end in January 2027, Solar Orbiter is shown from March 2025, Parker from December 2024, SOHO from 2024, TESS from 2026, and Herschel and Planck from the year they were switched off.
- Only spacecraft that JPL Horizons tracks are included. It has no data for Fermi, IXPE, XRISM, Einstein Probe, CHEOPS and Hinode, among others.
- Spacecraft are drawn as simple models. The stations, Hubble, James Webb, the Voyagers and Parker have their main parts in place; the others are generic shapes of the right size.
- The city lights are one map of 2016. They are the same for every date after 1882, and absent before.
- Asteroids in the background cloud follow fixed ellipses, without planetary pulls.
- Brightness is compressed so that Neptune is visible next to the Sun. Bodies too small to see are drawn larger, and the card says by how much; close up, every size is true.

## Data and credits

Sources and licences are in [public/credits.html](public/credits.html), which the app links to. The data
pipelines are described in [tools/ephemeris](tools/ephemeris/README.md), [tools/assets](tools/assets/README.md),
[tools/spacecraft](tools/spacecraft/README.md), [tools/stars](tools/stars/README.md), [tools/aurora](tools/aurora/README.md),
[tools/gravity](tools/gravity/README.md) and [tools/magnetism](tools/magnetism/README.md).
