import type { CameraPose } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { cross, normalize, scale, sub } from '@/core/math/vec3.ts';
import { coast } from '@/core/physics/coast.ts';
import {
  type CometActivity,
  cometActivity,
  type CometId,
  type CometState,
  cometState,
  flareAt,
  nearestPerihelion,
} from '@/core/physics/cometTails.ts';
import { isVisitor } from '@/core/visitors/index.ts';

/** Half of the picture is this share of the camera's distance, with some room at the edge. */
const TAIL_VIEW = 2.2;
/** Off the axis of the orbit, so that the view has some depth. */
const TILT = 25 * DEG;
/** Days for which the camera leaves room for a growing tail. */
const AHEAD = 60;

export interface ActiveComet {
  /** Relative to the Sun, on ICRF axes. */
  orbit: StateVector;
  now: CometState;
}

/** A comet and its tails at the date on the clock; null when there is no position for it. */
export function cometNow({ snapshot }: Simulation, id: CometId): ActiveComet | null {
  const own = snapshot.get(id);
  const sun = snapshot.get('sun');
  if (!own || !sun) return null;
  const orbit = {
    position: sub([0, 0, 0], own.position, sun.position),
    velocity: sub([0, 0, 0], own.velocity, sun.velocity),
  };
  const activity: CometActivity = cometActivity[id];
  return { orbit, now: cometState(activity, orbit, flareAt(activity, snapshot.tdb)) };
}

/**
 * How much of a tail shows from this far away, from 0 to 1. The story of a visitor goes right up to its
 * nucleus, where the tail behind it would be nothing but fog.
 */
export const tailShare = (id: CometId, cameraDistance: number, length: number): number =>
  isVisitor(id) ? ramp(cameraDistance / length, [0.03, 0.3]) : 1;

/** The same for the haze around the nucleus. From inside it is too thin to see. */
export const hazeShare = (id: CometId, cameraDistance: number, width: number): number =>
  ramp(cameraDistance / width, isVisitor(id) ? [0.2, 1.6] : [0.05, 0.8]);

/** Looks down on the plane that the comet moves in, where both tails spread out. */
export function tailPose(simulation: Simulation, id: CometId): Partial<CameraPose> {
  const comet = cometNow(simulation, id);
  if (!comet) return {};
  const { position, velocity } = comet.orbit;
  // The longest that the tails get while somebody watches.
  let extent = 0;
  const { tdb } = simulation.snapshot;
  const untilPerihelion = nearestPerihelion(cometActivity[id], tdb) - tdb;
  const days = Math.min(AHEAD, Math.max(10, untilPerihelion + 10));
  for (let i = 0; i <= 12; i++) {
    const then = coast(comet.orbit, GM_SUN, ((days * i) / 12) * SECONDS_PER_DAY);
    const { gasTail, dustTail, coma } = cometState(cometActivity[id], then);
    extent = Math.max(extent, gasTail, dustTail, coma);
  }
  const normal = normalize([0, 0, 0], cross([0, 0, 0], position, velocity));
  apply(normal, ICRF_TO_ECLIPTIC, normal);
  // From the north, which is up on the screen.
  if (normal[2] < 0) scale(normal, normal, -1);
  const pitch = Math.asin(normal[2]);
  return {
    yaw: Math.atan2(normal[1], normal[0]),
    pitch: pitch > 45 * DEG ? pitch - TILT : pitch + TILT,
    distance: simulation.fitDistance(extent * TAIL_VIEW),
  };
}
