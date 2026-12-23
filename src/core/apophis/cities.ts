import { magnitudeFrom } from '@/core/apophis/brightness.ts';
import { FLYBY } from '@/core/apophis/flyby.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { geocentric } from '@/core/birthday/journeys.ts';
import { DEG } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes, groundNormal, groundPoint } from '@/core/orientation/index.ts';

const earth = bodyById('earth')!;

/** Some cities from which it can be seen, or not. Places and time zones from GeoNames, latitude as on a map. */
export const CITIES = [
  { id: 'sydney', name: 'Sydney', lat: -33.87, lon: 151.21, zone: 'Australia/Sydney' },
  { id: 'perth', name: 'Perth', lat: -31.95, lon: 115.86, zone: 'Australia/Perth' },
  { id: 'manila', name: 'Manila', lat: 14.6, lon: 120.98, zone: 'Asia/Manila' },
  { id: 'jakarta', name: 'Jakarta', lat: -6.21, lon: 106.85, zone: 'Asia/Jakarta' },
  { id: 'colombo', name: 'Colombo', lat: 6.94, lon: 79.85, zone: 'Asia/Colombo' },
  { id: 'mumbai', name: 'Mumbai', lat: 19.07, lon: 72.88, zone: 'Asia/Kolkata' },
  { id: 'dubai', name: 'Dubai', lat: 25.08, lon: 55.31, zone: 'Asia/Dubai' },
  {
    id: 'antananarivo',
    name: 'Antananarivo',
    lat: -18.91,
    lon: 47.54,
    zone: 'Indian/Antananarivo',
  },
  { id: 'nairobi', name: 'Nairobi', lat: -1.28, lon: 36.82, zone: 'Africa/Nairobi' },
  { id: 'cairo', name: 'Cairo', lat: 30.06, lon: 31.25, zone: 'Africa/Cairo' },
  { id: 'cape-town', name: 'Cape Town', lat: -33.93, lon: 18.42, zone: 'Africa/Johannesburg' },
  { id: 'rome', name: 'Rome', lat: 41.89, lon: 12.51, zone: 'Europe/Rome' },
  { id: 'lagos', name: 'Lagos', lat: 6.45, lon: 3.39, zone: 'Africa/Lagos' },
  { id: 'london', name: 'London', lat: 51.51, lon: -0.13, zone: 'Europe/London' },
  { id: 'dakar', name: 'Dakar', lat: 14.69, lon: -17.44, zone: 'Africa/Dakar' },
  { id: 'recife', name: 'Recife', lat: -8.05, lon: -34.88, zone: 'America/Recife' },
] as const;
export type Watching = Pick<(typeof CITIES)[number], 'name'> & { lat: number; lon: number };

/** The Sun this far below the horizon leaves a sky that is dark enough, degrees: from the end of dusk for the eye on. */
export const DARK = { from: -6, full: -12 } as const;

export interface FromCity {
  /** From the middle of the Earth on ecliptic axes, km, and straight up from there. */
  place: Vec3;
  up: Vec3;
  /** Degrees above the horizon, for Apophis and for the Sun. */
  altitude: number;
  sun: number;
  /** Whether Apophis is up in a dark sky. */
  seen: boolean;
}

/**
 * What stands above a city at a moment.
 * @param apophis from the middle of the Earth on ecliptic axes, km, like the Sun
 */
export function seenFromCity(
  { lat, lon }: Watching,
  tdb: number,
  apophis: Readonly<Vec3>,
  sun: Readonly<Vec3>,
): FromCity {
  const axes = bodyAxes(earth, tdb);
  const ground = groundPoint(earth.radius, geocentric({ lat, lon }));
  const place = apply([0, 0, 0], axes, ground);
  const up = apply([0, 0, 0], axes, groundNormal(earth.radius, ground));
  const heightOf = (target: Readonly<Vec3>): number => {
    const way = sub([0, 0, 0], target, place);
    return Math.asin(dot(up, normalize(way, way))) / DEG;
  };
  const [altitude, low] = [heightOf(apophis), heightOf(sun)];
  return { place, up, altitude, sun: low, seen: altitude > 0 && low < DARK.from };
}

/** Lower than this, haze and houses hide it, degrees. */
const CLEAR = 10;
/** The faintest that an eye can see in a dark place, as a magnitude. */
export const EYE = 6;
/** Hours from the closest approach in which it can be bright enough at all, and how closely they are looked at. */
const WATCHED = { from: -26, to: 4, step: 1 / 12 } as const;

export interface CityNight {
  /** TDB days since J2000 from when to when it can be seen without a telescope, and when it is brightest. */
  from: number;
  to: number;
  best: number;
  /** At that moment. */
  magnitude: number;
  altitude: number;
}

/**
 * The night of the flyby over a city, in clear air. Null where it cannot be seen without a telescope.
 * @param around from the middle of the Earth on ecliptic axes, km
 */
export function nightOver(
  city: Watching,
  around: (tdb: number) => { apophis: Readonly<Vec3>; sun: Readonly<Vec3> } | null,
): CityNight | null {
  const seen: { tdb: number; magnitude: number; altitude: number }[] = [];
  for (let hours = WATCHED.from; hours <= WATCHED.to; hours += WATCHED.step) {
    const tdb = FLYBY.closest + hours / 24;
    const places = around(tdb);
    if (!places) continue;
    const { place, altitude, sun } = seenFromCity(city, tdb, places.apophis, places.sun);
    if (altitude < CLEAR || sun > DARK.from) continue;
    const magnitude = magnitudeFrom(places.apophis, places.sun, place);
    if (magnitude <= EYE) seen.push({ tdb, magnitude, altitude });
  }
  if (seen.length === 0) return null;
  const { tdb, ...best } = seen.reduce((a, b) => (b.magnitude < a.magnitude ? b : a));
  return { from: seen[0].tdb, to: seen[seen.length - 1].tdb, best: tdb, ...best };
}
