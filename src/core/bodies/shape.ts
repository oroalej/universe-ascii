import type { BodyDefinition } from '@/core/bodies/types.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

type Radius = BodyDefinition['radius'];

/** Half the three widths of a body, km: towards its prime meridian, a quarter turn on, and north. */
export const semiAxes = ({ axes, equatorial, polar }: Radius): Readonly<Vec3> =>
  axes ?? [equatorial, equatorial, polar];

export const longestRadius = (radius: Radius): number =>
  radius.reach ?? Math.max(...semiAxes(radius));

/** How much wider a planet is at the equator than from pole to pole; 0 for a sphere. */
export const flattening = ({ equatorial, polar }: Radius): number =>
  (equatorial - polar) / equatorial;
