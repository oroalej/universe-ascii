import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import { groundPoint, type SurfacePoint } from '@/core/orientation/index.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';

/**
 * How far somebody has travelled without leaving home. There is no single answer: each journey is
 * measured against something else, and they cannot be added up.
 */
export const JOURNEYS = ['turning', 'orbit', 'galaxy', 'background'] as const;
export type JourneyId = (typeof JOURNEYS)[number];
/** km, or km/s. */
export type PerJourney = Record<JourneyId, number>;

/** Turns of the Earth against the stars in a day: IERS Conventions 2010, eq. 5.15. */
const TURNS_PER_DAY = 1.002737811911354;

const earth = bodyById('earth')!;

/** The angle at the centre of the Earth for a latitude on a map, degrees. */
export function geocentric({ lat, lon }: SurfacePoint): SurfacePoint {
  const { equatorial, polar } = earth.radius;
  const ratio = (polar / equatorial) ** 2;
  return { lat: Math.atan2(Math.sin(lat * DEG) * ratio, Math.cos(lat * DEG)) / DEG, lon };
}

/** Around the axis of the Earth, once: the circle of a latitude on a map, km. */
export function circleOf(lat: number): number {
  const [x, y] = groundPoint(earth.radius, geocentric({ lat, lon: 0 }));
  return TAU * Math.hypot(x, y);
}

/** Speed of the ground at a latitude on a map, km/s. */
export const turningSpeed = (lat: number): number =>
  (circleOf(lat) * TURNS_PER_DAY) / SECONDS_PER_DAY;

export const turnsIn = (days: number): number => days * TURNS_PER_DAY;

const frameOf = (id: 'galaxy' | 'cmb'): Vec3 =>
  motionFrames.find((frame) => frame.id === id)!.velocity;
/** Velocity of the whole solar system on ICRF axes, km/s. */
const DRIFT = { galaxy: frameOf('galaxy'), background: frameOf('cmb') } as const;

/** Places per year. The course in between is straight to a two-thousandth of the way to the Sun. */
const PER_YEAR = 96;
const STEP = DAYS_PER_JULIAN_YEAR / PER_YEAR;

/** The Earth from the day somebody was born on, and how far it has come by any later day. */
export class LifePath {
  readonly born: number;
  readonly lat: number;
  /** Days from one place to the next. */
  readonly step = STEP;
  /** How many places are known so far. */
  known = 0;
  readonly count: number;
  /** From the centre of mass of the solar system, ecliptic axes, km. */
  readonly places: Float32Array;
  /** km covered since birth, at each place. */
  private readonly covered: Record<Exclude<JourneyId, 'turning'>, Float64Array>;
  private readonly speeds: Record<Exclude<JourneyId, 'turning'>, Float64Array>;
  private readonly system: SolarSystem;

  /** @param until up to which day, TDB; one more place follows after it */
  constructor(system: SolarSystem, born: number, until: number, lat: number) {
    this.system = system;
    this.born = born;
    this.lat = lat;
    this.count = Math.max(1, Math.ceil((until - born) / STEP)) + 1;
    this.places = new Float32Array(this.count * 3);
    const list = () => ({
      orbit: new Float64Array(this.count),
      galaxy: new Float64Array(this.count),
      background: new Float64Array(this.count),
    });
    this.covered = list();
    this.speeds = list();
  }

  get complete(): boolean {
    return this.known === this.count;
  }

  /** Works out some more places. False when the positions for them are not there yet. */
  extend(places: number): boolean {
    const own = createState();
    const sun = createState();
    const { system, speeds, covered } = this;
    const end = Math.min(this.count, this.known + places);
    for (let i = this.known; i < end; i++) {
      const tdb = this.born + i * STEP;
      if (!system.stateAt('earth', tdb, own) || !system.stateAt('sun', tdb, sun)) return false;
      this.places.set(apply([0, 0, 0], ICRF_TO_ECLIPTIC, own.position), i * 3);
      const { velocity: v } = own;
      speeds.orbit[i] = distance(v, sun.velocity);
      for (const id of ['galaxy', 'background'] as const) {
        const drift = DRIFT[id];
        speeds[id][i] = Math.hypot(v[0] + drift[0], v[1] + drift[1], v[2] + drift[2]);
      }
      if (i > 0) {
        for (const id of ['orbit', 'galaxy', 'background'] as const) {
          const mean = (speeds[id][i - 1] + speeds[id][i]) / 2;
          covered[id][i] = covered[id][i - 1] + mean * STEP * SECONDS_PER_DAY;
        }
      }
      this.known = i + 1;
    }
    return true;
  }

  /** How far it is since birth, km. */
  coveredBy(tdb: number): PerJourney {
    const { covered } = this;
    return {
      turning: turningSpeed(this.lat) * Math.max(0, tdb - this.born) * SECONDS_PER_DAY,
      orbit: this.valueAt(covered.orbit, tdb),
      galaxy: this.valueAt(covered.galaxy, tdb),
      background: this.valueAt(covered.background, tdb),
    };
  }

  /** How fast it goes, km/s. */
  speedAt(tdb: number): PerJourney {
    const { speeds } = this;
    return {
      turning: turningSpeed(this.lat),
      orbit: this.valueAt(speeds.orbit, tdb),
      galaxy: this.valueAt(speeds.galaxy, tdb),
      background: this.valueAt(speeds.background, tdb),
    };
  }

  /** Where the Earth was, on the line through the known places. Ecliptic axes, km. */
  placeAt(tdb: number): Vec3 {
    const { places } = this;
    const { from, share } = this.between(tdb);
    const at = (axis: number): number => {
      const start = places[from * 3 + axis];
      return start + (places[from * 3 + 3 + axis] - start) * share;
    };
    return [at(0), at(1), at(2)];
  }

  private between(tdb: number): { from: number; share: number } {
    const last = Math.max(1, this.known - 1);
    const place = Math.min(last, Math.max(0, (tdb - this.born) / STEP));
    const from = Math.min(last - 1, Math.floor(place));
    return { from, share: place - from };
  }

  private valueAt(list: Float64Array, tdb: number): number {
    const { from, share } = this.between(tdb);
    return list[from] + (list[from + 1] - list[from]) * share;
  }
}

/** The way that the whole solar system goes in a day, on ecliptic axes, km. */
export function dailyDrift(journey: 'galaxy' | 'background'): Vec3 {
  const [x, y, z] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, DRIFT[journey]);
  return [x * SECONDS_PER_DAY, y * SECONDS_PER_DAY, z * SECONDS_PER_DAY];
}

/** Speed of the whole solar system, km/s. */
export const driftSpeed = (journey: 'galaxy' | 'background'): number => length(DRIFT[journey]);
/** Where the solar system is heading, on ICRF axes. */
export const headingOf = (journey: 'galaxy' | 'background'): Readonly<Vec3> => DRIFT[journey];
