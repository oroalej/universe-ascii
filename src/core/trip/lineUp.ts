import { bodyById } from '@/core/bodies/index.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { orbitAroundSun } from '@/core/ephemeris/planetOrbit.ts';
import type { Arrangement, SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, addScaled, dot, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import type { OsculatingOrbit } from '@/core/physics/orbit.ts';

/** All planets in one line, each on its real orbit. Nothing in here is a date on which that happens. */

export const PLANETS = [
  ...(['mercury', 'venus', 'earth', 'mars'] as const),
  ...(['jupiter', 'saturn', 'uranus', 'neptune'] as const),
] as const;
type PlanetId = (typeof PLANETS)[number];

/**
 * Ecliptic longitude of the line, radians: that of the front of the heliosphere, where its edge is closest
 * (see `HELIOSPHERE_NOSE`).
 */
const LINE_LONGITUDE = 255.8 * DEG;

/** The shorter way round from one angle to another, radians. */
export const turnTo = (from: number, to: number): number => {
  const turn = (to - from) % TAU;
  return turn > TAU / 2 ? turn - TAU : turn < -TAU / 2 ? turn + TAU : turn;
};

/** A place on an ellipse, from its focus, km. */
export function placeOn({ center, major, minor }: OsculatingOrbit, anomaly: number): Vec3 {
  const out = addScaled([0, 0, 0], center, major, Math.cos(anomaly));
  return addScaled(out, out, minor, Math.sin(anomaly));
}

/**
 * Eccentric anomaly at which an ellipse on ICRF axes crosses an ecliptic longitude, radians. The place is
 * across from the direction 90 degrees further: A cos E + B sin E = C.
 */
export function anomalyAt(orbit: OsculatingOrbit, longitude: number): number {
  const [c, s] = [Math.cos(longitude), Math.sin(longitude)];
  const across = apply([0, 0, 0], ECLIPTIC_TO_ICRF, [-s, c, 0]);
  const along = apply([0, 0, 0], ECLIPTIC_TO_ICRF, [c, s, 0]);
  const [a, b] = [dot(across, orbit.major), dot(across, orbit.minor)];
  const middle = Math.atan2(b, a);
  const apart = Math.acos(-dot(across, orbit.center) / Math.hypot(a, b));
  const first = middle + apart;
  return dot(placeOn(orbit, first), along) > 0 ? first : middle - apart;
}

/** Ecliptic longitude of a place on ICRF axes, radians. */
export function longitudeOf(place: Readonly<Vec3>): number {
  const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, place);
  return Math.atan2(y, x);
}

/** Where a planet really is, and how far that is from another place on its orbit, on ICRF axes, km. */
function moved(
  system: SolarSystem,
  id: string,
  tdb: number,
  sun: Readonly<StateVector>,
  longitude: number,
): { shift: Vec3; anomaly: number } | null {
  const orbit = orbitAroundSun(system, bodyById(id)!, tdb, sun);
  if (!orbit) return null;
  const anomaly = anomalyAt(orbit, longitude);
  const shift = placeOn(orbit, anomaly);
  return { shift: sub(shift, shift, placeOn(orbit, orbit.eccentricAnomaly)), anomaly };
}

/** The longitudes of the planets on a date, as seen from what they circle. Null without data. */
export function realLongitudes(system: SolarSystem, tdb: number): number[] | null {
  const sun = createState();
  if (!system.stateAt('sun', tdb, sun)) return null;
  const longitudes = PLANETS.map((id) => {
    const orbit = orbitAroundSun(system, bodyById(id)!, tdb, sun);
    return orbit && longitudeOf(placeOn(orbit, orbit.eccentricAnomaly));
  });
  return longitudes.every((longitude) => longitude !== null) ? longitudes : null;
}

/** A place in the line, from the Sun on ecliptic axes, km. Null without data. */
export function placeInLine(system: SolarSystem, id: PlanetId | 'moon', tdb: number): Vec3 | null {
  const [sun, own] = [createState(), createState()];
  if (!system.stateAt('sun', tdb, sun) || !system.stateAt(id, tdb, own)) return null;
  const change = moved(system, id === 'moon' ? 'earth' : id, tdb, sun, LINE_LONGITUDE);
  if (!change) return null;
  const place = sub([0, 0, 0], own.position, sun.position);
  return apply(place, ICRF_TO_ECLIPTIC, add(place, place, change.shift));
}

/** Holds each planet at a longitude of its orbit, for as long as a snapshot has it. */
export class LineUp implements Arrangement {
  version = 0;
  private longitudes: readonly number[] = [];
  private readonly shifts = new Map<string, { shift: Vec3; anomaly: number }>();
  private done = '';

  constructor(private readonly system: SolarSystem) {}

  /** Where the planets are to be, in the order of `PLANETS`, radians. */
  place(longitudes: readonly number[]): void {
    if (longitudes.every((longitude, i) => longitude === this.longitudes[i])) return;
    this.longitudes = longitudes;
    this.version++;
  }

  shiftOf(id: string, tdb: number, sun: Readonly<StateVector>): Readonly<Vec3> | undefined {
    const now = `${tdb}:${this.version}`;
    if (now !== this.done) {
      this.done = now;
      this.shifts.clear();
      PLANETS.forEach((planet, i) => {
        const longitude = this.longitudes[i];
        const change = longitude !== undefined && moved(this.system, planet, tdb, sun, longitude);
        if (change) this.shifts.set(planet, change);
      });
    }
    return this.shifts.get(id)?.shift;
  }

  anomalyOf(id: string): number | undefined {
    return this.shifts.get(id)?.anomaly;
  }
}

/** Longitudes on the way from one arrangement to another, each planet along its shorter way. */
export const between = (
  from: readonly number[],
  to: readonly number[],
  share: number,
): readonly number[] => from.map((start, i) => start + turnTo(start, to[i]) * share);

export const IN_LINE: readonly number[] = PLANETS.map(() => LINE_LONGITUDE);

/** Which way the line runs, on ecliptic axes. */
export const LINE: Readonly<Vec3> = scale(
  [0, 0, 0],
  [Math.cos(LINE_LONGITUDE), Math.sin(LINE_LONGITUDE), 0],
  1,
);
