# Stars and beyond

What each view outside the solar system shows, where its numbers come from, and what is an example or a sketch.

## Nearby stars

"Stars" at the top opens a map of the stars around the Sun, and a list of the closest, the brightest and
those with planets. A click flies there.

- **The map moves.** The stars drift past the Sun along straight lines, by their measured motion across the sky and
  towards or away from us, 1,000 years per second and up to 100,000 years each way. The time bar controls it while the
  map is in view, and each star trails the way it came in 6,000 years. The card lists the close passes: Scholz's
  Star 80,000 years ago, Ross 248 in 36,000 years. They agree with the published ones within 3.5% in distance and 3% in
  time (`src/core/stars/drift.ts`). For 87 dim stars our list has no speed towards or away from us, so those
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

[tools/stars](../tools/stars/README.md) builds the lists and says where each number comes from.

## Lives of stars

Pick "Life of a star" under Stories, or type "red giant" or "white dwarf". The story
plays in under three minutes. The time bar has a second slider for any point in it, with a line about what just happened,
and the card a button for each stage.

- **Birth:** a cloud falls in, a star grows inside a disc, throws out two jets, and planets cut rings into the disc. Times come
  from counts of young stars and from meteorites (`src/core/stars/birth.ts`).
- **"Step by step"** on the card lists what happens when, with a source for each step (`src/core/stars/lifeEvents.ts`).
- **"Deep inside"** tells what the core does, and cuts the star open (`src/core/stars/inside.ts`). The layers of the Sun while it
  burns hydrogen steadily and the crust of a neutron star are to scale. In all other stars only their order is right.
- **"Real ones like this"** leads to stars and nebulae in the app that are at the same stage now.

- **From models of the Sun:** size, light, warmth and mass (`src/core/stars/sunLife.json`). The giant is the one of
  Schröder & Smith 2008, 256 times as wide as the Sun today. Between the published points the course follows the tracks of
  Hurley et al. 2000. The giant's size at the
  moment it swallows the Earth was not put in, and comes out right.
- **To scale:** everything. The Sun of today stands next to the older one, and the Earth next to the white dwarf. Orbits
  widen as the Sun loses mass.
- **The camera stands still** while a star swells or shrinks, so that the orbits are a measure. They only widen as the Sun loses mass.
  In the disc of planets the orbits of today serve as a measure, and the edge of the dust and of the ice are where they were.
- **Time slows down** where a lot happens, from 400 million years per second to a few thousand. The time bar says how fast it goes.
- **Disputed:** how large the giant gets, 170 to 256 Suns, and with it whether the Earth survives. Here it does not.
- **Not known:** where a planet is on its orbit billions of years ahead, so only the orbits are drawn.
- **Sketched:** the pattern on the surface, the gas that rises from a swelling star and sinks onto a shrinking one
  (`src/scene/starMantle.ts`), the pulsing of giants, the clouds of gas and dust, the last pulses, how planets spiral into the giant, and
  the disc of dust around the white dwarf.

Plasma above the surface follows the age of the star (`src/core/stars/plasma.ts`): magnetic arcs and flares on young
stars, a slow wind on giants, a fast one on hot stars, a ring and jets around a young neutron star, and nothing on white
dwarfs. How much there is comes from published measurements and models. Single arcs, flares and clouds are examples,
because the story runs too fast to show real ones. `W` hides them.

The buttons at the top of the card tell the lives of three other stars. Mass decides how a star ends:

- **Red dwarf, a tenth of the Sun:** burns for six trillion years and never becomes a giant.
- **15 Suns:** blows a bubble into its cloud, and becomes a red supergiant that explodes after 14 million years and leaves a neutron star. The explosion follows the
  measured supernova SN 1999em.
- **40 Suns:** loses its outer layers and falls into a black hole. The real sky behind it is bent by the usual formula.

[tools/life](../tools/life/README.md) builds the numbers and says where each comes from.

## Biggest stars and black holes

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
  factor of two or more. Those of the Cosmic Horseshoe and of Holmberg 15A, which is not in the line, were measured from their pull. Phoenix A is left out: its 100 billion Suns come from
  a model.
