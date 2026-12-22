import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { groundNormal, groundPoint, type SurfacePoint } from '@/core/orientation/index.ts';

/** A moon that throws something up: gravitational parameter in km³/s², and mean radius in km. */
export interface Pull {
  gm: number;
  radius: number;
}

export const pullOf = ({ gm, radius }: BodyDefinition): Pull => ({
  gm: gm ?? 0,
  radius: radius.mean,
});

export const escapeSpeed = ({ gm, radius }: Pull): number => Math.sqrt((2 * gm) / radius);

/** Speed in km/s with which something leaves the ground that rises to a height in km. */
export const launchSpeed = ({ gm, radius }: Pull, height: number): number =>
  Math.sqrt((2 * gm * height) / (radius * (radius + height)));

/** Seconds from the ground to the top and back, straight up. */
export function flightSeconds(pull: Pull, speed: number): number {
  const share = (speed / escapeSpeed(pull)) ** 2;
  if (share >= 1) return Infinity;
  // Half of a stretched ellipse with one end in the middle of the moon.
  const half = pull.radius / (2 * (1 - share));
  const angle = Math.acos(1 - 2 * share);
  return 2 * Math.sqrt(half ** 3 / pull.gm) * (angle + Math.sin(angle));
}

/** A place on the ground on body-fixed axes, in km, and the directions there. */
export function groundFrame(
  radius: BodyDefinition['radius'],
  place: SurfacePoint,
): { ground: Vec3; up: Vec3; east: Vec3; north: Vec3 } {
  const ground = groundPoint(radius, place);
  const up = groundNormal(radius, ground);
  const east = normalize([0, 0, 0], [-ground[1], ground[0], 0]);
  const north = cross([0, 0, 0], up, east);
  return { ground, up, east, north };
}

/** Of a jet that leans over: degrees from straight up, and the way it leans, clockwise from north. */
export function leaning(
  { up, east, north }: Pick<ReturnType<typeof groundFrame>, 'up' | 'east' | 'north'>,
  zenith: number,
  azimuth: number,
): Vec3 {
  const [rise, off] = [Math.cos(zenith * DEG), Math.sin(zenith * DEG)];
  const [n, e] = [off * Math.cos(azimuth * DEG), off * Math.sin(azimuth * DEG)];
  return [0, 1, 2].map((i) => rise * up[i] + n * north[i] + e * east[i]) as Vec3;
}
