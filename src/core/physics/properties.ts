import { G_KM3_KG_S2 } from '@/core/constants.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';

export const massKg = (gm: number): number => gm / G_KM3_KG_S2;

/** Mean surface gravity GM/r^2 in m/s^2, ignoring rotation. */
export const surfaceGravity = (gm: number, radiusKm: number): number => (gm / radiusKm ** 2) * 1000;

/** km/s */
export const escapeVelocity = (gm: number, radiusKm: number): number =>
  Math.sqrt((2 * gm) / radiusKm);

/** g/cm^3 */
export function meanDensity(gm: number, radius: Pick<BodyDefinition['radius'], 'mean'>): number {
  const volumeKm3 = (4 / 3) * Math.PI * radius.mean ** 3;
  // 1 kg/km^3 = 1e-12 g/cm^3
  return (massKg(gm) / volumeKm3) * 1e-12;
}

/** Sunlight at a distance, relative to Earth at 1 au. */
export const relativeSunlight = (distanceAu: number): number => 1 / distanceAu ** 2;