- **Looks follow what was measured** where something is known: the size of the bubbles on the Sun and on red supergiants, clumps
  around Antares, lumps in the wind of R136a1, something like an arm in that of Rigel, the jet of M87\* and how it is tilted, and the flat disc
  of a quasar for TON 618.
- **Examples:** where exactly the patterns on the stars are, and the gas around the other black holes with its colours and tilt. It
  moves at the same pace around all of them; the card has the real time for one lap. Light from the stars behind is not bent here. The gas of
  a much larger neighbour stays dark until you back away, or it would fill the sky.

The list with all sources is `src/core/sizes/index.ts`.

## The first gravitational wave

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

[tools/gravity](../tools/gravity/README.md) builds the table.

## Two neutron stars collide

"Two neutron stars collide" under Stories follows GW170817, seen on 17 August 2017 in gravitational waves and in all kinds
of light: from the last hundred seconds of the two stars to the afterglow nine years later. Its eight stages run at paces from half
a millisecond to a year per second. The second view, "As telescopes saw it", shows the new light in its galaxy NGC 4993.

- **The last laps** follow from the masses alone, with Einstein's equations to a high order (TaylorT4,
  `src/core/gravity/inspiral.ts`). They take 104 seconds from 24 waves per second on; LIGO followed the wave for about 100. Laps that
  the eye could not follow are shown slower, and the card says how much.
- **The crash** was computed for this app: gas that is pulled by itself, with Newton's gravity and a simple law for its stiffness
  ([tools/kilonova](../tools/kilonova/README.md)). The film has density and heat on a grid, and the shader adds them up along
  every line of sight while the light is bent (`src/render/shaders/kilonova.ts`). Colours stand for heat.
- **The black hole** is likely, not certain: no wave from after the crash was found. About one second fits the gamma rays
  best (Gill et al. 2019).
- **The disc and the young cloud are cut open** on the side of the camera, so that the star, the black hole and the jets on
  their way out can be seen.
- **The cloud** has the light and warmth of Drout et al. 2017 and Sneppen et al. 2024, and grows at up to 35% of the speed of
  light. Its glowing layer sinks deeper into it from day to day. Lighter new atoms fly off above the poles, heavier ones around the
  middle. Its light before the first picture, 11 hours after the crash, is continued backwards.
- **The jet** is tilted by 21.3° against our line of sight (Mooley et al. 2022). Both ends are drawn where their light showed
  them on each date, so the near one seems to go five times faster than light. Its offset on the sky is 4.8 thousandths of
  an arcsecond after 230 days; measured are 5.1 ± 0.4. After 75 days it is 1.7, and measured are 2.4 ± 0.4.
- **The galaxy** has its measured size, shape and place of the light, and ten of its shells (Ebrová et al. 2020).
- **Sketches:** the crust, the wind, the patterns in and on the cloud, the look of the jets, and how the star falls in. The
  height of the waves is not to scale.
- **The sound** is the computed wave at its real pitch.

## Your fall into a black hole

"Fall into a black hole" under Stories lets you fall into Sagittarius A*, the black hole in the middle of the Milky Way.
There are three views of the same fall: through your own eyes, from next to you, and from far away. A change of view keeps
the moment. The story takes about 100 seconds, from 1.3 billion kilometres out to the end. The time bar says how
fast it runs: nearly an hour per second at first, millionths of a second at the end.

- **Calculated:** light, clocks and tides follow from Einstein's equations for a hole that does not spin, with the mass
  from the GRAVITY Collaboration 2022. Every line of sight is followed backwards from the eye with sums that also work
  inside the horizon (`src/core/gravity/bentLight.ts`, `src/render/shaders/fall.ts`). The fall itself has a short formula
  (`freeFall.ts`).
- **Your eyes:** the dark disc is 84 degrees wide when you cross the horizon and never covers more than half of the sky.
  Stars show twice, get bluer ahead and redder behind you, and end up in one thin ring.
- **Next to you:** a spacesuit modelled on the one of the space station, from NASA's description (`src/scene/astronaut.ts`).
  Beads that nothing holds together are drawn out and squeezed exactly as the tide does. The arrows grow
  with the logarithm of the pull. It hurts 0.09 seconds before the end, for every black hole (Gott and Freedman 2003).
