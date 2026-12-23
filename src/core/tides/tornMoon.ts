import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { indexAt, type PacedStage, ramp, tellStages } from '@/core/stories/stages.ts';
import numbers from '@/core/tides/moon.json';

/** Phobos, a moon of Mars that sinks until Mars pulls it apart. */
export const PHOBOS = {
  /** Mean distance from the middle of Mars today, km: Jacobson & Lainey 2014, Planet. Space Sci. 102, 35. */
  distance: 9376,
  /** Degrees per day. */
  pace: 1128.8447,
  /**
   * It runs ahead of an even orbit by this many degrees times the square of the years: Lainey et al. 2021,
   * Mars moon ephemerides after 14 years of Mars Express data. Half the rate at which it speeds up.
   */
  ahead: 1.257e-3,
  /** Half its axes, km: Agrusa & Michel 2026, arXiv 2602.21912. */
  axes: [12.95, 11.3, 9.16],
  gm: 7.0875e-4,
} as const;

export const MARS = { gm: 42_828.37, radius: 3396.19, flattening: 1.956e-3 } as const;

/** What the simulation gave, see tools/tides/README.md. km, hours and days. */
export const BROKEN = numbers;

/** Share of its distance that Phobos loses in a year today. */
const SINKING = ((2 / 3) * 2 * PHOBOS.ahead) / (PHOBOS.pace * DAYS_PER_JULIAN_YEAR);
/** Centimetres per year. */
export const SINKING_CM = SINKING * PHOBOS.distance * 1e5;
/**
 * The tide that Phobos raises on Mars grows as it comes closer: the pace goes with the distance to the power
 * -11/2 (Goldreich & Soter 1966), if Mars gives way as easily as today.
 */
const END_YEARS = 2 / 13 / SINKING;

/** Distance from the middle of Mars, km, a number of years from now. */
export const distanceAfter = (years: number): number =>
  PHOBOS.distance * Math.max(0, 1 - years / END_YEARS) ** (2 / 13);
export const yearsUntil = (km: number): number => END_YEARS * (1 - (km / PHOBOS.distance) ** 6.5);

/** From now until it breaks, years. */
export const YEARS_LEFT = yearsUntil(BROKEN.breaksAt);

/** Where the middle of the simulated moon was: days, how far ahead of an even lap in radians, and km. */
const WAY = numbers.way;
const [SIMULATED_FROM, , ENTERS_AT] = WAY[0];
/** Reads a table whose rows start with a day. Beyond its ends they hold. */
function read(rows: readonly (readonly number[])[], days: number): number[] {
  const index = indexAt(
    rows.map(([day]) => day),
    days,
  );
  const [from, to] = [rows[index], rows[Math.min(rows.length - 1, index + 1)]];
  const share = to === from ? 0 : ramp(days, from[0], to[0]);
  return from.slice(1).map((value, i) => value + (to[i + 1] - value) * share);
}
/** The simulation sinks faster than Phobos does, so before it starts, Phobos has to be this much further out. */
const EARLIER = yearsUntil(BROKEN.breaksAt) - yearsUntil(ENTERS_AT);

/** How far Phobos is from the middle of Mars a number of days before or after it breaks, km. */
export function phobosAt(days: number): number {
  // It starts from where Phobos is today, and arrives where the simulation starts.
  if (days <= SIMULATED_FROM) {
    const share = 1 + days / (YEARS_LEFT * DAYS_PER_JULIAN_YEAR);
    return distanceAfter((YEARS_LEFT - EARLIER) * share);
  }
  return read(WAY, days)[1];
}
/**
 * Middles of the two arcs that it turns into while it breaks: how far ahead of an even lap in radians, and km. The
 * first falls towards Mars and gets ahead, the second moves away and falls behind.
 */
export function arcsAt(days: number): (readonly [ahead: number, away: number])[] {
  const [first, near, second, far] = read(numbers.arcs, days);
  return [
    [first, near],
    [second, far],
  ];
}
/** How far it is ahead of an even lap then, radians. */
export const aheadAt = (days: number): number => read(WAY, days)[0];

/** Hours for one lap at a distance. */
export const lapHours = (km: number): number => (2 * Math.PI * Math.sqrt(km ** 3 / MARS.gm)) / 3600;

/** How many times stronger the pull of Mars differs over the length of Phobos than today. */
export const stretch = (km: number): number => (PHOBOS.distance / km) ** 3;

/** The orbit of one piece of rubble, once all of them only circle Mars. Radians, km and days. */
export interface Orbit {
  axis: number;
  oval: number;
  /** Angle along the orbit, from the x axis, at a moment. */
  start: number;
  /** Of the closest point, and how fast that turns because Mars is flattened, radians per day. */
  closest: number;
  /** Radians per day. */
  pace: number;
  drift: number;
  /** Height above the plane of the equator. */
  tilt: number;
  rises: number;
}

