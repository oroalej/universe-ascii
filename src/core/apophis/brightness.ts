import { AU_KM } from '@/core/constants.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Absolute magnitude and slope of Apophis, JPL. */
const LIGHT = { h: 19.09, g: 0.24 } as const;

/**
 * How bright it looks from the Earth, as a magnitude: the H, G system of the IAU, Bowell et al. 1989. All places on the
 * same axes, km.
 */
export function magnitudeFrom(
  body: Readonly<Vec3>,
  sun: Readonly<Vec3>,
  eye: Readonly<Vec3>,
): number {
  const [toSun, toEye] = [sun, eye].map((place) => sub([0, 0, 0], place, body));
  const phase = Math.acos(
    Math.min(1, Math.max(-1, dot(toSun, toEye) / (length(toSun) * length(toEye)))),
  );
  const half = Math.tan(Math.min(phase, 3.1) / 2);
  const first = Math.exp(-3.33 * half ** 0.63);
  const second = Math.exp(-1.87 * half ** 1.22);
  const far = (distance(body, sun) / AU_KM) * (distance(body, eye) / AU_KM);
  return LIGHT.h + 5 * Math.log10(far) - 2.5 * Math.log10((1 - LIGHT.g) * first + LIGHT.g * second);
}