- **From far away:** each flash of your lamp takes the way that its light would take, past the hole and once around the
  other side. You never seem to cross the horizon. Your light gets redder and fades, by a factor e every 85 seconds.
- **Theory only:** all that happens inside. No signal can come out to tell, and at the very end the theory itself fails.
  Real holes spin, and a spinning one is expected to be different inside (Hamilton 2019). The card says so.
- **Examples:** the clouds, thickness and colours of the gas, and most of the stars. Those are spread like the measured
  cluster (Gallego-Cano et al. 2020). The S stars with names are where they are on the date.
- **Chosen:** you fall straight in, and survive the heat of the gas. Differences in brightness are far smaller than in
  truth, the lamp is drawn enormous, and colours beyond violet and red are drawn as violet and red.

## Moving through space

"Moving through space" under Stories, also on the card of the Milky Way, shows three motions at the same time: the Milky Way
flies, the Sun circles in it, and the planets circle the Sun. It runs through the last 450 million years and zooms from
3.5 million light-years down to the orbit of the Earth, 28 billion times. Time slows down with it.

- **To scale:** every size, distance, speed and direction. Nothing is shortened, so there is never a picture with both the
  Milky Way and the planets in it. The line at the top says how large the picture is. Suns and planets have a smallest size on
  the screen.
- **Compared with what:** the oldest light (`src/core/voyage/space.ts`). The Planck Collaboration 2020 found 369.82 km/s for the
  Sun, 565 ± 5 for the Milky Way and 620 ± 15 for our group of galaxies. Ours come within 1 km/s and half a degree.
- **Worked out:** the ways of the Milky Way, Andromeda, Triangulum and the Large Magellanic Cloud, backwards with the model of
  "The Milky Way meets Andromeda" and the speeds of Wu, Zhang & Huang 2026, which are not reviewed yet, and the way of the Sun as in the Milky Way view, at its real height.
- **The Sun stays in the middle** of the scene, as everywhere in the app. All else is moved instead (`src/app/voyage.ts`), so that
  numbers stay exact from galaxies down to planets. Small galaxies go along with the large one next to them (`src/app/carriers.ts`).
- **Left out:** the pull from outside our group, so the whole group keeps its speed of today. Galaxies out to 7 Mpc go
  along with it (Tully et al. 2008), and those further out stand still. The growth of the universe is left out as well:
  distances between far galaxies grew by 3% in that time.
- **Debated:** what pulls our group, how fast Andromeda and Triangulum move to the side, and why counts of far galaxies give two to four times the
  speed. The card says so.
- **Only there to help:** trails, rings, arrows, names and the small crosses, which stand still in space.
- **Planets do not trail behind the Sun,** as popular videos show. "Paths in space" shows the same paths shortened.

How sure the past is, checked with other models of the same ways:

- **The Sun:** five published models of the gravity of the Milky Way, with and without a turning bar, put it 7.7 to 10.5 kpc from
  the middle 450 million years ago (68%), and the story has 8.7. Its place on the circle is off by about 10 degrees after 100
  million years and by 41 to 65 after 450.
- **The Large Magellanic Cloud:** an own simulation with particles for both halos has it 103 to 105 kpc away 450 million years
  ago, and the story 106. The distance is good to about 10%.
- **Andromeda and Triangulum:** distances to about 2%, places to the side to about 80 kpc.
- **Our group:** in a growing universe with all the pull from outside, its speed was within 1% of that of today.
- **The planets:** Mercury to Saturn agree with JPL Horizons to 0.3 km on three dates in the story.

[tools/meeting](../tools/meeting/README.md) builds the past ways of the galaxies.

## The Milky Way meets Andromeda

"Milky Way meets Andromeda" under Stories, also on the card of the Andromeda Galaxy, plays the next 8 to 10 billion years.
Buttons on the card choose between two futures: they merge, or they miss. The camera follows until you turn or zoom it.

