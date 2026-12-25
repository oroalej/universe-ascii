# Universe ASCII

An accurate universe drawn in coloured text characters, from the Earth out to the oldest light we can see. It runs in the
browser, in real time, from public astronomical data.

**[Open it: universe-ascii.vercel.app](https://universe-ascii.vercel.app)** (made for a desktop screen)

![The planets coil around the moving Sun, with the menus open](docs/images/start.jpg)

| ![Saturn with its magnetic field](docs/images/saturn.jpg) | ![Jupiter with the Great Red Spot](docs/images/jupiter.jpg) | ![The Sun with arcs of its magnetic field](docs/images/sun.jpg)   |
| --------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| Saturn and its magnetic field                             | Jupiter's Great Red Spot, where it is on the date           | The Sun and its magnetic field                                    |
| ![The Milky Way from above](docs/images/milky-way.jpg)    | ![The Pillars of Creation](docs/images/pillars.jpg)         | ![Two black holes circle each other](docs/images/black-holes.jpg) |
| The Milky Way, and the Sun's path around it               | The Pillars of Creation, from Webb's picture                | The black holes of the first gravitational wave                   |

## What is in it

**Solar system**, for any moment from 1800 to 2200 (three small bodies and the spacecraft for
[shorter times](docs/accuracy.md#known-limits))

- 61 bodies: the Sun, the planets, dwarf planets, moons, asteroids, comets and three visitors from other stars, plus the orbits of 7,074 more asteroids
- 46 spacecraft: 2 space stations, 16 satellites, 19 space telescopes and 9 probes, on their real paths
- 15 flybys of the Voyagers, New Horizons and Lucy to ride along with, and 54 landing sites from Luna 9 to Athena
- Every solar eclipse with the path of its shadow, 13 meteor showers, auroras, the solar storm of May 2024, Jupiter's Great Red Spot, dust storms on
  Mars, volcanoes on Io, comet tails
- Magnetic fields, the solar wind and the edges of the heliosphere
- Radiation belts of five planets, cut open, with the Earth's swelling and shrinking in every measured storm
- Lagrange points of seven bodies, with the spacecraft at L1 and L2 and 551 Trojan asteroids on their real paths

**Stars and beyond**

- 413 stars near the Sun and 237 planets that circle them
- The Milky Way, which turns, with the gas bubbles and star streams around it, the ring of gas in its heart and the black hole
  at its centre
- 26 nebulae with depth, 9,986 galaxies, superclusters, quasars and the oldest light

**Stories** that play from start to end

- The Moon from its likely birth in a collision to its last total eclipse, with days on Earth that get longer
- The life of the Sun and of three other stars, from the falling cloud to the end, step by step and cut open
- Apollo 11, Cassini, Rosetta and Artemis II, from launch to the end, on their real paths
- Upcoming, not flown yet: SpaceX's Starship to a Moon base and to a Mars base, after the published plans
- ’Oumuamua, Borisov and 3I/ATLAS, the three known visitors from other stars, on their real paths past the Sun
- Your birthday in space: the sky on the day you were born, and how far you have travelled since
- The asteroid Apophis, which passes closer than TV satellites on 13 April 2029: the scare of 2004, who can see it, and how the Earth bends its path
- How long would it take? SpaceX Starship to Mars, or any of 13 vehicles to 14 places, from the Moon to the oldest light, with a film of the flight there
- The biggest stars and black holes next to the Sun, at their true size
- Two black holes that collide, in slow motion and with sound
- How far a flash of light, our radio and our messages to the stars get, and what anybody out there sees of the Earth
- Two neutron stars that collide, and the glowing cloud in which gold was made
- Your own fall into a black hole, through your eyes, from next to you and from far away
- The Earth through 4.6 billion years: magma, drifting continents, snowball Earth, the asteroid that ended the dinosaurs, ice ages
- Moving through space: the Milky Way flies on at 565 km/s, the Sun circles in it and the planets circle the Sun, all at true speeds and sizes
- The Milky Way and Andromeda over the next 10 billion years: a merger, or a miss
- A black hole that tears a star apart, and Mars' moon Phobos on its way to becoming a ring
- Comet Shoemaker-Levy 9, torn apart by Jupiter and then hitting it in 1994, piece by piece
- NASA's DART, from its launch to the asteroid that it pushed off its course in 2022, and what Hera found there in 2026

## Find your way

- **Where:** the five steps on top go from near to far: Solar system, Stars, Milky Way, Galaxies, Universe. Each has a
  list on the left. "Stories" is next to them.
- **What:** the card on the right is about the place in view: other ways to look at it, facts, stories and sources.
- **When:** the bar at the bottom sets the date and the speed, forwards or backwards. "Events" lists what comes next
  and what has been.
- **Anything:** press `/` and type a name, such as "Titan", "Apollo" or "red giant".
- **Share** copies a link to the exact view, or the picture as text.

Drag to look around, scroll to zoom, and click a body or its name to fly there.

| Key                | Does                                                            |
| ------------------ | --------------------------------------------------------------- |
| `Space`            | Play or pause                                                   |
| `,` `.`            | Slower, faster                                                  |
| `R` `N`            | Reverse time, jump to now                                       |
| `1` to `6`         | Inner planets, outer planets, Earth, heliosphere, stars, sizes  |
| `M`                | Paths through space                                             |
| `O` `L` `A` `S`    | Show or hide orbits, names, asteroids, spacecraft               |
| `W` `F` `U`        | Show or hide solar wind, magnetic fields, auroras and volcanoes |
| `+` `-` and arrows | Move the camera                                                 |
| `H`                | Hide the menus                                                  |

## How accurate it is

The Sun, the Moon and the planets are within 0.32 km of JPL's ephemeris DE440. Moons, the named small bodies and spacecraft
are checked against JPL Horizons, and stars and galaxies against published measurements. The tests keep a sample of these
checks. [Accuracy](docs/accuracy.md) has the full tables and the known limits.

Not everything can be measured. Where the app shows an example, a model or an assumption, the card or one of these
pages says so, view by view:

- [The solar system](docs/solar-system.md)
- [Stars and beyond](docs/stars-and-beyond.md)

## Run it

Needs Node 24, or 22.18 and later versions of 22.

```sh
npm install
npm run dev      # development server
npm test         # physics and data checks
npm run build    # static site in dist/
```

There is no backend, no API and no key. The build is a folder of static files with relative addresses, so any static host
works. Vercel publishes `main` on every push, and a preview of a pull request once it is marked ready for review. For GitHub
Pages instead, open Settings, Pages and set the source to "GitHub Actions".

## Work on it

| Part         | Choice                              | Why                                                    |
| ------------ | ----------------------------------- | ------------------------------------------------------ |
| UI           | React 19, TypeScript, Zustand       | Components, strict types, a small settings store       |
| 3D           | three.js through @react-three/fiber | WebGL with a React scene graph                         |
| ASCII        | Own shader pipeline                 | Picks each glyph by its shape, not only its brightness |
| Build, tests | Vite, Vitest, ESLint, Prettier      |                                                        |

- [How it works](docs/how-it-works.md): the folders, the way from data to characters, speed, the menus, and how to add a body
- [How the code fits together](docs/code.md): the classes to build new features on
- [CLAUDE.md](CLAUDE.md): the rules for changes
- `tools`: the scripts that build `public/data`, each with a page on its sources:
  [ephemeris](tools/ephemeris/README.md), [spacecraft](tools/spacecraft/README.md), [pictures of bodies](tools/assets/README.md),
  [solar wind](tools/solarwind/README.md), [magnetism](tools/magnetism/README.md), [auroras](tools/aurora/README.md),
  [radiation belts](tools/radiation/README.md), [Trojans](tools/lagrange/README.md),
  [birth of the Moon](tools/moon/README.md), [stars](tools/stars/README.md), [lives of stars](tools/life/README.md),
  [Milky Way](tools/galaxy/README.md), [nebulae and galaxies](tools/cosmos/README.md), [gravitational wave](tools/gravity/README.md),
  [Milky Way and Andromeda](tools/meeting/README.md)

## Data and credits

All sources, pictures and licences are in [public/credits.html](public/credits.html), which the app links to under
"Display". The pictures on this page are screenshots of the app. The maps of the Sun, Jupiter and Saturn in them come from
[Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), the band of the Milky Way
from a panorama by Axel Mellinger, University of Potsdam, and the Pillars of Creation from
[a picture by NASA, ESA, CSA and STScI](https://esawebb.org/images/pillarsofcreation_composite/), J. DePasquale, A. Pagan and
A. M. Koekemoer (CC BY 4.0), changed as the credits describe. None of them endorses this project.
