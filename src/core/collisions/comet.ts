import { bodyById } from '@/core/bodies/index.ts';
import record from '@/core/collisions/comet.json';
import {
  type CollisionStageText,
  HOUR,
  MINUTE,
  SECOND,
  tellCollision,
} from '@/core/collisions/story.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { type Mat3, multiply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Comet Shoemaker-Levy 9. Moments count in days from the impact of its piece G, as it happened at Jupiter. */

/**
 * How large a mark it left: 3 for more than 10,000 km with a crescent and rings, 2 for 4000 to 8000 km from the middle to
 * the edge, 1.5 for a little less, 1 for a spot of less than 3000 km, and 0 for nothing that Hubble found: Hammel 1996,
 * table 2.
 */
const MARKS: Readonly<Record<string, number>> = {
  ...{ G: 3, K: 3, L: 3 },
  ...{ A: 2, C: 2, E: 2, H: 2 },
  ...{ Q1: 1.5, R: 1.5, S: 1.5, W: 1.5 },
  ...{ B: 1, D: 1, N: 1, Q2: 1 },
};
/** How bright each piece was in 1994, 3 for the brightest: Impact FAQ of July 1994. J and M were gone by July 1993. */
const LIGHT: Readonly<Record<string, number>> = {
  ...{ G: 3, H: 3, K: 3, L: 3, Q1: 3, S: 3 },
  ...{ E: 2, F: 2, P2: 2, Q2: 2, R: 2, V: 2, W: 2 },
  ...{ A: 1, B: 1, C: 1, D: 1, N: 1, T: 1, U: 1 },
};

export interface Fragment {
  id: string;
  /** Days from the impact of G. */
  hit: number;
  /** When light from its impact reached the Earth, UTC. */
  seen: string;
  /** The place of its impact: planetocentric latitude and longitude east in System III, degrees. */
  lat: number;
  lon: number;
  /** Towards where it came from, on axes that point east, north and up there. */
  from: Vec3;
  mark: number;
  light: number;
}

const EVENT = record.event;
export const fragments: readonly Fragment[] = record.fragments.map(
  ({ id, hit, seen, lat, lon, from }) => ({
    ...{ id, seen, lat, lon, hit: hit - EVENT, from: from as Vec3 },
    ...{ mark: MARKS[id] ?? 0, light: LIGHT[id] ?? 0 },
  }),
);
/** Without the pieces J and M, which were gone in Hubble's pictures of July 1993. */
export const arrivals = fragments.filter(({ id }) => id !== 'J' && id !== 'M');
export const fragmentById = (id: string): Fragment => fragments.find((one) => one.id === id)!;

/** The pass that tore it apart, in July 1992. */
export const CLOSEST = {
  moment: record.closest.moment,
  /** From the middle of Jupiter, km. */
  away: record.closest.away,
  speed: record.closest.speed,
  /** On ecliptic axes, as columns: away from Jupiter at that moment, the way that it flew, and out of the orbit. */
  axes: multiply(ICRF_TO_ECLIPTIC, record.closest.axes as Mat3),
} as const;

export const JUPITER = bodyById('jupiter')!;

const { moment: P } = CLOSEST;
const [A, G, W] = ['A', 'G', 'W'].map((id) => fragmentById(id).hit);

/** Hours from the closest pass up to which the model of the break-up goes. */
export const BREAK_UP_ENDS = 44;

