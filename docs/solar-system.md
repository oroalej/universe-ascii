# The solar system

What each view of the solar system shows, where its numbers come from, and what is an example or a sketch.

## Paths through space

"Paths in space" on the card of the solar system (or the `M` key) follows the planets on their way, and "Moon paths" on the card of a planet
follows its moons. The app opens with the planets on their paths, at 180 days per second. The Sun covers 252 km/s through the Galaxy and
Earth only 30 km/s around the Sun, so at real length the coils are stretched until they look straight.
The app therefore shortens the way forward, says by how much, and keeps the orbits themselves to scale.
"Real length" on the card turns that off. Two of these views rest on more than an ephemeris:

- **The Sun's own loops** (under the Sun in the list) show its path around the centre of mass of the solar system, straight from DE440.
- **The Sun around the Galaxy** integrates its path back 450 million years, about two laps, through the gravity that
  Khalil et al. (2025) fitted to the stars that Gaia measured, with the pull of the bar and the spiral arms
  (`src/core/physics/galacticOrbit.ts`). It is a calculation, not a record.

## Stories and flybys

The card of each body and spacecraft has a chapter "Stories", and says who found it, where its name comes from, what has
been there, and how it compares with home: its width, what 70 kg feel like, and how wide the Sun is in its sky. The words
are in `src/core/bodies/stories`, each with its source. A new body needs an entry there too, and `tests/menus.test.ts` fails for any place in the lists
without a story, apart from stars that are only listed for their planets.

- **Real:** the flybys (`src/core/bodies/stories/flybys.ts`) replay on the paths from JPL. Each comes within 1% or 700 km
  of the published distance, and within 5 minutes of the published time.
- **Chosen:** the camera turns with the probe, so that the planet stays in the background. After a flyby that is often
  the night side, as it was for the probes.
- **Will age:** what is said about working spacecraft was read in December 2026.

## Space missions

"Space missions" under "Stories" replays Apollo 11, Cassini with Huygens, Rosetta with Philae, and Artemis II, from the launch
to the end. A mission takes three to five minutes, in 56 stages altogether. Years between the planets go by in seconds, and a
landing takes half a minute. The bar at the bottom shows all stages, and the card counts height, speed and distance along the
way. The stories are in `src/core/missions`, and [tools/missions](../tools/missions/README.md) builds the paths.

- **Real:** the paths. Apollo 11 follows what NASA wrote down for the climb, the orbits, the burns and the way back. Cassini,
  Rosetta and Artemis II follow JPL Horizons, see [Accuracy](accuracy.md). So do the light, the shadows, and every planet and
  moon in the picture.
- **Worked out:** what lies between the measured points, the ways of Huygens and Philae from the moment they were let go, the
  fall of Huygens through the heights that were published, and the first three and a half hours of Artemis II, from heights,
  speeds and times that NASA gave. Both capsules come back through a standard atmosphere, with their own drag, lift and weight.
- **Real sizes:** the craft are built after published sizes, and after pictures where no sizes are published, such as the foil on
  Eagle. So are the launch pads 39A and 39B, their towers, and the ships that wait in the Pacific.
- **The moonwalk of Apollo 11:** the seismometer and the laser mirror stand where the Lunar Reconnaissance Orbiter measured them,
  and everything happens at the times in NASA's record. The walks in between, the footprints, the cable, and the side of Eagle on
  which the flag and the solar wind foil stood are estimates, and each step and reach of the two men is made up. See
  `src/core/missions/moonwalk.ts`.
- **Dust under Eagle:** Armstrong saw it from less than 100 feet as a transparent sheet that moved outwards, and films of the
  landing show that it rose at 2.6 degrees. How dense it looks is made up.
- **The air:** the blue of the sky, its haze and the colours at sunset are worked out from how air scatters light (Bruneton and
  Neyret 2008), and the orange haze of Titan from what Huygens measured. Clouds, waves and the wind that carries the smoke are
  made up.
- **Smoke and splashes:** drawn after pictures and films. The clouds at a launch pad flow in cells of 8 m, where light of the Sun
  gets lost on its way through them, and the shader adds the billows. Drops fly like stones, and the rings around a capsule
  follow the rule for waves in deep water: long ones are faster than short ones. How a parachute comes down once it carries
  nothing is an estimate. See `src/core/missions/smoke.ts`, `src/scene/SmokeVolume.ts` and `src/scene/Splashdown.ts`.
