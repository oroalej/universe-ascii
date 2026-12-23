import type { GoalId } from '@/core/trip/goals.ts';
import { timeText } from '@/core/trip/units.ts';

/** Real flights to the places of the trip, and how long they took. */
export interface RealFlight {
  /** The spacecraft. */
  name: string;
  /** The year of its launch. */
  year: string;
  /** From the launch until it was there, as a text. */
  time: string;
  detail: string;
}

/** Launches of craft that went on to further places. */
const [VOYAGER_1, VOYAGER_2] = ['1977-09-05T12:56', '1977-08-20T14:29'];
const [NEW_HORIZONS, PARKER] = ['2006-01-19T19:00', '2018-08-12T07:31'];

/** The quickest first. Launch and arrival are in UTC. */
const FLIGHTS: Partial<
  Record<GoalId, readonly (readonly [name: string, left: string, came: string, detail: string])[]>
> = {
  moon: [
    [
      'Luna 1',
      '1959-01-02T16:41:21',
      '1959-01-04T02:59',
      'The first craft at the Moon. It was meant to hit it, and missed it by about 6,000 km.',
    ],
    [
      'Apollo 8',
      '1968-12-21T12:51',
      '1968-12-24T09:59:20',
      'The first people at the Moon. No crew has got into an orbit around it faster.',
    ],
    [
      'Apollo 11',
      '1969-07-16T13:32',
      '1969-07-19T17:21:50',
      'Until it was in orbit. Its two moonwalkers landed 27 hours later.',
    ],
    [
      'Apollo 10',
      '1969-05-18T16:49',
      '1969-05-21T20:44:54',
      'The rehearsal for the landing. On its way back it became the fastest vehicle with people in it.',
    ],
    [
      'Artemis II',
      '2026-04-01T22:35',
      '2026-04-06T23:00',
      'Four people flew around the Moon and back. They spent the first day close to the Earth.',
    ],
  ],
  venus: [
    [
      'Parker Solar Probe',
      PARKER,
      '2018-10-03T08:44:28',
      'The fastest flight from one planet to another. It flew past on its way to the Sun.',
    ],
    [
      'Venera 7',
      '1970-08-17T05:38:22',
      '1970-12-15T05:37',
      'The first soft landing on another planet.',
    ],
    [
      'Magellan',
      '1989-05-04T18:47',
      '1990-08-10T17:00',
      'It took a longer way, stayed in orbit and mapped Venus with radar.',
    ],
  ],
  mars: [
    [
      'Mariner 7',
      '1969-03-27T22:22:01',
      '1969-08-05T05:00:49',
      'One of the quickest flights to Mars. It flew past, 3,430 km above the ground.',
    ],
    [
      'Mariner 9',
      '1971-05-30T22:23:04',
      '1971-11-14T00:18',
      'The first craft that went into orbit around another planet.',
    ],
    [
      'Perseverance',
      '2020-07-30T11:50',
      '2021-02-18T20:44',
      'The rover landed in Jezero, a crater that held a lake long ago.',
    ],
  ],
  mercury: [
    [
      'Mariner 10',
      '1973-11-03T05:45',
      '1974-03-29T20:46:38',
      'It flew past Venus first, and then three times past Mercury.',
    ],
    [
      'MESSENGER',
      '2004-08-03T06:15:56',
      '2011-03-18T00:45',
      'The first craft in orbit there. To get slow enough for that, it took the long way.',
    ],
    [
      'BepiColombo',
      '2018-10-20T01:45:28',
      '2026-11-21T18:24',
      'Two craft from Europe and Japan on one flight. They have been in orbit since November 2026.',
    ],
  ],
  sun: [
    [
      'Parker Solar Probe',
      PARKER,
      '2018-11-06T03:28',
      'Until it was closest to the Sun for the first time, 24 million km from its surface.',
    ],
    [
      'Helios 2',
      '1976-01-15T05:34',
      '1976-04-17',
      'It got to within 0.29 of the distance between the Earth and the Sun.',
    ],
  ],
  jupiter: [
    [
      'New Horizons',
      NEW_HORIZONS,
      '2007-02-28T05:43',
      'The fastest flight to Jupiter. It flew past on its way to Pluto.',
    ],
    [
      'Voyager 1',
      VOYAGER_1,
      '1979-03-05T12:05:26',
      'It flew past, and found volcanoes on the moon Io.',
    ],
    [
      'Juno',
      '2011-08-05T16:25',
      '2016-07-05T03:53',
      'Until it was in orbit. It came back to the Earth once, to pick up speed.',
    ],
  ],
  saturn: [
    [
      'Voyager 1',
      VOYAGER_1,
      '1980-11-12T23:46:30',
      'The fastest flight to Saturn. Jupiter had thrown it on.',
    ],
    [
      'Cassini',
      '1997-10-15T08:43',
      '2004-07-01T02:48',
      'The only craft that ever went into orbit around Saturn. It stayed for 13 years.',
    ],
  ],
  uranus: [
    [
      'Voyager 2',
      VOYAGER_2,
      '1986-01-24T17:59:47',
      'The only craft that was ever there. It flew past without a stop.',
    ],
  ],
  neptune: [
    [
      'Voyager 2',
      VOYAGER_2,
      '1989-08-25T03:56:36',
      'The only craft that was ever there. Jupiter, Saturn and Uranus had thrown it on.',
    ],
  ],
  pluto: [
    [
      'New Horizons',
      NEW_HORIZONS,
      '2015-07-14T11:48:45',
      'The only craft that was ever there. It flew past without a stop.',
    ],
  ],
  edge: [
    [
      'Voyager 1',
      VOYAGER_1,
      '2012-08-25',
      'The first craft that left the bubble of the solar wind.',
    ],
    ['Voyager 2', VOYAGER_2, '2018-11-05', 'The second one, and the last so far.'],
  ],
};
const utc = (text: string): number => Date.parse(text.includes('T') ? `${text}Z` : text);

export const realFlights: Partial<Record<GoalId, readonly RealFlight[]>> = Object.fromEntries(
  Object.entries(FLIGHTS).map(([id, flights]) => [
    id,
    flights.map(([name, left, came, detail]) => ({
      ...{ name, year: left.slice(0, 4), detail },
      time: timeText((utc(came) - utc(left)) / 1000),
    })),
  ]),
);

/** The one of them that the film tells about. Nothing has come as close to the Sun as the film. */
export const FAMOUS: Partial<Record<GoalId, string>> = {
  moon: 'Apollo 11',
  venus: 'Venera 7',
  mars: 'Perseverance',
  mercury: 'Mariner 10',
  jupiter: 'Juno',
  saturn: 'Cassini',
  uranus: 'Voyager 2',
  neptune: 'Voyager 2',
  pluto: 'New Horizons',
  edge: 'Voyager 1',
};

export const FLOWN_SOURCES: readonly string[] = [
  'NASA NSSDCA master catalogue: launches and arrivals of Apollo 8, Mariner 7, 9 and 10, MESSENGER, Parker, New Horizons, Juno, Voyager 1 and 2, Perseverance',
  'NASA SP-2018-4041, “Beyond Earth”: Luna 1. NASA SP-4029, “Apollo by the Numbers”: Apollo 10 and 11',
  'NASA, Artemis II news of 1 and 6 April 2026. NASA Science: Magellan, Helios 2, Cassini, Voyager 1 and 2',
  'ESA, BepiColombo’s arrival at Mercury, 23 November 2026',
  `Guinness World Records, fastest interplanetary journey: Parker Solar Probe. Wikipedia: Venera 7`,
];
