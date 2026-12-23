import { angleBetween, eclipticLongitude, seenFromEarth, wrapped } from '@/core/birthday/sky.ts';
import { DEG, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { addScaled, length, sub, type Vec3 } from '@/core/math/vec3.ts';

export const PRINCIPAL_PHASES = ['New Moon', 'First quarter', 'Full Moon', 'Last quarter'] as const;
const BETWEEN = ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent'] as const;

export interface MoonPhase {
  name: string;
  /** How far the Moon is ahead of the Sun along its path, degrees from 0 to 360. */
  ahead: number;
  /** Lit share of the side that faces the Earth. */
  lit: number;
  /** From the centre of the Earth, km. */
  distance: number;
  /** Days since the new Moon before. */
  age: number;
}

/** Mean time from one new Moon to the next, days: Meeus, "Astronomical Algorithms" (1998), ch. 49. */
export const LUNATION_DAYS = 29.530588861;
/** The Moon gains this much on the Sun in a day, on average. */
const GAIN = 360 / LUNATION_DAYS;

const earth = createState();

/** Where something seems to be: the speed of the Earth shifts everything forward a little (aberration). */
const longitudeOf = (toward: Readonly<Vec3>): number =>
  eclipticLongitude(
    addScaled([0, 0, 0], toward, earth.velocity, length(toward) / SPEED_OF_LIGHT_KMS),
  );

/** Null without positions for that date. */
function aheadAt(system: SolarSystem, tdb: number): number | null {
  const moon = seenFromEarth(system, 'moon', tdb);
  const sun = seenFromEarth(system, 'sun', tdb);
  if (!moon || !sun || !system.stateAt('earth', tdb, earth)) return null;
  const ahead = longitudeOf(moon) - longitudeOf(sun);
  return ((ahead % 360) + 360) % 360;
}

/**
 * The closest moment to a date at which the Moon is a certain angle ahead of the Sun: 0 for a new
 * Moon, 180 for a full one. TDB days, or null without positions for that date.
 */
export function closestPhase(system: SolarSystem, tdb: number, wanted: number): number | null {
  let at = tdb;
  for (let i = 0; i < 8; i++) {
    const ahead = aheadAt(system, at);
    if (ahead === null) return null;
    at += wrapped(wanted - ahead) / GAIN;
  }
  return at;
}

export interface DatedPhase {
  name: (typeof PRINCIPAL_PHASES)[number];
  tdb: number;
}

/** The four phases around a date that come closest to it, by date. Empty without positions. */
export function phasesAround(system: SolarSystem, tdb: number): DatedPhase[] {
  return PRINCIPAL_PHASES.flatMap((name, i) => {
    const at = closestPhase(system, tdb, i * 90);
    return at === null ? [] : [{ name, tdb: at }];
  }).sort((a, b) => a.tdb - b.tdb);
}

export function moonPhaseAt(system: SolarSystem, tdb: number): MoonPhase | null {
  const moon = seenFromEarth(system, 'moon', tdb);
  const sun = seenFromEarth(system, 'sun', tdb);
  const ahead = aheadAt(system, tdb);
  const newest = closestPhase(system, tdb - (ahead ?? 0) / GAIN, 0);
  if (!moon || !sun || ahead === null || newest === null) return null;
  // Seen from the Moon, between the Earth and the Sun.
  const phaseAngle = angleBetween([-moon[0], -moon[1], -moon[2]], sub([0, 0, 0], sun, moon));
  // A named phase counts for half a day on either side.
  const nearest = Math.round(ahead / 90);
  const named = Math.abs(ahead - nearest * 90) < GAIN / 2;
  return {
    name: named ? PRINCIPAL_PHASES[nearest % 4] : BETWEEN[Math.floor(ahead / 90)],
    ahead,
    lit: (1 + Math.cos(phaseAngle * DEG)) / 2,
    distance: length(moon),
    age: tdb - newest,
  };
}