- **The end of Cassini:** its last signal came from about 1,900 km above the clouds, and nobody saw what came after that. It
  breaks up as its thermal engineer had predicted: the blankets first, the dish at 1,100 km, the frame at 700 km, and nothing is
  left at 350 km. How the pieces tumble and glow is made up. See `src/scene/breakUpModel.ts`.
- **Šteins and Lutetia:** their sizes, their spin, their craters with names, and the time, distance and speed of each pass were
  measured. Flat sides, hills and small craters are drawn after Rosetta's pictures, because the measured shapes are not in the
  app. You see them from the side of Rosetta, but from much closer. See `src/core/missions/asteroids.ts`.
- **The eclipse of Artemis II:** the Moon hides the Sun for 54 minutes, as it did for the crew. The glow around the dark Moon is
  brighter than it was.
- **Made up:** how the craft are turned at each moment, how empty stages tumble away, how fast the parachutes open, the
  brightness of the flames, what grows around the launch pads, the places of boats, divers and helicopters, small craters, rocks
  and streaks in the clouds of Saturn, the hills and rivers of Titan, which only have the right size, and the leap of Philae
  after its first touch.
- **Left out:** the first 1.3 hours of Cassini and 2.2 hours of Rosetta, for which no positions are published.

Winds, magnetic fields and meteors are hidden during a replay, because nobody could see them.

### Upcoming: Starship to the Moon and to Mars

Two more entries under "Space missions" show what SpaceX and NASA plan: Starship to a Moon base, and Starship to a Mars base.
Nobody has flown them. The list has them under a heading of their own, the card opens with a notice, the time bar keeps the words
"Upcoming: not flown yet" next to the date, and the search says "planned". What was planned is as of December 2026, and will age.

- **Published:** the sizes of Starship and Super Heavy, the speeds and heights of a climb (flight 15), the times planned for a launch
  (flight 16), the steps of the flight to the Moon in NASA's plan of October 2026, orbits of 281 km, 281 by 34,534 km, and 120 km above the
  Moon (an older paper of SpaceX), a trip to Mars of about six months, and a landing burn of about 40 seconds.
- **Worked out:** the dates and the paths, with the gravity of the Earth, the Moon, the Sun and the planets at their real places. The
  way through the air of Mars follows its density, for a ship of 250 t with 0.4 times as much lift as drag, which are assumptions.
- **An example:** the landing place on the Moon, on the sunny ridge next to the crater Shackleton, and the one on Mars, which is site
  AP-9 of a study with SpaceX (Golombek et al. 2021). Neither NASA nor SpaceX has chosen one.
  The hills around the one on the Moon are a model too: the large craters are where maps have them, the small ones are made up.
- **Made up:** where things stand in the bases, how most of them look, and the small craters, rocks and cracks in the ground. The kinds
  of things come from the plans: rovers, a reactor and houses from NASA, landing pads from its ideas, plants for fuel, domes and the
  city from SpaceX.
- **Time:** the bases grow over years in about two minutes. Those stages show rough years or none, and the Sun stays where it was on the day of the
  landing.
- **Doubts:** NASA has not decided whether Starship or Blue Moon lands the first crew of Artemis, no Starship has filled another one yet, and a
  study of 2024 found no way to make a flight to Mars and back work with the published numbers. The texts say so.

## Your birthday in space

"Your birthday in space" under Stories asks for a date, a city and, if known, the local time. It then shows the Earth,
the Moon and the planets at that moment, and four journeys since: with the turning Earth, around the Sun, around the
Milky Way, and against the oldest light. The birthday stays in the browser. Only a link that somebody copies contains it.

- **Computed from JPL's positions:** the place, constellation and height of the Sun, the Moon and the planets, the phase
  of the Moon and the eclipses around the date. The way around the Sun adds up the real speed of the Earth, which
  changes by 3% within a year.
- **Measured:** the speed of the Sun around the Milky Way, 251.5 km/s, and against the oldest light, 369.8 km/s, with
  their directions. Published values for the first differ by one or two parts in a hundred.
- **Never added up:** the four distances are the same life, measured against four different things. Each has its own
  counter that says against what.
- **Simplified:** the way around the Milky Way is a straight line, since a life is far too short to see it bend.
- **Drawn differently:** the laps around the Sun lie below each other. On the way through space, the way forward is drawn
  33 times shorter, and more for people over 37. At the end it stretches to its true length.
- **Not included:** trips away from the city of birth.

A birthday between 1800 and today works. The story takes the clock with it, and gives it back at the end
(`src/app/BirthdayTime.ts`). [tools/birthday](../tools/birthday/README.md) builds the constellations and the cities.