const STAGES: readonly CollisionStageText[] = [
  {
    id: 'captured',
    name: 'Caught by Jupiter',
    also: 'captured comet orbit',
    text: 'This comet does not circle the Sun. Jupiter caught it, probably around 1929, and one loop takes two to three years. In July 1992 it falls back towards the planet, far closer than on its last loop. Nobody on the Earth knows that it exists.',
    seconds: 12,
    clock: [
      [0, P - 58],
      [4.5, P - 20],
      [8, P - 4.5],
      [10.6, P - 0.6],
    ],
  },
  {
    id: 'torn-apart',
    name: 'Torn apart',
    also: 'roche limit tide break up rubble pile',
    text: 'On 7 July 1992 it passes about 25,000 km above the clouds. Jupiter pulls its near side harder than its far side. It is probably a loose pile of rubble, with nothing to hold it together. So it is drawn out into a long stream, which gathers into clumps under its own weight.',
    seconds: 22,
    clock: [
      [0, P - 3.4 * HOUR],
      [3.5, P - 0.7 * HOUR],
      [7, P + 0.75 * HOUR],
      [11, P + 3.2 * HOUR],
      [15.5, P + 9 * HOUR],
      [19.5, P + 20 * HOUR],
    ],
  },
  {
    id: 'pearls',
    name: 'A string of pearls',
    also: 'discovery palomar 1993',
    text: 'The pieces drift apart along one orbit, each in its own cloud of dust. On 24 March 1993 Carolyn and Eugene Shoemaker and David Levy photograph a strange bar of light: a “squashed comet”. Larger telescopes show a string of pearls, 160,000 km long.',
    seconds: 17,
    clock: [
      [0, P + 1.9],
      [3.5, P + 12],
      [8, P + 150],
      [11.5, P + 255],
      [15, P + 268],
    ],
  },
  {
    id: 'falling-back',
    name: 'On the way down',
    also: 'train orbit',
    text: 'Its next loop ends inside Jupiter. The first pieces fall ahead of the last, so the chain stretches to five million km. For the first time astronomers will see a comet hit a planet. They know the date more than a year in advance, and telescopes all over the world are pointed at Jupiter.',
    seconds: 13,
    clock: [
      [0, P + 310],
      [6, -30],
      [11, A - 1.2],
    ],
  },
  {
    id: 'first-strike',
    name: 'The first strike',
    also: 'fragment a hubble plume limb',
    text: 'On 16 July 1994 piece A hits the clouds at 60 km/s, on the night side, just behind the edge of Jupiter as seen from the Earth. A cloud of hot gas rises 3000 km high, over the edge and into the sunlight, where Hubble sees it.',
    seconds: 16,
    clock: [
      [0, A - 0.25],
      [4, A - 1.5 * MINUTE],
      [5, A - 5 * SECOND],
      [6, A + 40 * SECOND],
      [9.5, A + 6.5 * MINUTE],
      [13, A + 19 * MINUTE],
    ],
  },
  {
    id: 'largest',
    name: 'Piece G',
    also: 'fragment g fireball plume largest',
    text: 'Piece G strikes on 18 July. The flash is hotter than the surface of the Sun, about 7500 °C. The fireball shoots back up the tunnel that the piece has drilled, cools within a minute, and rises 3000 km. Then the gas falls back, and the air under it heats up and glows in infrared light.',
    seconds: 42,
    clock: [
      [0, A + 1.7 * HOUR],
      [4, G - 40 * MINUTE],
      [6.5, G - 90 * SECOND],
      [9, G - 32 * SECOND],
      [11.5, G - 7.5 * SECOND],
      [14, G - 1.2 * SECOND],
      [15.2, G + 0.6 * SECOND],
      [17, G + 3.5 * SECOND],
      [19.5, G + 10 * SECOND],
      [23, G + 30 * SECOND],
      [27, G + 80 * SECOND],
      [31, G + 5 * MINUTE],
      [36, G + 11.5 * MINUTE],
      [40, G + 23 * MINUTE],
    ],
  },
  {
    id: 'bullseye',
    name: 'Wider than the Earth',
    also: 'scar g ring crescent dark spot',
    text: 'Then the site turns into the morning light. Dark dust from the plume floats high above the clouds: a crescent that reaches 13,000 km from the impact, on the side from which the piece came. A wave runs outwards through the air as a thin dark ring, at 450 metres per second.',
    seconds: 13,
    clock: [
      [0, G + 44 * MINUTE],
      [4, G + 1.3 * HOUR],
      [12, G + 1.85 * HOUR],
    ],
  },
  {
    id: 'six-days',
    name: 'Six days of strikes',
    also: 'fragments h k l q r s w',
    text: 'All pieces come in along almost the same path, while Jupiter turns under them once in ten hours. So they hit at the same latitude, all around the planet. K and L leave scars as large as that of G. Some small pieces leave none. The last one, W, strikes on 22 July.',
    seconds: 17,
    clock: [
      [0, G + 3.4 * HOUR],
      [3, G + 12 * HOUR],
      [15, W - 0.05],
    ],
  },
  {
    id: 'fading',
    name: 'The scars fade',
    also: 'dark belt winds dust planetary defense',
    text: 'Slow winds pull the scars apart, and by September they have joined into a dark belt. A year later it is gone. In 1994 the US Congress also asks NASA for a plan to find the large asteroids that could come near the Earth. Water from the comet is still found high above the clouds fifteen years later.',
    seconds: 16,
    clock: [
      [0, W + 0.4],
      [4, W + 6],
      [9, W + 50],
      [16, W + 350],
    ],
  },
];

export const cometStory = tellCollision(
  { id: 'comet', title: 'A comet hits Jupiter', event: EVENT },
  STAGES,
);
