import type { City } from '@/core/birthday/cities.ts';
import { constellationAt } from '@/core/birthday/constellations.ts';
import { geocentric } from '@/core/birthday/journeys.ts';
import { angleBetween, type InSky, type WandererId } from '@/core/birthday/sky.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG } from '@/core/constants.ts';
import { apply, identity } from '@/core/math/mat3.ts';
import { addScaled, cross, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf, groundNormal, groundPoint } from '@/core/orientation/index.ts';

const earth = bodyById('earth')!;

/** How high above the horizon the constellations named for the four directions are, degrees. */
const HALFWAY = 35;

export interface Horizon {
  /** Constellations. */
  overhead: string;
  north: string;
  east: string;
  south: string;
  west: string;
  /** Degrees above the horizon, negative below it. The bending of light in the air is left out. */
  altitude: Record<WandererId, number>;
}

/** What stood where above a city at a moment. */
export function horizonAt(city: City, tdb: number, sky: readonly InSky[]): Horizon {
  const toIcrf = bodyToIcrf(earth.rotation!, tdb, identity());
  const turned = (fixed: Vec3): Vec3 => apply([0, 0, 0], toIcrf, fixed);
  const place = groundPoint(earth.radius, geocentric(city));
  const up = turned(groundNormal(earth.radius, place));
  const east = turned([-Math.sin(city.lon * DEG), Math.cos(city.lon * DEG), 0]);
  const north = cross([0, 0, 0], up, east);
  const ground = turned(place);
  const halfway = (side: Readonly<Vec3>, sign: number): string => {
    const toward = scale([0, 0, 0], up, Math.sin(HALFWAY * DEG));
    addScaled(toward, toward, side, sign * Math.cos(HALFWAY * DEG));
    return constellationAt(normalize(toward, toward));
  };
  const altitude = Object.fromEntries(
    // From the city and not from the centre of the Earth, which matters for the Moon.
    sky.map(({ id, toward }) => [id, 90 - angleBetween(sub([0, 0, 0], toward, ground), up)]),
  ) as Horizon['altitude'];
  return {
    overhead: constellationAt(up),
    ...{ north: halfway(north, 1), south: halfway(north, -1) },
    ...{ east: halfway(east, 1), west: halfway(east, -1) },
    altitude,
  };
}
