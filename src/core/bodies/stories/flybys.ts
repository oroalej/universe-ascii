import { calendarToTdb } from '@/core/time/index.ts';

/** A probe that passes a planet or moon, on its measured path. */
export interface Flyby {
  id: string;
  /** Both are ids of bodies. */
  probe: string;
  body: string;
  /** Closest approach, TDB days since J2000. */
  tdb: number;
  /** Published distance from the centre of the body at that moment. */
  km: number;
  what: string;
}

const flyby = (probe: string, body: string, tdb: number, km: number, what: string): Flyby => ({
  id: `${probe}-${body}`,
  probe,
  body,
  tdb,
  km,
  what,
});

/**
 * Those with a path and a good view here, by date. Distances and times: NASA mission pages, as listed
 * in the English Wikipedia, and for Lucy the plan in JPL Horizons; tests compare them with the paths.
 */
export const flybys: readonly Flyby[] = [
  flyby(
    'voyager-1',
    'jupiter',
    calendarToTdb(1979, 3, 5, 12, 5),
    348_890,
    'It found a thin ring around the planet.',
  ),
  flyby(
    'voyager-1',
    'io',
    calendarToTdb(1979, 3, 5, 15, 14),
    20_570,
    'Its pictures showed the first volcanoes beyond the Earth.',
  ),
  flyby(
    'voyager-2',
    'ganymede',
    calendarToTdb(1979, 7, 9, 7, 14),
    62_130,
    'It saw bright, grooved ice next to old, dark ground.',
  ),
  flyby(
    'voyager-2',
    'jupiter',
    calendarToTdb(1979, 7, 9, 22, 29),
    721_670,
    'It found small moons next to the ring.',
  ),
  flyby(
    'voyager-1',
    'titan',
    calendarToTdb(1980, 11, 12, 5, 41),
    6_490,
    'Thick haze hid the ground. For this visit NASA gave up a flight on to Pluto.',
  ),
  flyby(
    'voyager-1',
    'saturn',
    calendarToTdb(1980, 11, 12, 23, 46),
    184_300,
    'From here its path leads out of the plane of the planets.',
  ),
  flyby(
    'voyager-2',
    'saturn',
    calendarToTdb(1981, 8, 26, 3, 24),
    161_000,
    'It saw dark spokes in the rings.',
  ),
  flyby(
    'voyager-2',
    'uranus',
    calendarToTdb(1986, 1, 24, 17, 59),
    107_000,
    'The only visit so far. It found ten moons and two rings.',
  ),
  flyby(
    'voyager-2',
    'neptune',
    calendarToTdb(1989, 8, 25, 3, 56),
    29_240,
    'The only visit so far, only 4,800 km above the clouds.',
  ),
  flyby(
    'voyager-2',
    'triton',
    calendarToTdb(1989, 8, 25, 9, 10),
    39_800,
    'The last solid world on its tour.',
  ),
  flyby(
    'new-horizons',
    'jupiter',
    calendarToTdb(2007, 2, 28, 5, 43),
    2_300_000,
    'A push from the planet cut three years off the way to Pluto.',
  ),
  flyby(
    'new-horizons',
    'pluto',
    calendarToTdb(2015, 7, 14, 11, 49),
    13_690,
    'The only visit so far. It took 15 months to send everything home.',
  ),
  flyby(
    'new-horizons',
    'charon',
    calendarToTdb(2015, 7, 14, 12, 3),
    29_430,
    'Fourteen minutes after Pluto.',
  ),
  flyby(
    'lucy',
    'earth',
    calendarToTdb(2024, 12, 13, 4, 15),
    6_738,
    'Only 360 km above the ground it picked up the speed for the way to the Trojans.',
  ),
  flyby(
    'lucy',
    'eurybates',
    calendarToTdb(2027, 8, 11, 19, 42),
    1_000,
    'The plan for the first visit to a Trojan.',
  ),
];

/** Those that a body had, or those that a probe made. */
export const flybysOf = (id: string): readonly Flyby[] =>
  flybys.filter(({ probe, body }) => probe === id || body === id);