## How long would it take?

"How long would it take?" under Stories answers one question: how long a vehicle needs to a place. It opens with SpaceX
Starship and Mars. On the card there are 13 vehicles, from Starship and Parker Solar Probe to a car, and 14 places, from
the Moon to the oldest light. The answer stands on top, and a film shows the flight: away from the Earth, along the whole
way on a map, and the arrival. The chapters below list the time to all other places, the time of all other vehicles, and
how long real spacecraft took.

There are two kinds of flight:

- **Realistic:** Starship to the Moon and to all planets. It gets one push at the Earth and then only falls around the
  Sun until the planet is there. It leaves on the next good day, and those come again each time that the Earth and the
  planet stand the same way: for Mars every 26 months. The app looks a little further ahead than that, and at least 14
  months. It takes the first day that needs at most 5% more push than the best one (`src/core/trip/coast.ts`). The way follows from the places of JPL's DE440
  and Lambert's problem (`src/core/physics/lambert.ts`), and covers less than half a turn around the Sun. To the Moon it
  is half an ellipse that ends at the first full Moon it can still reach. NASA's handbook has the same flight to Mars one
  day later, on 10 December 2028.
- **At top speed:** straight ahead, always at the published top speed, or for Voyager 1 at its speed of today. The planets
  stand still, on the day when the planet is closest to the Earth next, or when the Moon is full. No vehicle can do that. The card says so, and
  says for each vehicle and place whether it could really go there.

What is real, and what is not:

- **Published:** the speed of each vehicle with its source, and what it was measured against. For Starship no top speed is
  published. The 27,900 km/h are worked out from the height of its orbit, 260 km.
- **Real flights:** from launch to arrival, from NASA, ESA and others (`src/core/trip/flown.ts`). Some flew past, others
  stayed in orbit or landed, and the list says which.
- **Left out:** corrections on the way, the pull of other planets, and braking at the end. It is not the plan of a mission.
  Starship has never left the orbit of the Earth, and would first have to be filled up there.
- **True to scale:** every size, distance and time. The film is slow next to the Earth and next to a planet, the Sun or
  the Moon at the end, and leaps across the gap (`src/core/trip/pace.ts`).
- **The far places:** real distances of today. In the time that such a way takes, the stars would move on, and space would
  grow. Nothing that leaves now could get to where the oldest light comes from.
- **Drawn for motion only:** the lights that run past a vehicle.
- **Models:** built from published measures and drawn after pictures (`src/scene/machines`). What is not known, such as the
  height of ThrustSSC or the inside of Starship's skirt, is an estimate. An extra light from the camera shows them.
- **Will age:** Starship's flights, the records, and where Voyager 1 is, were read in December 2026.

## Visitors from other stars

"Visitors from other stars" under Stories follows ’Oumuamua, Borisov and 3I/ATLAS, all three together or one at a time.
Each comes in between the stars, falls past the Sun and leaves for good, on its real path and dates. The bar at the bottom
moves through that part. The clock runs fast while little happens, and nearly stops for the close looks. It is given back at the end.
As bodies they are in the list under "From other stars", from 1800 to 2200.

- **Computed:** the paths, from the orbits of JPL ([accuracy](accuracy.md)). Dates stand on them, white marks where they are
  fastest, and thin lines go to the plane in which the Earth moves: blue from above, orange from below.
- **The push:** ’Oumuamua drifted off the path that gravity alone would give it. The ring where it would be
  otherwise comes from the push that JPL fitted (`src/core/visitors/push.ts`). It is only shown for the 75 days from its
  discovery to the last look, because nobody knows what happened after.
- **Not known:** what any of them looks like. ’Oumuamua is drawn as the disc that fits its light best in one study
  (Mashchenko 2019), and tumbles around the direction given there, with the beat of 7.34 hours that was seen in it. How far it
  leans is an example, for which its light swings as much as it did. A cigar fits almost as well. Borisov is only known to be 0.4 to
  1 km wide, and does not turn. 3I/ATLAS has the size that its light and heat give, 2 to 3 km on average, and is drawn twice as long as wide. One study of how its gas pushed it finds only about 1 km. All
  bumps, pits and colours are made up, and so is the axis of 3I/ATLAS.
- **The second bright spot** next to Borisov in March 2020 was probably a cloud of boulders that came off (Jewitt et al. 2020). It is
  drawn where Hubble saw it, 230 km to the south on the sky (`src/core/visitors/secondSpot.ts`).