- **How likely:** the odds hang on how fast Andromeda moves to the side, which is hard to measure. Sawala et al. 2025 found
  about 50% within 10 billion years, Wu et al. 2026 found 90%, and Wu, Zhang & Huang 94% in December 2026 with the newest
  data of Gaia, in a paper that is not reviewed yet. The Gaia Collaboration itself measured a much faster motion from the
  same data. With that, the model used here gives no merger at all. This last result is our own.
- **Measured:** places, distances and speeds of the Milky Way, Andromeda, the Triangulum Galaxy and the Large Magellanic
  Cloud today, and how the two large discs are tilted.
- **Worked out:** the paths, with the model of Sawala et al. Our copy gives their odds to within 3 percentage points.
  "They merge" follows from the middle values of December 2026. "They miss" is one of the futures of the 2025 study, close to
  the average of those without a merger.
- **Simulated:** 202,000 stars, 60,000 pieces of gas and 360,000 particles of dark matter that pull on each other, from 3
  billion years ahead on. Gas also feels pressure and shocks, and dense gas turns into stars. Some 31,380 stars and 12,200
  pieces of gas are shown. Before 4.4 billion years, and in the whole miss, the discs only turn.
- **Gas and new stars:** the simulation begins with as much gas as both galaxies have today, and makes about as many stars as
  they do today. How much gas will be left by then is not known. The card has a chart of the star birth and the distance.
- **Names** on the bridge, the tails and the shell each follow one simulated star in them. Rings mark the middles, where the two
  giant black holes are.
- **Stars like the Sun** are those that circle the Milky Way as far out and as evenly as the Sun does. The card says where
  they end up, next to what van der Marel et al. 2012 found.
- **Left out:** exploding stars, winds from the black holes, thin hot gas around the galaxies, and the growth of the universe.
- **Examples:** the arms, the stars of the two small galaxies, which keep their shape until they are swallowed, and the colours.

[tools/meeting](../tools/meeting/README.md) builds the paths and the stars.

## A star torn apart

"A black hole tears a star apart" under Stories shows AT2019qiz: in 2019 a black hole of about 780,000 Suns in a
galaxy 215 million light-years away pulled a star to pieces, and telescopes followed the light for half a year.
Time runs slowly while the star breaks and fast while the gas falls back; the time bar says how fast.

- **Measured:** the light, its warmth, the speed of the cloud, and the bursts of X-rays every 48.4 hours that began to be
  seen in December 2023 (Nicholl et al. 2020 and 2024). The masses, and how close the star came, follow from a fit to
  that light. Other ways to weigh the hole give 0.6 to 3.3 million Suns.
- **Computed:** the star as 20,035 pieces of gas with their own gravity and pressure, around a hole that does not spin.
  From the thirtieth unit of time on (about ten hours), each piece falls along its own orbit, which turns as Einstein's
  theory asks to first order (`src/core/tides/fall.ts`).
- **They differ:** the star loses 89% of its gas here, and 75% in the fit. The first gas is back after 24 days, and the
  most after 45; the light was greatest after 31.
- **A sketch:** how the gas becomes a disc, how the disc grows, the patterns in the gas and the cloud, and what the
  bursts look like and what causes them. The cloud is drawn far clearer than it was.
- **Chosen:** the colours, how the orbit lies, and the sky, which is ours. The light of the sky and of the disc bends
  around the hole as in the view of the first gravitational wave.

[tools/tides](../tools/tides/README.md) computes the gas.

## How far our light gets

"How far our light gets" under Stories starts at the Earth and goes out in three parts, which the card switches between.

**A flash of light** leaves the Earth and passes the Moon, the planets, the stars, the galaxies, and at the end comes near to the
furthest place that light can still get to. The first seconds are in real time, then time speeds up. The slowest
speed in the time bar keeps real time all the way.

- **Real:** the speed, the distances and the arrival times. The planets move on while the light is on its way to them; the
  times agree with JPL Horizons to a thousandth of a second. Voyager 1 is one light-day away since November 2026.
- **Growing space:** from a million light-years on, the flash is drawn where it will be on a map of where galaxies are
  today. That is why it slows down and stops 16.6 billion light-years from here (`src/core/cosmos/cosmology.ts`).
- **An example:** the flash itself, its colour, streaks and glitter.

**Our radio** follows the years from 1895 to 2070: which stars lie within the bubble, what each of them hears now, and 26
messages that people aimed at stars.

