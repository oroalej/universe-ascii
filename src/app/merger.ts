import type { CameraPose } from '@/app/CameraRig.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { LENGTH_KM } from '@/core/gravity/firstWave.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** The place that the camera circles there. */
export const MERGER_PLACE = 'first-wave';

/** How far above the plane of the orbit the camera starts, radians. */
const PITCH = 0.46;
/** Lean of the Milky Way behind the holes in that view, radians. */
const LEAN = 0.5;

/**
 * Axes of the orbit: x to where the camera starts, z out of its plane. How it really lies is not known.
 * This way the middle of the Milky Way stands behind the holes at first.
 */
export const MERGER_AXES: Mat3 = (() => {
  const back = normalize([0, 0, 0], scale([0, 0, 0], GALAXY_POSITION, -1));
  const north: Vec3 = [GALACTIC_TO_ECLIPTIC[2], GALACTIC_TO_ECLIPTIC[5], GALACTIC_TO_ECLIPTIC[8]];
  const aside = cross([0, 0, 0], north, back);
  const up = addScaled([0, 0, 0], scale([0, 0, 0], north, Math.cos(LEAN)), aside, Math.sin(LEAN));
  addScaled(up, up, back, -up.reduce((sum, value, i) => sum + value * back[i], 0));
  normalize(up, up);
  const z = addScaled([0, 0, 0], scale([0, 0, 0], back, Math.sin(PITCH)), up, Math.cos(PITCH));
  const x = addScaled([0, 0, 0], scale([0, 0, 0], back, Math.cos(PITCH)), up, -Math.sin(PITCH));
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
})();

/** From outside the widest orbit to outside the waves, km. */
export const MERGER_ZOOM = { min: 20 * LENGTH_KM, max: 1500 * LENGTH_KM };

/** Views from close by and from where the waves show. */
export const MERGER_VIEWS = {
  holes: { yaw: 0, pitch: PITCH, distance: 43 * LENGTH_KM },
  waves: { yaw: 0.5, pitch: 0.75, distance: 560 * LENGTH_KM },
} satisfies Record<string, CameraPose>;
export type MergerViewId = keyof typeof MERGER_VIEWS;

/** Next to the holes the waves step back, or they would cover them. */
const WAVES = { least: 0.3, near: [50 * LENGTH_KM, 260 * LENGTH_KM] };
const FADES = [4000 * LENGTH_KM, 40_000 * LENGTH_KM];

export interface MergerView {
  /** Where the camera is relative to the holes, km. */
  offset: Vec3;
  /** How strongly everything is drawn, and the waves apart from that, 0 to 1. */
  strength: number;
  waves: number;
}

/** Null from elsewhere. */
export function mergerView({ rig }: Simulation): MergerView | null {
  const offset = rig.offsetFrom(MERGER_PLACE);
  if (!offset) return null;
  const away = length(offset);
  const strength = 1 - ramp(away, FADES);
  const waves = WAVES.least + (1 - WAVES.least) * ramp(away, WAVES.near);
  return strength > 0 ? { offset, strength, waves } : null;
}
