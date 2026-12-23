import type { BodyDefinition } from '@/core/bodies/types.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';

type Radius = BodyDefinition['radius'];

/** Half the three widths of a body, km: towards its prime meridian, a quarter turn on, and north. */
export const semiAxes = ({ axes, equatorial, polar }: Radius): Readonly<Vec3> =>
  axes ?? [equatorial, equatorial, polar];

export const longestRadius = (radius: Radius): number =>
  radius.reach ?? Math.max(...semiAxes(radius));

/** From the middle of a body to its ground, in a direction on its own axes, km. */
export function groundRadius(radius: Radius, way: Readonly<Vec3>): number {
  const radii = semiAxes(radius);
  return length(way) / Math.hypot(...way.map((value, i) => value / radii[i]));
}

/** How much wider a planet is at the equator than from pole to pole; 0 for a sphere. */
export const flattening = ({ equatorial, polar }: Radius): number =>
  (equatorial - polar) / equatorial;
