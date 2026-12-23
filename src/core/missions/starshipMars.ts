import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { Mission } from '@/core/missions/Mission.ts';
import { MARS_BASE } from '@/core/missions/marsBase.ts';
import { BASE_PACE, MARS_LANDING } from '@/core/missions/starship.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

const utc = (time: string): number => utcMsToTdb(Date.parse(`2031-${time}Z`));
const later = (tdb: number, seconds: number): number => tdb + seconds / SECONDS_PER_DAY;

/** These come from tools/missions/starship.py, which prints them. */
const FILLED = utc('02-06T07:48:00');
const DEPARTURE = utc('02-06T12:00:00');
const DEPARTED = later(DEPARTURE, 270);
/** Where the air begins, 125 km further out than the ground at the equator. */
const ENTRY = utc('09-08T13:56:52.4');
const LIGHTS = later(ENTRY, MARS_LANDING.fall);
const TOUCHDOWN = later(LIGHTS, MARS_LANDING.touchdown);
/** Days by which a moment lies inside of its path, whose ends are rounded here. */
const INSIDE = 1e-7;

/** Seconds of the base are counted from the landing. */
const base = (seconds: number): number => later(TOUCHDOWN, seconds);
const film = (from: number, to: number): number => (to - from) / BASE_PACE;

/** The rest of the fleet, km ahead, to the left and above. They leave one after the other. */
const FLEET = [
  { id: 'ship-2', at: [-0.16, 0.13, 0.02], lights: -86 },
  { id: 'ship-3', at: [0.17, 0.2, -0.03], lights: -62 },
  { id: 'ship-4', at: [-0.05, 0.34, 0.05], lights: -41 },
  { id: 'ship-5', at: [0.3, 0.42, 0.01], lights: -20 },
] as const;

/**
 * A flight that SpaceX wants to make, and that nobody has flown. The steps are those that SpaceX has shown. The dates,
 * the paths, the way through the air and the place are worked out for this example.
 */
