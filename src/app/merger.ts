import type { CameraPose } from '@/app/CameraRig.ts';
import { GALACTIC_TO_ECLIPTIC, GALAXY_POSITION } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { DEG } from '@/core/constants.ts';
import { LENGTH_KM } from '@/core/gravity/firstWave.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { readTable } from '@/core/math/table.ts';
import { addScaled, cross, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** The place that the camera circles there. */
export const MERGER_PLACE = 'first-wave';

/** How far above the plane of the orbit the camera starts, radians. */
const PITCH = 0.3;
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
  holes: { yaw: 0, pitch: PITCH, distance: 50 * LENGTH_KM },
  waves: { yaw: 0.5, pitch: 0.55, distance: 230 * LENGTH_KM },
} satisfies Record<string, CameraPose>;
export type MergerViewId = keyof typeof MERGER_VIEWS;

/** The camera slowly circles the holes, radians per second. */
const SWEEP = 2.5 * DEG;
/**
 * What the camera does by itself: it sinks to where the light bends most, pulls back to let the waves
 * pass, and returns. Seconds after the crash, pitch, and distance in G M / c^2.
 */
const PATH = [
  [-0.35, PITCH, 50],
  [-0.04, 0.17, 36],
  [0.003, 0.17, 34],
  [0.025, 0.5, 230],
  [0.1, 0.7, 380],
  [0.18, PITCH, 50],
];

/** Moves the camera along with the story, until someone takes over. */
export function guideMerger(simulation: Simulation, realSeconds: number): void {
  const { rig, mergerTime } = simulation;
  if (!rig.guided || rig.flying) return;
  const [pitch, distance] = readTable(PATH, mergerTime.seconds);
  const turn = mergerTime.playing ? SWEEP * realSeconds : 0;
  rig.guide(turn, pitch, simulation.fitDistance(distance * LENGTH_KM));
}

/** Between these distances the real view gives way to the sheet that stands for space. */
const SHEET_FADES = [75 * LENGTH_KM, 130 * LENGTH_KM];
const FADES = [4000 * LENGTH_KM, 40_000 * LENGTH_KM];

export interface MergerView {
  /** Where the camera is relative to the holes, km. */
  offset: Vec3;
  /** How strongly everything is drawn, 0 to 1. */
  strength: number;
  /** How much of the sheet shows instead of the real view, 0 to 1. */
  sheet: number;
}

/** Null from elsewhere. */
export function mergerView({ rig }: Simulation): MergerView | null {
  const offset = rig.offsetFrom(MERGER_PLACE);
  if (!offset) return null;
  const away = length(offset);
  const strength = 1 - ramp(away, FADES);
  return strength > 0 ? { offset, strength, sheet: ramp(away, SHEET_FADES) } : null;
}
