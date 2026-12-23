import { TAU } from '@/core/constants.ts';
import {
  coast,
  driftTime,
  hillRadius,
  lagrangePoints,
  type Motion,
  type PointId,
} from '@/core/gravity/lagrange.ts';
import { createRandom } from '@/core/math/noise.ts';

/** Ways of things that are let go near a Lagrange point, each at equal steps of time. Lengths as there. */
export interface Ways {
  count: number;
  /** Points of each way. */
  points: number;
  /** x, y and z of every point of every way in turn. */
  places: Float32Array;
  /** Time from the first point to the last; a lap of the two bodies takes 2 pi. */
  span: number;
}

const POINTS = 220;

/**
 * Examples of what happens next to L1 or L2. Whatever is let go there at rest stays for a while, and then
 * falls towards the lighter body or out into the orbit around the heavier one, faster and faster.
 * @param count how many
 */
export function waysFrom(mu: number, point: 'L1' | 'L2', count: number, seed: number): Ways {
  const random = createRandom(seed);
  const [x] = lagrangePoints(mu)[point];
  const size = hillRadius(mu);
  const span = 7.5 * driftTime(mu, point);
  const places = new Float32Array(count * POINTS * 3);
  for (let i = 0; i < count; i++) {
    const off = (i % 2 ? 1 : -1) * size * 10 ** (-2.6 + 1.3 * random());
    const start: Motion = [
      x + off,
      size * 0.05 * (random() - 0.5),
      size * 0.05 * (random() - 0.5),
      ...([0, 0, 0] as const),
    ];
    places.set(coast(mu, start, span, POINTS), i * POINTS * 3);
  }
  return { count, points: POINTS, places, span };
}

/**
 * Examples around L4 or L5 of two bodies of which the lighter one is light enough: they swing around the
 * point and stay.
 */
export function waysAround(mu: number, point: 'L4' | 'L5', count: number, seed: number): Ways {
  const random = createRandom(seed);
  const [x, y] = lagrangePoints(mu)[point];
  const places = new Float32Array(count * POINTS * 3);
  const span = 5 * TAU;
  for (let i = 0; i < count; i++) {
    // Along the orbit there is much more room than across.
    const [turn, out] = [0.34 * (random() - 0.5), 1 + 0.014 * (random() - 0.5)];
    const start: Motion = [
      out * (x * Math.cos(turn) - y * Math.sin(turn)),
      out * (x * Math.sin(turn) + y * Math.cos(turn)),
      0.02 * (random() - 0.5),
      ...([0, 0, 0] as const),
    ];
    places.set(coast(mu, start, span, POINTS), i * POINTS * 3);
  }
  return { count, points: POINTS, places, span };
}

/**
 * Closed paths around L2 of the Earth and the Moon, from the Three-Body Periodic Orbit database of JPL
 * (https://ssd.jpl.nasa.gov/tools/periodic_orbits.html), southern halo family. There lengths count from the
 * centre of mass. `days` takes the length of a lunar month into account.
 */
export const MOON_HALOS = [
  {
    id: 'capstone',
    start: { x: 1.0196625817475922, z: -0.18041918731575562, vy: -0.09805982467069076 },
    period: 1.47997955457299,
  },
  {
    id: 'halo',
    start: { x: 1.1638044877955309, z: -0.11457368276702364, vy: -0.20355762174077563 },
    period: 3.2957183429592445,
  },
] as const;
/** The share of the Moon in the mass of both that these paths were worked out with. */
export const JPL_MOON_SHARE = 1.215058560962404e-2;

/** One lap on such a path. The last point is the first again. */
export function haloWay({ start, period }: (typeof MOON_HALOS)[number], points = 240): Ways {
  const { x, z, vy } = start;
  const from: Motion = [x + JPL_MOON_SHARE, 0, z, 0, vy, 0];
  return { count: 1, points, places: coast(JPL_MOON_SHARE, from, period, points), span: period };
}

/** For the names of the points. */
export const isStable = (point: PointId): boolean => point === 'L4' || point === 'L5';
