import { distance, dot, sub, type Vec3 } from '@/core/math/vec3.ts';

/**
 * Fraction of the Sun's disc that is in view past a planet, 0 in full shadow. Both are treated as
 * spheres; bending of light in the planet's air is left out. All positions share one frame, km.
 */
export function sunlitFraction(
  point: Readonly<Vec3>,
  sun: Readonly<Vec3>,
  sunRadius: number,
  planet: Readonly<Vec3>,
  planetRadius: number,
): number {
  const toSun = sub([0, 0, 0], sun, point);
  const toPlanet = sub([0, 0, 0], planet, point);
  const sunDistance = distance(sun, point);
  const planetDistance = distance(planet, point);
  if (planetDistance >= sunDistance) return 1;
  if (planetDistance <= planetRadius) return 0;
  const a = Math.asin(sunRadius / sunDistance);
  const b = Math.asin(planetRadius / planetDistance);
  const cosine = dot(toSun, toPlanet) / (sunDistance * planetDistance);
  const separation = Math.acos(Math.min(1, Math.max(-1, cosine)));
  if (separation >= a + b) return 1;
  if (separation <= Math.abs(b - a)) return b >= a ? 0 : 1 - (b / a) ** 2;
  // Area of the lens where the two discs overlap.
  const sunPart = Math.acos((separation ** 2 + a ** 2 - b ** 2) / (2 * separation * a));
  const planetPart = Math.acos((separation ** 2 + b ** 2 - a ** 2) / (2 * separation * b));
  const kite =
    0.5 *
    Math.sqrt(
      (a + b - separation) * (separation + a - b) * (separation + b - a) * (separation + a + b),
    );
  return 1 - (a ** 2 * sunPart + b ** 2 * planetPart - kite) / (Math.PI * a ** 2);
}
