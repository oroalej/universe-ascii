# Space missions

Builds the paths of the missions that the app replays: Apollo 11, Cassini with Huygens, Rosetta with Philae, and Artemis II,
and two that nobody has flown yet: Starship to a Moon base and to a Mars base. They go to `apollo-11.bin`, `cassini.bin`,
`rosetta.bin`, `artemis-2.bin`, `starship-moon.bin` and `starship-mars.bin` in `public/data/ephemeris`, and to the section `missions`
of its manifest.

What goes in:

- `apollo-11.json`: positions, speeds and times from NASA SP-4029, "Apollo by the Numbers", and the last two minutes of the
  landing as they were read out loud (Apollo 11 Lunar Surface Journal).
- `artemis-2.json`: times, heights and speeds of the climb, the first burns and the return of Artemis II, each with its source.
- `starship.json`: what is published about Starship and its plans, and what was chosen for the two examples, each with its source.
- `states`: positions and speeds of Cassini (-82), Rosetta (-226) and Orion (-1024) from
  [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/), in km and km/s on ICRF axes. `*-cruise.csv` counts from the centre of
  mass of the solar system, the others from Saturn and from the comet, and `artemis-2.csv` from the Earth, or from the Moon where
  its last column says so.
- `landers.json`: where and when Huygens and Philae were let go and came down, each with its source.

How the gaps are closed: `paths.py` lets gravity carry a craft from one state to the next, and spreads what is left over evenly
between them. Around the Sun that is done with ASSIST, see [the ephemeris tools](../ephemeris/README.md). `apollo.py` does the
climb, the burns, the landing and the way back up, `artemis.py` the hours that Horizons does not have, and `flight.py` what both
have in common, such as the fall of a capsule through the air. That uses the U.S. Standard Atmosphere 1976 and the drag, lift
and weight of the capsule. How it rolled to steer with its lift is not published, so the script looks for the least change of it
that ends at the right time and place, with no more load than was measured. `starship.py` has no states to start from. It works
out the flight to the Moon backwards from the landing, and the one to Mars from both ends: the opening between the planets
first, then the way out of the orbit around the Earth, and the way through the air, on which the ship rolls to steer to its
landing place. Cassini goes on for 330 s after its last signal, with gravity alone. The app turns the Earth, the Moon, Titan and
the comet by itself, so `app_values.mjs` asks it where the launch pad and the landing sites were.

```sh
node tools/missions/app_values.mjs /tmp/missions
python tools/missions/build_missions.py /tmp/missions
```

`--only cassini` builds a single mission. The scripts print how far the paths had to be bent. Positions from Horizons that
were left out on purpose are in `tests/fixtures/horizons-missions.json`; `tests/missions.test.ts` compares them.

After a change of the rotation of comet 67P (`later` in `src/core/bodies/catalog/small-bodies.ts`), check that Rosetta still
ends a few metres above the ground.

`build_coast.py` makes `public/data/textures/cape-canaveral.webp`, the coast around the launch pad, from `land-10m.json` of the
npm package `world-atlas` 2.0.2 (Natural Earth, public domain).

To add a mission: states here, a function in `build_missions.py`, the story in `src/core/missions`, the views in
`src/app/missionShots.ts`, the models in `src/scene/missionModels.ts`, and the notes in `src/ui/missionNotes.tsx`.