- **The light that flickers:** the chart on the card of ’Oumuamua is worked out from the drawn disc, for a dark surface
  (Muinonen & Lumme 2015, `src/core/visitors/flicker.ts`). It swings as far as the real one, but more evenly.
- **Tails:** computed as for other comets, see [comet tails](#comet-tails), and much brighter than they are. In July 2025 the dust of
  3I/ATLAS stood towards the Sun: large grains that left its warm side at 5 metres per second (Jewitt et al. 2025). By the
  middle of August sunlight had swept it back into a tail (Jewitt & Luu 2025).
- **Will age:** no fourth visitor was known on 23 December 2026. A new one needs elements in
  `tools/ephemeris/small_bodies.json`, an entry in `src/core/bodies/catalog/visitors.ts`, and stages in `src/core/visitors`.

## Apophis in 2029

"Apophis passes the Earth" under Stories follows the asteroid from March 2028 to September 2030. The story has a
path of its own through time (`src/core/apophis/story.ts`): days pass in a second far from the Earth, and three minutes at the
closest point. The clock of the solar system goes along, and gets its old date back at the end.

- **From JPL:** the path of Apophis, orbit 220, and the planned path of OSIRIS-APEX past the Earth (`src/core/apophis/apex.json`,
  target -64). Its brightness follows from the path, the magnitude 19.09 and the slope 0.24.
- **Computed for each city:** when it can be seen without a telescope. It has to be brighter than magnitude 6 and 10 degrees
  high, with the Sun 6 degrees below the horizon. Clouds, haze and city lights are left out.
- **Its tumbling:** the model of Ďurech et al. 2026, which turns freely before and after. For 1.5 days around the
  flyby, the pull of the Earth on its long shape is added up (`src/core/orientation/tumbling.ts`). They do not know how it is turned on
  that day to better than about 20 degrees, so the new spin is one of many possible ones. The push of sunlight is left out.
- **The scare of 2004:** the odds are the published ones. Where the band of 5,000 possible paths lies and how wide it is was not
  published for the first days, so both were chosen to give those odds (`src/core/apophis/scare.ts`). Each line is a hyperbola around
  the Earth, so far from us it is straight.
- **Its looks:** the shape comes from its changing light and shows no hollows. Boulders, craters and lumps are made up after
  Itokawa.
- **The probes:** simple models. That Ramses hovers 5 km away on the side of the Sun is planned, the exact place is an example. So
  is where OSIRIS-APEX comes down to the ground.
- **Will age:** everything about both missions was read in December 2026.

## Landing sites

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

## Solar eclipses

"Events" lists the eclipses to come. A click goes to just before the shadow arrives. It then moves over
the Earth with the clock, along the path on which the Moon covers the whole Sun or leaves a ring of it.

- **Calculated** from the positions of JPL DE440, for any eclipse from 1800 to 2200 (`src/core/physics/eclipse.ts`).
- **Checked** against NASA's tables: the middle of the path of the eclipses of 2026 and 2027 lies within about 2 km.
- **Uncertain:** after about 2040 a path may lie further east or west, because nobody knows exactly how fast the Earth will
  turn. The card says so.
- **Left out:** the mountains at the edge of the Moon.

## Solar wind and heliosphere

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
  that the Sun moves too slowly for one. Others still expect it (Scherer & Fichtner 2014). The app draws a dim bow wave there and says so.

The Earth has a real bow shock. "Magnetic shield" on its card shows it, with the published formulas
(`src/core/physics/magnetosphere.ts`) in a wind that changes from hour to hour. Those hours are real: 27 days from
October and November 2026, one turn of the Sun, from the OMNI archive ([tools/solarwind](../tools/solarwind/README.md)). On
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
- **Venus and Mars:** sunlight matters more than gusts. The shock of Mars stands 11% further out when it is closest to the Sun (Mars
  Express), and that of Venus 12% further out when the Sun is active (Pioneer Venus).
- **Jupiter:** needs about three hours to follow the wind. What goes on inside moves its edge as well, which is not shown.
- **Saturn:** also beats once per turn, by a tenth of its distance (Cassini). When in each turn is an example.
- **Uranus:** its sides open and close as the tilted field turns. How far comes from a computer model.
- **Neptune:** dips when a magnetic pole turns towards the Sun, as Voyager 2 saw. A later computer model finds the opposite.

## Magnetic fields

Pick the Sun or a planet, and then "Magnetic field" on its card (`F` switches the fields off). Lines
leave a body where they are orange and return where they are blue, and the lights on them run the way a compass
needle points. They turn with the body.

- **Measured:** Mercury (MESSENGER), Earth (IGRF-14, back to 1800), Jupiter (Juno), Saturn (Cassini), Uranus and
  Neptune (Voyager 2). The lines are traced through the published models (`src/core/physics/planetFields.ts`), as far
  out as the planet's own field rules. The edge and the bow shock follow the wind, see above.
- **Not certain:** which side the fields of Uranus and Neptune are turned to today. Voyager 2 measured them once, and
  the length of a day was not known well enough to keep count since. Hubble settled that of Uranus in 2025, but the app
  still turns it with the older value, which is 28 seconds shorter.
- **No global field:** Venus and Mars. The Sun's field drapes around them, in a simple model of the flow, and how the
  lines close behind the planet is a sketch. In the south of Mars, small loops stand on old magnetic ground: the
  region is measured, each loop is an example.
- **The Sun:** its poles swap about every 11 years. Their dates and strength are measured from 1981 to 2024. Before
  that the count of sunspots gives the direction, and after that an average cycle is assumed. Up to 2.5 solar radii
  the lines are a potential field, and the wind pulls them straight from there (`src/core/physics/solarField.ts`). The
  number and latitude of the sunspot groups follow the cycle, their places are made up.
- **Between the planets:** the spiral that the Sun's rotation winds, for a wind of 400 km/s (Parker 1958). Pick
  "Field spiral" on the card of the Sun to see it. The streams of the meteor showers are hidden meanwhile.

[tools/magnetism](../tools/magnetism/README.md) builds the coefficients.

## Radiation belts

Pick the Earth, Jupiter, Saturn, Uranus or Neptune, and then "Radiation belts" on its card. The belts are thick
rings with a wedge cut out towards you: orange shows ions, blue shows electrons, lighter means more, and each thin line on the
cut is a step of about three times more or fewer. Around the other planets both kinds fill the same space, so each has a side of
its own. The lines of the magnetic field and the solar wind are hidden meanwhile.

- **Earth, the usual belts:** NASA's models AP-8 (protons above 10 MeV) and AE-8 (electrons above 1 MeV). The fast
  electrons that AE-8 has in the inner belt are left out, because the Van Allen Probes hardly ever found any there.
- **Earth, storms:** the outer belt follows a published model (Shprits et al. 2005, `src/core/physics/radialDiffusion.ts`),
  fed with the Kp index that was measured every three hours. One factor scales it to AE-8. The mean over 2001 to 2010
  then agrees with AE-8 within about a factor of two from 3.5 to 6.6 radii. On a single day it can be off by ten.
  Where Kp was not measured, that of the same time one or more solar cycles of 11 years away serves as an example, and the card
  names its date.
- **Edge of the cold plasma**, the green dashes: 5.6 radii less 0.46 for each step of the highest Kp of the last day
  (Carpenter & Anderson 1992).
- **Three extra belts** that one storm left behind, in October 2003, September 2012 and May 2024. Where they were and
  for how long was measured. How strong they were is an estimate.
- **South Atlantic Anomaly:** AP-8 in the Earth's real field, 500 km up. It moves west by 0.3 degrees a year.
- **Other planets:** where the belts and the gaps of moons and rings are was measured, by spacecraft from Pioneer to
  Juno and Cassini, and at Uranus and Neptune only once, by Voyager 2. How strong the belts are compared with each other is an estimate,
  and they never change. Inside 4.7 radii of Uranus nothing was measured, so its belts fade out there.
- **The trap** is a bar magnet that is tilted and off the middle, as the measured fields say
  (`src/core/physics/radiationBelts.ts`).
- **Radio light of Jupiter**, in pink: worked out from the number of electrons and the square of the field.
- **Moving clouds** are made up to show the drift. They go around the planet the right way round, at the real speed as long as
  the clock is slow enough to follow them, and faster further out, which draws them into spirals.
- **Two single particles** are examples. Their swing from pole to pole is shown slower, and their circles are far wider than
  in reality.

[tools/radiation](../tools/radiation/README.md) builds the data of the Earth.

## Lagrange points

"Lagrange points" on the card of the Earth, the Moon, Mars, Jupiter, Saturn, Uranus or Neptune. The view turns with the
two bodies, so that the five points stand still.

- **Computed:** the points, and the map of the forces around them, for two bodies on circular orbits around each other. The
  masses are those of DE440.
- **Real paths:** the spacecraft at L1 and L2 from JPL Horizons, and the Trojans of five planets from the JPL Small-Body
  Database, followed from 1800 to 2200 with the pull of all planets. Of Jupiter's more than 15,000 the 495 with the best known orbits
  are shown. The asteroid cloud of the other views uses the same paths.
- **Dates:** JPL plans some of the spacecraft only days ahead. The view next to the Earth may start up to 200 days back, to show whole loops.
- **Examples:** the grains that are let go next to L1 and L2, and those that stay around L4 and L5 of the Moon. They
  feel only the two bodies. In truth the Sun disturbs things around the Moon's points.
- **Ideal orbits:** the two loops at the Moon, from JPL's list of periodic orbits. They stand for the kinds of orbit
  that CAPSTONE and the Chinese relay satellites use, not for their real paths.

[tools/lagrange](../tools/lagrange/README.md) follows the Trojans.

## Plasma bursts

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

## Weather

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

## Active moons

Pick Io, Enceladus or Triton, and then "Volcanoes" or "Geysers" on its card. `U` switches them off
together with auroras and meteors.

- **Io, measured:** 75 glowing spots that the Keck and Gemini telescopes saw from 2013 to 2018, and 20 plumes that
  spacecraft saw, with place, height and width (`src/core/plumes/io.ts`). "Past" under Events goes to the days on which
  Voyager 1 and New Horizons saw them.
- **Io, example:** which plumes are active on all other dates. Nobody watches them all the time. Each is active as often as
  the visiting spacecraft found it so, which makes about nine at once. The brightness of the lava lake Loki Patera
  repeats the round of 481 days that Juno watched from 2022 to 2024.
- **Enceladus, measured:** the place and lean of 100 geysers, from Cassini's pictures. The spray is three to four times as bright
  on the far side of the orbit as on the near side. The curve in between is drawn by hand, and changes over years are left out.
- **Triton, measured:** two dark columns, 8 km high, with clouds that drift over 100 km to the west, as Voyager 2 saw them in 1989. Nobody has been there since. They are drawn on other dates while the Sun stands far enough south, as an example.
- **Physics:** the grains fly as gravity asks, in true time up to 2, 10 and 20 minutes per second. On Io the calculated speeds
  match the published 0.5 km/s of Prometheus and 1 km/s of Pele (`src/core/plumes/ballistics.ts`).
- **Checked:** where the Sun stands over each moon against JPL Horizons, to 0.01 degrees, and the times at which Enceladus is
  closest to Saturn and farthest from it.
- **Invented:** threads and puffs, how bright each jet is compared with the others, and colours. The lava shines in
  infrared, and all plumes are drawn brighter than they are. The strongest output of Enceladus is drawn twice as bright as
  the weakest, not four times.

## Story of the Moon

"Story of the Moon" under Stories goes from the collision that the Moon probably came from to its last total eclipse of
the Sun.

- **Measured:** how fast the Moon drifts away today, 3.83 cm a year (Williams & Boggs 2016). How far it was when eight old
  rocks were laid down, from layers of the tides or the wobble of the Earth's axis (collected by Farhat et al. 2022).
  Where its basins are and how large (Neumann et al. 2015), and in which order they came (Fassett et al. 2012).
- **Published computation:** distance, length of the day and tilt over the past 4.4 billion years, from AstroGeo22 (Farhat et
  al. 2022).
- **Computed here:** the collision, as 80,000 pieces of rock and iron over 17 hours, and then how the debris
  gathers into one Moon within 121 days. It has 95% of the mass of the real one. That is the closest of eight tries from
  slightly different moments, whose largest moon had 32% to 95%. Other computations need 100 years for it, or only hours.
- **Not settled:** when it happened (4.35 to 4.53 billion years ago are argued for), and why the rocks of the Moon and the
  Earth are so alike.
- **Our own simple sums:** the first few million years of the drift, and the future, which keeps today's pace. The Moon's full
  shadow then begins to miss the Earth after about 620 million years, as published.
- **A sketch:** how both planets looked, cracks and crust on the melt, drops, dust, vapour and the arms of the disc, the
  first seas and lands, each rock that falls on the Moon and what it throws up, and the order in which lava filled each sea. Basins without a date are spread evenly between
  those with one.
- **Shown larger or slower:** laps of the Moon and turns of the Earth are slowed. While the whole orbit is in view, both are
  drawn eight times too large. The bulge of the seas is drawn millions of times too high.

[tools/moon](../tools/moon/README.md) computes the collision and builds the data.

## Earth through time

"Earth through time" under Stories shows the Earth from space, from the first solid grains 4,567 million years ago to
the lights of today, in 18 stages and seven and a half minutes. The card has about 95 dated steps, each with its source,
and `src/core/earth/events.ts` holds them.

- **Published maps, 540 million years ago to today:** heights of land and sea floor every five million years (Scotese and
  Wright 2018), moved from one map to the next by a plate model. Rain and warmth come from a climate
  model (Li et al. 2022), the mean temperature on the card from Scotese et al. 2021, and the ice of the last 80,000
  years from Gowan et al. 2021.
- **A published plate model, back to 1.8 billion years ago:** where the continents were (Cao et al. 2024). Their coasts,
  mountains and heights are made up before 690 million years ago, and rough up to 540.
- **Made up:** everything older. No map can exist, because next to nothing is left of that ground.
- **The impact, second by second:** an asteroid of 14 km at 12 km/s, and a wave that goes around the Earth in two days (Range et
  al. 2022). When the wave gets where is computed from the depth of the sea of that time. The rock that it throws up flies on real ellipses. When the cloud of dust closes follows Morgan et al. 2022.
- **Computed from these:** where it is green or dry, by the rules of Köppen; how much water the rivers carry and where they
  run; and the lakes along the ice of the last ice age. Ridges, small bays and valleys are added to the smooth maps. They
  show what such land looks like, not where each valley lay.
- **Flowing into each other:** what takes a blink in this story, such as the return of the ice, is spread over some
  seconds around its date (`softLookAt`). A jump on the time bar dissolves from one Earth into the other.
- **Sketched:** steam, haze, lava, fires, and the ice ages before 80,000 years ago, which look like the last one.
  Before 700,000 years ago only their mean is shown. Clouds are those of today, moved by the winds. The asteroid's shape,
  its trail, the flash and the cloud of fire are sketches, too.
- **Left out:** the turning of the Earth, which would be a blur, the Moon, and the crash that made it, which "Story of the Moon" shows.

Names move with the land they stand on. [tools/earth](../tools/earth/README.md) builds the maps.

## Phobos becomes a ring

"Phobos becomes a ring of Mars" under Stories follows the larger moon of Mars down to the distance at which Mars pulls
it apart, the Roche limit.

- **Measured:** its orbit, size and mass, and how fast it sinks: about 4 cm a year (Lainey et al. 2021). Many pages say
  2 cm, which is what comes out when half of its measured speed-up is taken for all of it.
- **Calculated:** the way down, with a tide that grows as Phobos comes closer, takes 31 million years here. Published
  studies say 20 to 40 million.
- **Computed:** Phobos as 4,905 loose boulders that pull on each other, touch and rub. Half is gone at 2.14 radii of Mars.
  Agrusa and Michel 2026 found about 2.09 with a finer computation. It sinks 22 km on each lap there, or it could not be
  computed; the real pace is about 16 cm a year by then.
- **Assumed:** that nothing glues the boulders together. If something does, larger pieces hold out longer.
- **A sketch:** the gravel between the boulders, the bands of the ring, how it widens and rains down, within the
  published 1 to 100 million years. The falling rubble and the ring are drawn brighter than they may be.
- **Shown slower:** laps around Mars, which would be a blur.

[tools/tides](../tools/tides/README.md) computes the break-up.

## A comet hits Jupiter

"A comet hits Jupiter" under Stories follows Shoemaker-Levy 9 from May 1992 to summer 1995, in nine stages and
168 seconds.

- **Measured:** the ways of the pieces (JPL Horizons: five from October 1992, all from May 1994), when most of them hit
  (Chodas & Yeomans 1996), the heat and size of the fireball of piece G (Chapman 1996), the height of the plumes, the size
  of the marks and the pace of the dark ring.
- **Worked out from the orbits:** earlier places of the other pieces, where all of them hit, and when five of them hit.
- **Computed:** the break-up, as 7,407 pieces of rubble that pull on each other and collide. Size and density follow
  Asphaug & Benz 1996. Which clump became which piece is not known. And the fireball of piece G, as gas in three
  dimensions with 2 × 10²⁰ joules, a value in the middle of the estimates. The other pieces borrow it.
- **An example:** the clouds around the place, folded like those that Juno photographs near the poles.
- **A sketch:** the shape of the comet before that, the rubble of piece G and its trail, the streaks in the plumes, and how
  winds draw the marks out into a belt.
- **Drawn brighter:** the clouds of dust around the pieces. The heated air is orange, though it shone in infrared light.
- **Two clocks:** the date is that at Jupiter. The Earth saw everything about 43 minutes later, and the card says when.

## DART hits an asteroid

"DART hits an asteroid" under Stories goes from the launch in November 2021 to Hera's pictures of November 2026, in twelve
stages and 210 seconds.

- **Measured:** the ways of DART, LICIACube, Hera and the asteroids (JPL Horizons), the speed, time and place of the impact
  (Daly et al. 2023), the orbit of Dimorphos before and after (Naidu et al. 2024), and the direction and width of the cone.
- **Drawn:** both asteroids, with the measured length, width and height and the measured numbers of boulders, but at
  random places, and made-up hills. The shape models of the DART team are not used.
- **A sketch:** vapour, splinters and streams of dust in the first seconds, of which no close picture exists, and how the
  first hole becomes the flat crater that Hera saw.
- **Computed:** how the solar arrays meet the two boulders, how fast the hole opens and the rubble leaves (Housen &
  Holsapple 2011, Cheng et al. 2024), and the tail, from the push of sunlight on grains (Li et al. 2023).
- **Not known yet:** how deep the crater is and how Dimorphos tumbles. The story shows an example and says so.
- **Shown slower:** the impact, up to 7,000 times. The card says how much.

[tools/collisions](../tools/collisions/README.md) computes the ways, the break-up, the fireball, the
clouds and the shapes.

## Auroras

The ring of auroras follows the Earth's real magnetic field, which moved over the centuries, and the Sun. How far
it reaches depends on the magnetic activity of the date (`src/core/physics/aurora.ts`).

- **Measured:** the activity (Kp) for every three hours from October 1957 to 20 July 2025. On other dates the app
  assumes an ordinary level, Kp 2, and says so.
- **Modelled:** the ring, by a published fit to many years of observations. The strongest storms follow NOAA's table instead.
- **Invented:** the folds of the curtains. Daylight hides them, as it does in reality.

[tools/aurora](../tools/aurora/README.md) builds the data.

## Comet tails

Pick a comet, and then "Tails" on its card. If the comet is far from the Sun, the clock goes to
25 days before its closest passage. The dust is followed on its own orbits (`src/core/physics/cometTails.ts`):
sunlight takes away part of the Sun's pull, more so for small grains, and that bends the tail. The gas is
carried by the solar wind. Lengths come from formulas fitted to visual observations, good to about 30 percent. Those of
67P, Borisov and 3I/ATLAS are scaled to a tail that was measured, because the formulas gave far too little.
Hale-Bopp's come out at 16 to 28 degrees on the sky of 1 April 1997, where observers saw 20. Encke has no dust tail, and
67P and Borisov none of gas, because none was seen. The strands, the bands and the waves are examples.

Close to 67P, jets of dust rise from its day side while the Sun warms it, as they did for Rosetta. From which places, and how
bright, is made up. They bend because the comet turns while the dust flies, at 8 m/s.

## Meteor showers

A comet leaves dust along its orbit, and once a year the Earth runs through it. Near the date of a shower, the
view of the inner planets (`1` key) shows its stream on the measured mean orbit of the grains
(`src/core/physics/meteors.ts`). Closer to the Earth you see the meteors: where they hit, their direction, speed
and heights follow from the same orbit, and there are more of them in stronger showers.

- Each stream is as wide as its shower lasts. The place of a single grain is an example.
- Rates are those of an ordinary year. Outbursts, such as the Leonids of 1833 and 1966, are not included.
- From afar the streaks are drawn longer than they are, because real ones would be too small to see.
- The slope and heights of the Draconids were not found and are estimates.

## Shapes

Planets are drawn with their real flattening. That is hard to see on the Earth, which is only 0.3% wider at the
equator, and plain on Saturn, at 10%. Asteroids and small moons use three measured axes. Comet 67P is drawn with its
real two lobes, as measured from Rosetta's pictures (5,678 plates, about 100 m each), and they cast shadows on each
other. Apophis has the shape that
follows from its changing light. The three visitors from other stars have bumps and pits that are made up. No other body
is lumpier than its three axes yet, so Eros, for one, is too smooth.

## Maps of Io, Europa, Titan and Pluto

These four are mosaics of spacecraft pictures, joined by the USGS and NASA. What was never photographed is left plain
instead of being made up: the far south of Pluto and Europa, and a few patches on Titan. The USGS filled in Io's poles.
Titan is drawn as infrared light shows the ground, because to the eye it is a plain orange ball. The card says
this for each of them.