- **Real:** the dates, stars and distances, and from how far away a telescope as good as ours could notice each sign of us
  (Sheikh et al. 2025). Ordinary television is far too weak for that.
- **A choice:** the edge of the bubble is 22 March 1935, when regular television began in Berlin. Radio before that was
  mostly held back by the upper air, and is a dim red shell.
- **A sketch:** the sheet of waves, its colours, and how loud each year is. Nobody has added that up.

**What they see** turns it around. Whoever is 66 million light-years away gets the light of the last dinosaurs now.
Any star of the map, and well-known stars up to 220 light-years away, can also look back: the camera then stands on the line to
that star, on the date when the light left.

- **Real:** the direction, the date, how much of the lit side they see, how much brighter the Sun is, and how wide a mirror
  would have to be to see more than a dot. The stars from which the Earth passes in front of the Sun are worked out
  after Kaltenegger & Faherty 2021, with the stars moving.
- **Uncertain:** the distances of many bright stars, by a tenth or more. For those the season is only an example.
- **An example:** which side of the Earth faces them at the moment, and its clouds and lights, which are those of today.
  Nobody is known to live out there.

[tools/reach](../tools/reach/README.md) builds the list of bright stars.

## Milky Way

"Milky Way" at the top shows the Galaxy from above and from the side, the gas bubbles and the star streams around it, and
four steps into its centre: the ring of gas, the mini spiral, the stars around the black hole, and the black hole itself.
You can also zoom all the way in from one to the other.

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
- **Not known:** most of the far side is hidden by dust. The arms go on there by their shape. They pass seven
  regions of young stars that were measured behind the centre in 2026 to within about their errors, and the long arm of gas
  beyond them to 1,600 light-years. Some studies count two arms in the inner disc instead of four. The tilt and the clumps of the gas around the black hole are assumed. All other single stars and
  small clouds are examples, and the brightness is stretched so that faint arms and the bright middle show together.

### Around and inside the Galaxy

- **Gas bubbles:** two pairs above and below the centre, seen in gamma rays (Fermi) and in X-rays (eROSITA). Their depth is
  a model of ellipsoids that fit the edges on our sky (`src/core/galaxy/halo.ts`). The height of the X-ray pair is poorly
  known: published values go from 14 to 30 kpc. The gas in them rises at the measured speed of cold clouds there, 330 km/s.
  Eleven such clouds are measured ones.
- **Star streams:** 63 of them from the package galstreams, each along its measured path, and the Sagittarius stream from two
  studies of RR Lyrae stars. Only streams with distances along their length are shown. The stars in them are examples.
- **Ring of gas:** an ellipse with 29 measured clouds, 59 groups of radio threads and two radio bubbles
  (`src/core/galaxy/core.ts`). The gas in the volume adds up to 39 million Suns, within the measured 30 to 50. How far
  each cloud is in front of the black hole or behind it is a model. Time runs at 100,000 years per second there.
- **Mini spiral:** three streams of hot gas on measured orbits around the black hole, a disc of cooler gas, the wreck of an
  exploded star, and 51 real young stars: 18 on measured orbits, and 33 at their measured places on the sky
  (`src/core/galaxy/miniSpiral.ts`). Time runs at 2,000 years per second.
- **Disputed:** whether the wreck is behind the black hole or in front of it, and whether the northern radio bubble is at the
  centre or a cloud 6,500 light-years from us. The cards say so.
- **Gas around the Sun,** in the view of the nebulae: 95 clouds at their measured distances, the Radcliffe Wave and the
  Local Bubble (`src/core/galaxy/nearGas.ts`). Sizes and shapes of the clouds are examples.
- **Gas is a volume of its own** in each view, filled on a second thread (`coreGas`, `miniSpiral` and `nearGas` in
  `src/core/background/jobs.ts`). Wisps smaller than its cells come from noise, and are examples.

[tools/galaxy](../tools/galaxy/README.md) builds the table of gravity and the star streams, and explains the lists.

## Nebulae, galaxies and the edge of the universe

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

[tools/cosmos](../tools/cosmos/README.md) builds the lists and the pictures.
