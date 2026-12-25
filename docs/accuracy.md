# Accuracy

How far the app is from published values, and what it leaves out.

## Compared with published values

Differences from JPL's own values, measured when the data was built. The tests keep a sample of them fixed.

| Body                                        | Source                       | Largest difference                                 |
| ------------------------------------------- | ---------------------------- | -------------------------------------------------- |
| Sun, Moon, planets                          | JPL DE440, refitted          | 0.32 km from DE440                                 |
| Moons other than ours                       | Published theories and fits  | 0.4% of the orbit radius, checked 1950 to 2050     |
| Main-belt and trans-Neptunian bodies        | DE441 and n-body integration | under 300 km                                       |
| Halley, Hale-Bopp, Apophis, Eros            | N-body integration           | 51 km                                              |
| Encke                                       | N-body integration           | about 1,600 km                                     |
| 67P/Churyumov-Gerasimenko                   | N-body integration           | 25 km in 2015, up to 270,000 km near 1984 and 2050 |
| ’Oumuamua, Borisov, 3I/ATLAS                | N-body integration           | 2 km from 2014 to 2028, 140 km by 1800 and 2200    |
| Telescopes beyond the Earth's orbits        | Horizons states, integrated  | 7 km (SOHO) to 830 km (Herschel), except below     |
| Kepler, Spitzer                             | Horizons states, integrated  | 3,400 km and 25,900 km                             |
| Voyager 1, 2                                | Horizons states, integrated  | 23,000 km in 1983, 2,400 km                        |
| Other probes                                | Horizons states, integrated  | under 740 km                                       |
| Craft at L1 (ACE, Wind, DSCOVR, IMAP), Lucy | Horizons states, integrated  | 20 km (Lucy) to 330 km (IMAP)                      |
| Cassini in its replay                       | Horizons states, joined      | 31 km between the planets, 17 km at Saturn         |
| Rosetta in its replay                       | Horizons states, joined      | 131 km between the planets, 0.4 km at the comet    |
| Apollo 11 in its replay                     | NASA SP-4029, joined         | 0.1 km, for the one position that Horizons has     |
| Artemis II in its replay                    | Horizons states, joined      | 42 km, on the day after a burn on the way out      |
| Space stations, satellites                  | SGP4, fitted to Horizons     | 1.2 km (Chandra 33 km) on 21 and 22 Dec 2026       |
| Dimorphos, which DART hit                   | Published orbits, integrated | under a metre before the impact, 16 metres after   |
| Pieces G and K of Shoemaker-Levy 9          | Horizons states, integrated  | 9,400 km in 1993, 31 km three days before Jupiter  |
| DART, LICIACube                             | Horizons states, integrated  | 3,500 km on the way, under a metre at the asteroid |
| Hera                                        | Horizons states, integrated  | 3,300 km, and about 5,000 km when it passed Mars   |

Apophis passes the Earth in 2029 within 1 km of where Horizons has it (`tests/fixtures/horizons-apophis-flyby.json`), and its
brightness is within 0.05 magnitudes. The planned path of OSIRIS-APEX is within 40 km
(`tests/fixtures/horizons-osiris-apex.json`).

The paths of the solar eclipses of 2026 and 2027 lie within about 2 km of NASA's tables.

On a birthday, the Sun, the Moon and the planets lie within 0.001 degrees of Horizons as seen from the Earth, and within
0.02 degrees above the horizon of a city. Each is in the constellation that Horizons names.

Horizons has no stars or galaxies. The tests compare them with other published measurements instead:

