import type { asteroids } from '@/app/collisions/dart.ts';
import { heightsAround } from '@/core/collisions/asteroidShapes.ts';
import { ATABAQUE, BODHRAN, directionTo } from '@/core/collisions/didymos.ts';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { clouds } from '@/core/math/noise.ts';
import { addScaled, cross, length, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

export type Asteroids = NonNullable<ReturnType<typeof asteroids>>;

/** Radius of the ground around the place that is drawn with every stone, m. */
export const PATCH = 34;
/** Up to here it takes the place of the rough shape of the asteroid. */
export const CUT = 0.8 * PATCH;

/**
 * The place that DART hits. Its axes point east, north and straight up from the ground, and lengths are in metres from
 * where the box hits.
 */
function makeSite({ dimorphos, site }: Asteroids) {
  const { at, up } = site;
  const north = normalize([0, 0, 0], addScaled([0, 0, 0], [0, 0, 1], up, -up[2]));
  const east = cross([0, 0, 0], north, up);
  /** Its axes as columns, on those of the asteroid. */
  const axes: Mat3 = [
    ...([east[0], north[0], up[0]] as const),
    ...([east[1], north[1], up[1]] as const),
    ...([east[2], north[2], up[2]] as const),
  ];
  const rough = heightsAround(dimorphos, at, axes, PATCH + 2);
  const here = rough(0, 0);
  /** Height of the ground before the impact. Small hills are an example. */
  const height = (x: number, y: number): number => {
    const away = Math.hypot(x, y);
    const hills =
      1.5 * (clouds(0.16 * x, 0.16 * y, 2) - 0.5) + 0.42 * (clouds(0.8 * x, 0.8 * y, 7) - 0.5);
    return (
      rough(x, y) -
      here * (1 - ramp(away, 4, 16)) +
      hills * (1 - ramp(away, 0.7 * PATCH, PATCH)) * (0.4 + 0.6 * ramp(away, 0, 5)) -
      0.6 * ramp(away, 0.84 * PATCH, PATCH)
    );
  };
  /** The two boulders that the solar arrays hit, on both sides of the box: Daly et al. 2023. */
  const [atabaque, bodhran] = [ATABAQUE, BODHRAN].map(({ lat, lon, wide }) => {
    const off = sub([0, 0, 0], scale([0, 0, 0], directionTo(lat, lon), length(at)), at);
    const [x, y] = applyTranspose([0, 0, 0], axes, off);
    // They lie next to the box, not under it.
    const further = Math.max(1, (0.9 + 0.3 * wide) / Math.hypot(x, y));
    const [a, b] = [x * further, y * further];
    return { at: [a, b, height(a, b) + 0.75] as Vec3, wide };
  });
  return { at, axes, height, atabaque, bodhran };
}
export type ImpactSite = ReturnType<typeof makeSite>;

let made: ImpactSite | null = null;
export const impactSite = (known: Asteroids): ImpactSite => (made ??= makeSite(known));
