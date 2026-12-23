import { bodyById } from '@/core/bodies/index.ts';
import { DEG } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import {
  add,
  addScaled,
  cross,
  distance,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { AU_KM } from '@/core/constants.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { edgeAt, HELIOSPHERE_AXES } from '@/core/physics/heliosphere.ts';
import { LINE, placeInLine } from '@/core/trip/lineUp.ts';
import { indexAt } from '@/core/stories/stages.ts';

/** The road of the trip: from above the Earth, close past the Moon and the planets, to the edge of the solar wind. */

export const PASSED = ['moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;
export type PassedId = (typeof PASSED)[number];
export type RoadStopId = 'earth' | PassedId | 'edge';

/**
 * How the road goes by, in radii of the body: to its right, seen on the way out, and above it. Enough to have all
 * of it in view, with its rings.
 */
const BESIDE: Record<PassedId, { right: number; above: number }> = {
  moon: { right: 3, above: 0.35 },
  mars: { right: 2.9, above: -0.3 },
  jupiter: { right: 3, above: 0.35 },
  saturn: { right: 4.7, above: 1.3 },
  uranus: { right: 3.5, above: 0.3 },
  neptune: { right: 3, above: -0.3 },
};
/** The start line is this far north of the middle of the Earth, where the Sun shines beside the Earth, km. */
export const ABOVE_EARTH = 8600;

export interface RoadStop {
  id: RoadStopId;
  /** Along the road, km. */
  km: number;
  /** Where the road goes by, from the Sun on ecliptic axes, km. */
  place: Vec3;
  /** Closest distance to the middle of the body, km. */
  near: number;
}

export interface Road {
  /** From the start line on. */
  stops: readonly RoadStop[];
  /** km */
  length: number;
  /** A place on it, from the Sun on ecliptic axes, km. */
  at: (km: number) => Vec3;
  /** Which way it runs there. */
  ahead: (km: number) => Vec3;
}

const NORTH: Readonly<Vec3> = [0, 0, 1];

/** To the right of something that goes along `ahead`, with north above. */
export const rightOf = (ahead: Readonly<Vec3>): Vec3 =>
  normalize([0, 0, 0], cross([0, 0, 0], ahead, NORTH));

/** Distance from the Sun at which its wind ends in a direction, km. */
function edgeToward(toward: Readonly<Vec3>, tdb: number): number {
  return edgeAt('heliopause', tdb)(applyTranspose([0, 0, 0], HELIOSPHERE_AXES, toward)) * AU_KM;
}

/**
 * Null while there are no positions for the dates.
 * @param dateAt when the trip is next to each body, TDB days since J2000
 */
export function buildRoad(system: SolarSystem, dateAt: (stop: RoadStopId) => number): Road | null {
  const earth = placeInLine(system, 'earth', dateAt('earth'));
  if (!earth) return null;
  const right = rightOf(LINE);
  const start = addScaled([0, 0, 0], earth, NORTH, ABOVE_EARTH);
  const places: Vec3[] = [start];
  const nears: number[] = [ABOVE_EARTH];
  for (const id of PASSED) {
    const middle = placeInLine(system, id, dateAt(id));
    if (!middle) return null;
    if (id === 'moon') {
      // Counted from where the Earth was at the start, like everything else up to there.
      const home = placeInLine(system, 'earth', dateAt(id))!;
      add(middle, middle, sub(home, earth, home));
    }
    const { mean } = bodyById(id)!.radius;
    const { right: aside, above } = BESIDE[id];
    const place = addScaled([0, 0, 0], middle, right, aside * mean);
    places.push(addScaled(place, place, NORTH, above * mean));
    nears.push(Math.hypot(aside, above) * mean);
  }
  // Slightly further north than the planets, where the edge is closest.
  const nose = normalize([0, 0, 0], addScaled([0, 0, 0], LINE, NORTH, Math.tan(3 * DEG)));
  places.push(scale([0, 0, 0], nose, edgeToward(nose, dateAt('edge'))));
  nears.push(AU_KM);
  return roadThrough(
    places.map((place, i) => ({
      id: (['earth', ...PASSED, 'edge'] as const)[i],
      place,
      near: nears[i],
    })),
  );
}

/** A smooth way through places, which is straight next to each of them. */
function roadThrough(places: readonly Omit<RoadStop, 'km'>[]): Road {
  const steps = places.slice(1).map(({ place }, i) => distance(place, places[i].place));
  const kms = [0];
  steps.forEach((step, i) => kms.push(kms[i] + step));
  const legs = steps.map((step, i) =>
    scale([0, 0, 0], sub([0, 0, 0], places[i + 1].place, places[i].place), 1 / step),
  );
  const ways = places.map((_, i): Vec3 => {
    if (i === 0) return legs[0];
    if (i === legs.length) return legs[i - 1];
    // The shorter leg decides, so that the road does not swing out next to the Earth.
    const mixed = scale([0, 0, 0], legs[i - 1], steps[i] / (steps[i - 1] + steps[i]));
    addScaled(mixed, mixed, legs[i], steps[i - 1] / (steps[i - 1] + steps[i]));
    return normalize(mixed, mixed);
  });
  const last = legs.length - 1;
  const find = (km: number) => {
    const i = Math.min(last, Math.max(0, indexAt(kms, km)));
    return { i, t: (km - kms[i]) / steps[i] };
  };
  return {
    stops: places.map((stop, i) => ({ ...stop, km: kms[i] })),
    length: kms[kms.length - 1],
    at(km) {
      const { i, t } = find(km);
      // From the closer end, which keeps the metres next to a planet.
      const close = t <= 0.5 ? i : i + 1;
      const [t2, t3] = [t * t, t * t * t];
      const across = t <= 0.5 ? 3 * t2 - 2 * t3 : 3 * t2 - 2 * t3 - 1;
      const out = addScaled(
        [0, 0, 0],
        places[close].place,
        sub([0, 0, 0], places[i + 1].place, places[i].place),
        across,
      );
      addScaled(out, out, ways[i], steps[i] * (t3 - 2 * t2 + t));
      return addScaled(out, out, ways[i + 1], steps[i] * (t3 - t2));
    },
    ahead(km) {
      const { i, t } = find(km);
      const t2 = t * t;
      const out = scale([0, 0, 0], legs[i], 6 * (t - t2));
      addScaled(out, out, ways[i], 3 * t2 - 4 * t + 1);
      addScaled(out, out, ways[i + 1], 3 * t2 - 2 * t);
      return length(out) > 0 ? normalize(out, out) : add(out, out, legs[i]);
    },
  };
}
