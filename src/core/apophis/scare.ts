import { EARTH_KM, passing } from '@/core/apophis/flyby.ts';
import { addScaled, cross, dot, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';

/**
 * How the danger of 2029 came and went. What was not known was mostly when it would get here, so all places where it
 * might pass lay along one line, on a plane across its way in.
 */

const { aside, inwards } = passing;
/** Whatever is aimed at less than this from the middle of the Earth is pulled in and hits it, km. */
export const CAPTURE_KM = passing.capture(EARTH_KM);

/** How the Earth moves around the Sun on that day, on ecliptic axes, km/s. JPL Horizons. */
const EARTH_MOTION: Readonly<Vec3> = [11.5586, -27.3701, 0.0021];
/** Along the line: towards passing earlier, away from the way of the Earth. */
export const ALONG: Readonly<Vec3> = (() => {
  const way = addScaled([0, 0, 0], EARTH_MOTION, inwards, -dot(EARTH_MOTION, inwards));
  return scale([0, 0, 0], normalize(way, way), -1);
})();
/** The other direction on that plane. */
export const ACROSS: Readonly<Vec3> = cross([0, 0, 0], inwards, ALONG);

/** Where it will really pass, on those two, km. */
export const REAL = {
  along: passing.aim * dot(aside, ALONG),
  across: passing.aim * dot(aside, ACROSS),
};
/** How far along the line the Earth would still be hit, km. */
export const HIT_KM = Math.sqrt(CAPTURE_KM ** 2 - REAL.across ** 2);

export interface Finding {
  /** When it was known, UTC, as in "on 20 December 2004". */
  date: string;
  /** One over the odds of an impact in 2029, or 0 for none. */
  oneIn: number;
  /** On the Torino scale. */
  level: number;
  title: string;
  text: string;
  /** Seconds from the start of the stage. */
  at: number;
  /** Middle of the line of possible places and its standard deviation, km. */
  middle: number;
  spread: number;
}

/** From the closest distance to how far beside the Earth it is aimed, km. */
const aimed = (radii: number): number => {
  const pull = passing.gm / passing.speed ** 2;
  return Math.sqrt((radii * EARTH_KM + pull) ** 2 - pull ** 2 - REAL.across ** 2);
};
const EARTH_RADII = (radii: number): number => (radii * EARTH_KM) / 3;

/**
 * Odds: Chesley 2006, IAU Symp. 229, 215, and NASA's news of December 2004. While it could still hit, only the odds were
 * published, so the middle and the spread are chosen here to give them. After that, both are published: 10.1 ± 2.6 and
 * 5.6 ± 1.6 radii of the Earth, both three standard deviations.
 */
export const FINDINGS: readonly Finding[] = [
  {
    ...{ date: 'on 20 December 2004', oneIn: 5000, level: 0, at: 0 },
    title: 'Found again',
    text: 'Seen for two nights in June, then lost for half a year. 1 of 5,000 possible paths ends on the Earth.',
    ...{ middle: 1_530_000, spread: 520_000 },
  },
  {
    ...{ date: 'on 23 December 2004', oneIn: 300, level: 2, at: 4.8 },
    title: '1 in 300',
    text: 'The first asteroid ever rated above level 1 of 10 on the scale of danger.',
    ...{ middle: 780_000, spread: 420_000 },
  },
  {
    ...{ date: 'on 24 December 2004', oneIn: 62, level: 4, at: 8.4 },
    title: '1 in 62',
    text: 'Level 4 on Christmas Eve. No object has been rated higher, before or since.',
    ...{ middle: 302_000, spread: 300_000 },
  },
  {
    ...{ date: 'on 27 December 2004', oneIn: 37, level: 4, at: 12 },
    title: '1 in 37',
    text: 'More measurements bring all paths closer together, but the Earth is still among them.',
    ...{ middle: 169_000, spread: 220_000 },
  },
  {
    ...{ date: 'later on 27 December 2004', oneIn: 0, level: 0, at: 15.6 },
    title: 'It misses',
    text: 'It turns up on pictures from March 2004. With nine more months of its orbit, no path hits in 2029.',
    ...{ middle: aimed(10.1), spread: EARTH_RADII(2.6) },
  },
  {
    ...{ date: 'in January 2005', oneIn: 0, level: 0, at: 19.6 },
    title: 'Radar',
    text: 'The dish at Arecibo measures how far it is. It will come closer than thought, inside the ring of TV satellites.',
    ...{ middle: aimed(5.6), spread: EARTH_RADII(1.6) },
  },
  {
    ...{ date: 'in March 2021', oneIn: 0, level: 0, at: 23.4 },
    title: 'Known to 3 km',
    text: 'Radar from 17 million km away. All paths now pass through one spot, and none hits for at least 100 years.',
    ...{ middle: REAL.along, spread: 1.1 },
  },
];

/** Seconds into the stage at which the danger is over, and at which its path is known well. */
export const RELIEF = FINDINGS.find(({ oneIn }) => oneIn === 0)!.at;
export const KNOWN = FINDINGS[FINDINGS.length - 1].at;

/** Seconds that it takes for all paths to move to what was found next. */
const MOVES = 1.7;
const holding = (value: (finding: Finding) => number) => {
  const places = FINDINGS.flatMap(({ at }, i) => (i === 0 ? [0] : [at, at + MOVES]));
  const values = FINDINGS.flatMap((finding, i) =>
    i === 0 ? [value(finding)] : [value(FINDINGS[i - 1]), value(finding)],
  );
  return smoothWay(places, values);
};
const middleAt = holding(({ middle }) => middle);
const spreadAt = holding(({ spread }) => Math.log(spread));

/** What was known, some seconds into the stage. */
export const findingAt = (since: number): Finding =>
  FINDINGS.findLast(({ at }) => at <= since) ?? FINDINGS[0];
/** The line of possible places at that moment: its middle and its standard deviation, km. */
export const cloudAt = (since: number) => ({
  middle: middleAt(since),
  spread: Math.exp(spreadAt(since)),
});

/** The share of a bell curve below a value: Abramowitz & Stegun 26.2.17, to 1e-7. */
export function shareBelow(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    Math.exp((-z * z) / 2) *
    0.3989422804 *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

/** The value below which a share of a bell curve lies. */
export function bellAt(share: number): number {
  let [low, high] = [-6, 6];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (shareBelow(middle) < share) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Beside their line the paths hardly differ, so that they are a band and it makes no difference to the odds, km. */
export const besideOf = (spread: number): number => Math.min(400, 0.02 * spread);

/**
 * Where so many paths lie in the band, in standard deviations along the line and beside it: evenly shared out along
 * the line, and beside it in an order that shows no pattern.
 */
export function pathScores(count: number): Float32Array<ArrayBuffer> {
  const along = Array.from({ length: count }, (_, i) => bellAt((i + 0.5) / count));
  return Float32Array.from({ length: 2 * count }, (_, k) => {
    const i = k >> 1;
    return k % 2 ? along[Math.floor(((i * 0.618033988749895) % 1) * count)] : along[i];
  });
}

/** The share of all possible paths that end on the Earth. */
export const oddsOf = ({ middle, spread }: { middle: number; spread: number }): number =>
  shareBelow((HIT_KM - middle) / spread) - shareBelow((-HIT_KM - middle) / spread);