export const starshipMars = new Mission({
  id: 'starship-mars',
  name: 'Mars base',
  title: 'Starship to a Mars base',
  launch: DEPARTURE,
  end: base(MARS_BASE.end),
  planned: {
    asOf: 'December 2026',
    hoped:
      'SpaceX offers cargo flights from 2028 at the earliest. In December 2026 Elon Musk said that the first landing will probably come within five or six years, without people.',
  },
  craft: [
    {
      id: 'mars-starship',
      phases: [
        { from: FILLED, look: 'starship', name: 'Starship' },
        { from: ENTRY, look: 'starship-entry', name: 'Starship' },
        { from: LIGHTS, look: 'starship-landing', name: 'Starship' },
        { from: TOUCHDOWN, look: 'starship-landed', name: 'Starship' },
      ],
      burns: [
        [DEPARTURE, DEPARTED],
        [LIGHTS, TOUCHDOWN],
      ],
      rest: {
        ...{ on: 'mars', of: 'mars-starship', at: TOUCHDOWN - INSIDE },
        ...{ from: TOUCHDOWN, to: Infinity, aloft: true },
      },
    },
    ...FLEET.map(({ id, at: [x, y, z], lights }) => ({
      ...{ id, phases: [{ from: FILLED, look: 'starship' as const, name: 'Starship' }] },
      burns: [[later(DEPARTURE, lights), DEPARTED] as [number, number]],
      beside: {
        ...{ of: 'mars-starship', around: 'earth' },
        places: [
          [FILLED, [x, y, z]],
          [later(DEPARTURE, lights), [x, y, z]],
          // As fast as six engines push a full ship at first.
          [later(DEPARTURE, lights + 90), [x + 13, y, z]],
        ] as [number, [number, number, number]][],
      },
    })),
    {
      id: 'mars-tanker',
      phases: [{ from: FILLED, look: 'tanker', name: 'Tanker' }],
      burns: [],
      beside: {
        ...{ of: 'mars-starship', around: 'earth' },
        places: [
          [FILLED, [0, 0, 0.0104]],
          [utc('02-06T11:34:00'), [0, 0, 0.0104]],
          [utc('02-06T11:39:00'), [0.02, -0.01, 0.045]],
          [utc('02-06T11:52:00'), [0.6, -0.1, 0.2]],
          [DEPARTURE, [3, -0.4, 0.8]],
        ],
      },
    },
    {
      id: 'mars-base',
      phases: [{ from: LIGHTS, look: 'mars-base', name: 'Mars base' }],
      burns: [],
      rest: { on: 'mars', of: 'mars-starship', at: TOUCHDOWN - INSIDE, from: LIGHTS, to: Infinity },
    },
  ],
  stages: [
    {
      id: 'fleet',
      name: 'Fleet',
      start: utc('02-06T11:20:00'),
      seconds: 26,
      beats: [
        [6, utc('02-06T11:34:00')],
        [13, utc('02-06T11:39:00')],
        [21, utc('02-06T11:52:00')],
      ],
      craft: 'mars-starship',
      center: 'earth',
      text: 'Upcoming: nobody has flown this yet. Starships are to wait in orbit while tankers fill them. The way to Mars opens about every 26 months, so many are to leave together. This example shows five, in the opening of early 2031.',
    },
    {
      id: 'departure',
      name: 'Departure',
      start: later(DEPARTURE, -95),
      seconds: 26,
      beats: [
        [13, DEPARTURE],
        [20, later(DEPARTURE, 110)],
        [24, DEPARTED],
      ],
      craft: 'mars-starship',
      center: 'earth',
      text: 'One after the other they light their engines, and leave the Earth. In this example ours burns for four and a half minutes, and is then 3.7 km/s faster.',
    },
    {
      id: 'cruise',
      name: 'Seven months',
      start: utc('02-06T18:00:00'),
      seconds: 18,
      craft: 'mars-starship',
      center: 'sun',
      text: 'They coast around the Sun. SpaceX speaks of a trip of about six months. This example takes seven, so that it arrives in daylight.',
    },
    {
      id: 'arrival',
      name: 'Mars ahead',
      start: later(ENTRY, -6 * 3600),
      seconds: 16,
      beats: [
        [8, later(ENTRY, -2400)],
        [14, later(ENTRY, -120)],
      ],
      craft: 'mars-starship',
      center: 'mars',
      text: 'Starship is not to brake into an orbit first. It aims at the edge of Mars, and dives straight into the air.',
    },
    {
      id: 'entry',
      name: 'Through the air',
      start: later(ENTRY, -20),
      seconds: 34,
      beats: [
        [1.5, ENTRY],
        [7, later(ENTRY, 75)],
        // It rolls from its back on to its belly, and has time for that.
        [11.5, later(ENTRY, 102)],
        [18, later(ENTRY, 195)],
        [21, later(ENTRY, 225)],
        [27, later(ENTRY, 312)],
      ],
      craft: 'mars-starship',
      center: 'mars',
      text: 'SpaceX expects 7.5 km/s here, and on this path it is 6.5. The air has to take away almost all of that. In this example Starship lies on its back at first, so that the air holds it down. The black tiles on its belly are to stand the heat.',
    },
    {
      id: 'landing',
      name: 'Landing',
      start: later(LIGHTS, -9),
      seconds: 34,
      beats: [
        [6, LIGHTS],
        [13, later(LIGHTS, 7)],
        [28, TOUCHDOWN],
        [31, base(4)],
      ],
      craft: 'mars-starship',
      center: 'mars',
      text: 'The air alone cannot stop it. The engines light, swing it upright, and brake it for 40 seconds, a number that Elon Musk named in 2017. The place is an example in Arcadia Planitia: flat ground, with signs of ice not far below it.',
    },
    {
      id: 'robots',
      name: 'Robots first',
      start: base(MARS_BASE.robots),
      seconds: film(MARS_BASE.robots, MARS_BASE.fuel),
      craft: 'mars-starship',
      center: 'mars',
      when: 'After the first landings',
      facts: [
        ['Cargo on one ship', 'about 100 t, in a study of 2022'],
        ['Between two ships', 'about 1 km, in the same study'],
        ['Ice', 'probably some tens of centimetres down'],
      ],
      text: 'The first ships are to come without people. In 2025 Elon Musk wanted to send human-like robots first. Here they unload the ship, lay out solar cells, and look for ice below the ground.',
    },
    {
      id: 'fuel',
      name: 'Making fuel',
      start: base(MARS_BASE.fuel),
      seconds: film(MARS_BASE.fuel, MARS_BASE.crew),
      craft: 'mars-starship',
      center: 'mars',
      when: 'Perhaps before people come',
      facts: [
        ['Oxygen for one ship', '933 t, in a study of 2022'],
        ['Methane for one ship', '267 t'],
        ['Power', '1 to 10 MW, a rough guess of Elon Musk in 2019'],
      ],
      text: 'Water from the ice and carbon dioxide from the air are to become methane and oxygen. That is to be the fuel for the way home. A study counts 1,200 t for one ship, and it takes a lot of power to make that.',
    },
    {
      id: 'crew',
      name: 'First people',
      start: base(MARS_BASE.crew),
      seconds: film(MARS_BASE.crew, MARS_BASE.city),
      craft: 'mars-starship',
      center: 'mars',
      when: 'Two years later or more',
      facts: [
        ['People on one ship', '10 to 20, in a study of 2022'],
        ['The way opens', 'about every 26 months'],
      ],
      text: 'People are to follow in a later opening, if the landings work. SpaceX says that they first look at what is there, prepare landing places, set up power, and build homes. The look of all that is made up here.',
    },
    {
      id: 'city',
      name: "SpaceX's goal",
      start: base(MARS_BASE.city),
      seconds: film(MARS_BASE.city, MARS_BASE.end),
      craft: 'mars-starship',
      center: 'mars',
      when: 'No fixed date',
      facts: [
        ['People', 'more than a million'],
        ['Cargo', 'millions of tonnes'],
        ['Ships', 'several thousand'],
        ['Elon Musk expects', 'more than 20 years'],
      ],
      text: 'SpaceX’s goal is a city with more than a million people that needs nothing from the Earth. In 2026 Elon Musk hoped to begin in about five to seven years. A study of 2024 found that not even a first flight there and back works out yet. The picture is a guess.',
    },
  ],
  marks: [
    { tdb: DEPARTURE, label: 'Departure' },
    { tdb: TOUCHDOWN, label: 'Landing on Mars' },
  ],
});
