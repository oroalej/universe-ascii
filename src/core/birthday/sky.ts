import { constellationAt } from '@/core/birthday/constellations.ts';
import { DEG, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';

/** What people have always seen wander among the stars, and the planets found since. */
export const WANDERERS = [
  ...(['sun', 'moon', 'mercury', 'venus', 'mars'] as const),
  ...(['jupiter', 'saturn', 'uranus', 'neptune'] as const),
] as const;
export type WandererId = (typeof WANDERERS)[number];

/** Something in the sky, as seen from the centre of the Earth. */
export interface InSky {
  id: WandererId;
  /** From the Earth, on ICRF axes, km. */
  toward: Vec3;
  /** km. */
  distance: number;
  constellation: string;
  /** Angle from the Sun, degrees. */
  fromSun: number;
  /** Whether it was up before sunrise or after sunset. */
  side: 'morning' | 'evening';
  /** Whether it moved against the usual direction among the stars. */
  backwards: boolean;
}

const earth = createState();
const other = createState();

/**
 * From the centre of the Earth to where something is seen: its light left a while ago. Null without
 * positions for that date.
 */
export function seenFromEarth(system: SolarSystem, id: string, tdb: number): Vec3 | null {
  if (!system.stateAt('earth', tdb, earth)) return null;
  const out: Vec3 = [0, 0, 0];
  let light = 0;
  for (let pass = 0; pass < 3; pass++) {
    if (!system.stateAt(id, tdb - light, other)) return null;
    sub(out, other.position, earth.position);
    light = length(out) / SPEED_OF_LIGHT_KMS / SECONDS_PER_DAY;
  }
  return out;
}

export const angleBetween = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  Math.acos(Math.min(1, Math.max(-1, dot(a, b) / length(a) / length(b)))) / DEG;

/** From -180 to 180. */
export const wrapped = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Along the yearly path of the Sun, degrees. */
export function eclipticLongitude(icrf: Readonly<Vec3>): number {
  const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
  return Math.atan2(y, x) / DEG;
}

/** Everything that wanders among the stars, on one date. Null without positions for it. */
export function skyAt(system: SolarSystem, tdb: number): InSky[] | null {
  const sun = seenFromEarth(system, 'sun', tdb);
  if (!sun) return null;
  const sunLongitude = eclipticLongitude(sun);
  const sky: InSky[] = [];
  for (const id of WANDERERS) {
    const toward = seenFromEarth(system, id, tdb);
    // Half a day on either side tells which way it goes.
    const before = seenFromEarth(system, id, tdb - 0.5);
    const after = seenFromEarth(system, id, tdb + 0.5);
    if (!toward || !before || !after) return null;
    sky.push({
      ...{ id, toward, distance: length(toward) },
      constellation: constellationAt(toward),
      fromSun: angleBetween(toward, sun),
      side: wrapped(eclipticLongitude(toward) - sunLongitude) > 0 ? 'evening' : 'morning',
      backwards: wrapped(eclipticLongitude(after) - eclipticLongitude(before)) < 0,
    });
  }
  return sky;
}