| What                                              | Compared with                          | Largest difference           |
| ------------------------------------------------- | -------------------------------------- | ---------------------------- |
| Partners of Alpha Cen, Sirius, Procyon            | Measured angles and gaps, 1995 to 2019 | 0.03 arcseconds, 0.3 degrees |
| Places and distances of six stars                 | Values quoted from Gaia                | 3 arcseconds, 1.5%           |
| Transits of the seven TRAPPIST-1 planets          | Agol et al. 2021                       | 2.1 hours                    |
| Directions of 12 galaxies and 6 nebulae           | Published galactic coordinates         | under 0.6 degrees            |
| Two neutron stars, from 24 waves per second on    | Abbott et al. 2017, about 100 s        | 4 seconds                    |
| Jet of GW170817 on the sky, days 75 and 230       | Mooley et al. 2022                     | 0.7 thousandths of an arcsec |
| Age of the universe, distance of the oldest light | Planck 2020                            | 0.1%                         |
| Furthest place that light can still get to        | arXiv 2507.09322, for Planck 2020      | 0.1%                         |
| Arrival of 15 messages to the stars               | Zaitsev 2006                           | 0.9 years                    |
| When five stars see the Earth cross the Sun       | Kaltenegger & Faherty 2021             | 6 years, or 3%               |
| Dark disc for eyes that fall into a black hole    | Riazuelo 2019, arXiv 1911.02190        | 0.06 degrees                 |
| When the tide of a black hole starts to hurt      | Gott & Freedman 2003                   | 0.2 thousandths of a second  |
| Gas streams at Sagittarius A*, 51 points          | Zhao et al. 2009                       | 1.1 arcseconds, 69 km/s      |
| Four young stars next to it, place on the sky     | arXiv 2606.05521                       | 0.03 arcseconds              |
| Arms behind the centre, seven regions             | Lin et al. 2026                        | 1.2 times their error        |
| Edges of the Fermi bubbles, 30 points             | Su et al. 2010                         | 4.6 degrees                  |
| Edge of the southern eROSITA bubble, on average   | Churazov et al. 2026                   | 5 degrees                    |
| Middles of six star streams                       | galstreams, Mateu 2023                 | 0.1 kpc                      |
| Odds that the Milky Way and Andromeda merge       | Sawala et al. 2025, Wu et al. 2026     | 3 percentage points          |
| Light of the torn star AT2019qiz, all of it       | Nicholl et al. 2020                    | 7%                           |
| Share of its gas that the star loses              | Fit by Nicholl et al. 2020             | 89% instead of 75%           |
| Distance at which Phobos breaks up                | Agrusa & Michel 2026                   | 2.14 radii instead of 2.09   |
| Latitude of West Antarctica 90 million years ago  | Klages et al. 2020                     | 2.6 degrees                  |
| Distance of the Moon 2.46 billion years ago       | Lantink et al. 2022                    | 0.2%                         |
| When total solar eclipses begin to fail           | Meeus, 620 million years from now      | under 5%                     |
| Speed of the Milky Way against the oldest light   | Planck 2020, 565 ± 5 km/s              | 0.1 km/s and 0.3 degrees     |
| How Apophis tumbles after 2029, one swing         | Ďurech et al. 2026, 24.5 to 27.5 hours | 25.2 hours, within that      |
| Energy that 12 flights to Mars and Jupiter need   | NASA TM-2010-216764, JPL 82-43         | 1.2%                         |
| Best days for Mars, December 2028 to July 2029    | NASA TM-2010-216764                    | 1 day                        |

The replays of the space missions meet these published values:

| What                                                | Published  | In the app |
| --------------------------------------------------- | ---------- | ---------- |
| Artemis II: the Earth sets behind the Moon          | 22:41 UTC  | 22:41:45   |
| Artemis II: the Earth rises again                   | 23:22 UTC  | 23:21:45   |
| Artemis II: closest to the ground of the Moon       | 6,545 km   | 6,544.5 km |
| Artemis II: furthest from the ground of the Earth   | 406,771 km | 406,767 km |
| Rosetta: closest to Šteins                          | 803 km     | 803 km     |
| Rosetta: angle between Sun and craft at Šteins then | 51°        | 51.5°      |
| Rosetta: closest to Lutetia                         | 3,168 km   | 3,174 km   |
| Cassini: first flight between Saturn and its rings  | 3,000 km   | 2,946 km   |

Radiation belts and Lagrange points are compared with published values as well:

| What                                              | Compared with                         | Largest difference     |
| ------------------------------------------------- | ------------------------------------- | ---------------------- |
| Lagrange points of the Earth and the Moon         | JPL Three-Body Periodic Orbit Catalog | none in 10 digits      |
| Middle of the Earth's magnet, 1980 and 2000       | SPENVIS                               | 3 km of 489 and 540 km |
| Electrons of the outer belt, mean of 2001 to 2010 | NASA AE-8                             | a factor of 2.2        |