/** From place, km, and speed, km/s, next to Mars. */
export function orbitOf(
  [x, y, z]: readonly [number, number, number],
  [u, v, w]: readonly [number, number, number],
): Orbit {
  const { gm, radius, flattening } = MARS;
  const r = Math.hypot(x, y, z);
  const energy = (u * u + v * v + w * w) / 2 - gm / r;
  const axis = -gm / (2 * energy);
  const outward = x * u + y * v + z * w;
  const [hx, hy, hz] = [y * w - z * v, z * u - x * w, x * v - y * u];
  const h = Math.hypot(hx, hy, hz);
  const p = (h * h) / gm;
  // Both parts of the ovalness, along the way out and across it.
  const along = p / r - 1;
  const across = (Math.sqrt(p / gm) * outward) / r;
  const oval = Math.hypot(along, across);
  const angle = Math.atan2(y, x);
  const past = Math.atan2(across, along);
  const middle =
    2 *
    Math.atan2(Math.sqrt(1 - oval) * Math.sin(past / 2), Math.sqrt(1 + oval) * Math.cos(past / 2));
  const even = middle - oval * Math.sin(middle);
  const pull = 1.5 * flattening * (radius / axis) ** 2;
  const pace = Math.sqrt(gm / axis ** 3) * 86_400;
  return {
    ...{ axis, oval, start: even, closest: angle - past },
    // Kozai 1959, for orbits close to the equator.
    ...{ pace: pace * (1 + pull), drift: pace * pull },
    tilt: Math.hypot(hx, hy) / h,
    rises: Math.atan2(hx, -hy),
  };
}

/** Angle around Mars, distance and height of a piece after some days. The shader does the same. */
export function followOrbit(
  orbit: Orbit,
  days: number,
): [angle: number, distance: number, height: number] {
  const { axis, oval, start, closest, pace, drift, tilt, rises } = orbit;
  const even = start + pace * days;
  // For orbits this round, a few terms are exact to metres.
  const angle =
    closest +
    drift * days +
    even +
    2 * oval * Math.sin(even) +
    1.25 * oval * oval * Math.sin(2 * even);
  const distance =
    axis *
    (1 + (oval * oval) / 2 - oval * Math.cos(even) - ((oval * oval) / 2) * Math.cos(2 * even));
  // The plane drifts the other way, about half as fast.
  return [angle, distance, distance * tilt * Math.sin(angle - rises + drift * days)];
}

const MYR = 1e6 * DAYS_PER_JULIAN_YEAR;
/**
 * The ring for a number of days after the break-up: its edges, km, and how much of it is left. Black & Mittal
 * 2015 expect it to widen, to reach the air of Mars after a few million years, and to last for 1 to 100
 * million. How it widens in between is a sketch.
 */
export function ringAt(days: number): { inner: number; outer: number; left: number } {
  const [from, to] = BROKEN.most;
  const wide = Math.sqrt(Math.max(0, days) / RING.reachesAir);
  const inner = Math.max(MARS.radius + RING.air, from - (from - MARS.radius - RING.air) * wide);
  const outer = Math.min(to + 0.35 * MARS.radius * wide, RING.edge);
  const left =
    1 - ramp(Math.log(Math.max(1, days)), Math.log(RING.reachesAir), Math.log(RING.gone));
  return { inner, outer, left };
}
export const RING = {
  /** Days. */
  reachesAir: 3 * MYR,
  gone: 100 * MYR,
  /** Top of the air of Mars, and as far out as a ring can be before it gathers into a moon again, km. */
  air: 120,
  edge: 2.6 * MARS.radius,
} as const;

/** The story, in days from the moment when Phobos has lost half of itself. */
export const moonStory = tellStages<PacedStage>(
  [
    {
      id: 'today',
      name: 'Today',
      also: 'phobos sinking orbit',
      text: 'Phobos circles closer to its planet than any other moon known, three times a day. It raises a small tide in the ground of Mars. That tide pulls it back, so it sinks by about 4 cm every year.',
      end: -YEARS_LEFT * DAYS_PER_JULIAN_YEAR + 0.05 * MYR,
      seconds: 9,
    },
    {
      id: 'sinking',
      name: 'Sinking',
      also: 'roche limit tide',
      text: 'The closer it comes, the harder Mars pulls on the near side than on the far side, and the faster it sinks. Phobos is thought to be a loose pile of rubble with weak gravity of its own.',
      end: -0.45,
      seconds: 13,
      dense: { at: 'end', floor: 2e5 * DAYS_PER_JULIAN_YEAR },
    },
    {
      id: 'breaking',
      name: 'Breaking up',
      also: 'roche limit rubble pile disruption',
      text: 'At about twice the radius of Mars, rubble lifts off at the two ends, towards Mars and away from it. Within hours the whole moon follows. This is the Roche limit, where a planet pulls harder than a small moon can hold itself together.',
      end: 0.66,
      seconds: 26,
    },
    {
      id: 'spreading',
      name: 'Spreading out',
      also: 'arc debris',
      text: 'Pieces closer to Mars are faster and get ahead. Those further out fall behind. The cloud becomes an arc, and after some weeks a closed ring.',
      end: 90,
      seconds: 14,
      dense: { at: 'start', floor: 1.5 },
    },
    {
      id: 'ring',
      name: 'Ring of Mars',
      also: 'rings around mars',
      text: 'For a time Mars has a ring, as dense as some of those of Saturn. Rubble bumps into rubble, and the ring slowly gets wider.',
      end: 3 * MYR,
      seconds: 15,
      dense: { at: 'start', floor: 2e4 * DAYS_PER_JULIAN_YEAR },
    },
    {
      id: 'raining-down',
      name: 'Raining down',
      also: 'end of the ring',
      text: 'After a few million years the inner edge reaches the air of Mars. From then on pieces drop onto the planet, in showers like those of meteors. The ring gets thinner until nothing is left. Estimates of its life go from 1 to 100 million years.',
      end: 100 * MYR,
      seconds: 19,
      dense: { at: 'start', floor: 14 * MYR },
    },
  ],
  -YEARS_LEFT * DAYS_PER_JULIAN_YEAR,
);