## Known limits

- Galaxies, nebulae and star clusters stand still: they are shown where they are today, on every date.
- The story of the Milky Way and Andromeda shows two possible futures. Nobody knows which one is right, how much gas will be left by then is not known, and exploding stars, black holes and the growth of the universe are left out.
- Stars move in straight lines across the sky, without their motion towards or away from us. Close companions of a star are counted on its card, but only the three pairs above are drawn as two stars.
- The map of nearby stars, the view of the whole Milky Way and the story “Moving through space” are the exception to these points. They have a time scale of their own, on which everything moves.
- In “Moving through space”, the past of the galaxies is worked out from their speeds of today. The pull from outside our group is left out. Galaxies out to 7 Mpc go along with the group, and those further out stand still.
- Planets of other stars drift from their computed places over the years, as far as the measured period is uncertain. Some have no measured date at all, and the card says so.
- Apophis is only shown for 1950 to 2060, Encke and 67P for 1980 to 2060. Their orbits are not predictable enough outside that.
- The replay of Apollo 11 meets the positions that NASA wrote down, but some of them do not quite fit together. In between, the path needs pushes of up to 57 m/s that the ship did not make.
- The first three and a half hours of Artemis II are worked out backwards from the first position that Horizons has, through the burns that NASA listed. The burn to the high orbit lasts 17 minutes in the app, where NASA's own pages give 15 and 20.
- How the capsules of Apollo 11 and Artemis II steered through the air is not published. The app takes a way that starts, slows down and ends as they did, and heights in between can be off by some kilometres.
- The two missions of Starship have not been flown, so there is nothing to compare their paths with. The tests check that they coast with the pull of the Sun, the Earth, the Moon and Mars alone, and that the one to the Moon meets the published speeds, heights and orbits. The one to Mars reaches the air at 6.5 km/s, where SpaceX expects 7.5.
- JPL Horizons puts Rosetta 563 km from the asteroid Šteins, four minutes too early, because the orbit of Šteins is not known well enough. The replay uses the measured time and distance.
- Cassini's way after its last signal ignores the drag of the air.
- Comet 67P turns once in 12.4 hours before September 2015 and in 12.06 hours after that. In reality this changed little by little, so in 2015 and early 2016 the wrong side may face the Sun, and also after 2016.
- The visitors from other stars follow the best orbits of JPL. Those rest on 80 days (’Oumuamua) to under two years of measurements, so that the places decades before and after are far less certain than the table above suggests.
- Moons outside 1950 to 2050 are extrapolated and unchecked.
- Local times of birthdays follow the time zones of the browser. For dates before 1970 those can miss local exceptions.
- Orbits of satellites age quickly, because of air drag and engine burns. A week away from the measurement the six we checked were 1 to 162 km off. Months away, only the height and tilt of the orbit mean anything. They are shown from launch until 2031, and the card says how old the measurement is.
- Paths of telescopes and probes run from a day or so after launch to 2027 or later. After December 2026 they are JPL's forecast. SOHO's and TESS's forecasts end in January 2027, Solar Orbiter is shown from March 2025, Parker from December 2024, SOHO from 2024, TESS from 2026, and Herschel and Planck from the year they were switched off.
- Only spacecraft that JPL Horizons tracks are included. It has no data for Fermi, IXPE, XRISM, Einstein Probe, CHEOPS and Hinode, among others.
- Spacecraft are drawn as simple models. The stations, Hubble, James Webb, the Voyagers and Parker have their main parts in place; the others are generic shapes of the right size.
- In “How long would it take?”, only Starship flies as a real spacecraft would. All other vehicles hold a top speed that most of them reached once, on a straight way. [Solar system](solar-system.md#how-long-would-it-take) says what is real there.
- The city lights are one map of 2016. They are the same for every date after 1882, and absent before.
- Asteroids in the background cloud follow fixed ellipses, without planetary pulls.
- The Earth of the past is a set of models. The further back, the less they agree: another study finds mean temperatures of 11 to 36 °C for the last 485 million years, where the maps used here have 8 to 33. Coasts from before 540 million years ago are not known.
- Brightness is compressed so that Neptune is visible next to the Sun. Bodies too small to see are drawn larger, and the card says by how much; close up, every size is true.
