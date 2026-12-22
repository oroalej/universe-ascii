import { apply, applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import { type Vec3, add, addScaled, copy, distance, length, lerp, sub } from '@/core/math/vec3.ts';

export interface CameraPose {
  yaw: number;
  pitch: number;
  distance: number;
}

interface Flight {
  /** The start is kept relative to a body, so that it travels along with it. */
  fromId: string;
  fromOffset: Vec3;
  fromDistance: number;
  elapsed: number;
}

export type LocateBody = (id: string, out: Vec3) => boolean;

const FLIGHT_SECONDS = 2.2;
const MAX_PITCH = Math.PI / 2 - 0.01;
export const MAX_DISTANCE_KM = 3e11;
/** Higher is snappier: fraction of the remaining way closed per second, as an exponent. */
const DAMPING = 9;

const smootherstep = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * An orbit camera that spans thirteen orders of magnitude. It works in doubles on ecliptic
 * axes (km, z towards the ecliptic north pole); distance is handled on a log scale.
 */
export class CameraRig {
  /** Camera position relative to the solar system barycentre, km. */
  readonly position: Vec3 = [0, 0, 0];
  /** The point the camera circles: the focused body, or a point on the way to it. */
  readonly focusPosition: Vec3 = [0, 0, 0];
  /** Which way is up on the screen. */
  readonly up: Vec3 = [0, 0, 1];
  focusId: string;
  yaw: number;
  pitch: number;
  distance: number;
  minDistance = 1;
  maxDistance = MAX_DISTANCE_KM;

  /** Columns are the axes that yaw and pitch refer to: the ecliptic, or an orbit to ride along. */
  private axes: Mat3 = identity();
  private targetYaw: number;
  private targetPitch: number;
  private targetDistance: number;
  private flight: Flight | null = null;
  /** Last known position of the focused body. */
  private readonly destination: Vec3 = [0, 0, 0];
  private readonly from: Vec3 = [0, 0, 0];

  constructor(focusId: string, pose: CameraPose) {
    this.focusId = focusId;
    this.yaw = this.targetYaw = pose.yaw;
    this.pitch = this.targetPitch = pose.pitch;
    this.distance = this.targetDistance = pose.distance;
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  rotate(deltaYaw: number, deltaPitch: number): void {
    this.targetYaw += deltaYaw;
    this.targetPitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.targetPitch + deltaPitch));
  }

  zoom(factor: number): void {
    this.targetDistance = this.clampDistance(this.targetDistance * factor);
  }

  /** Changes what yaw and pitch refer to, and keeps looking in the same direction. */
  setAxes(axes: Mat3): void {
    const [x, y, z] = applyTranspose([0, 0, 0], axes, this.backward);
    this.axes = axes;
    this.yaw = this.targetYaw = Math.atan2(y, x);
    this.pitch = this.targetPitch = Math.asin(Math.min(1, Math.max(-1, z)));
  }

  /** Turns the camera together with its axes. */
  followAxes(axes: Mat3): void {
    this.axes = axes;
  }

  /** Moves to another body, or to another pose around the same one. */
  flyTo(id: string, minDistance: number, pose: Partial<CameraPose>): void {
    this.flight = {
      fromId: this.focusId,
      // Zero, unless this interrupts another flight.
      fromOffset: sub([0, 0, 0], this.focusPosition, this.destination),
      fromDistance: this.distance,
      elapsed: 0,
    };
    this.focusId = id;
    this.minDistance = minDistance;
    this.targetDistance = this.clampDistance(pose.distance ?? this.targetDistance);
    if (pose.yaw !== undefined) {
      // Turn the short way round.
      const turn = pose.yaw - this.yaw;
      this.targetYaw = this.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
    }
    if (pose.pitch !== undefined) this.targetPitch = pose.pitch;
  }

  /** Skips the flight, for a first frame or for people who prefer reduced motion. */
  settle(): void {
    this.flight = null;
    this.yaw = this.targetYaw;
    this.pitch = this.targetPitch;
    this.distance = this.targetDistance;
    this.turnUp(1);
  }

  update(seconds: number, locate: LocateBody): void {
    // If the focus has no position for this date, stay at its last known place.
    locate(this.focusId, this.destination);
    copy(this.focusPosition, this.destination);
    const ease = 1 - Math.exp(-DAMPING * seconds);

    if (this.flight) {
      this.flight.elapsed += seconds;
      const t = Math.min(1, this.flight.elapsed / FLIGHT_SECONDS);
      const s = smootherstep(t);
      this.advanceFlight(s, locate);
      const turn = 1 - Math.exp(-DAMPING * 0.4 * seconds);
      this.yaw += (this.targetYaw - this.yaw) * turn;
      this.pitch += (this.targetPitch - this.pitch) * turn;
      if (t >= 1) this.flight = null;
    } else {
      this.yaw += (this.targetYaw - this.yaw) * ease;
      this.pitch += (this.targetPitch - this.pitch) * ease;
      this.distance *= (this.targetDistance / this.distance) ** ease;
    }

    addScaled(this.position, this.focusPosition, this.backward, this.distance);
    this.turnUp(this.flight ? 1 - Math.exp(-DAMPING * 0.4 * seconds) : ease);
  }

  private turnUp(share: number): void {
    const { up, axes } = this;
    lerp(up, up, [axes[2], axes[5], axes[8]], share);
    const size = length(up) || 1;
    for (let i = 0; i < 3; i++) up[i] /= size;
  }

  /** Unit vector from the focus towards the camera. */
  get backward(): Vec3 {
    const cosPitch = Math.cos(this.pitch);
    return apply([0, 0, 0], this.axes, [
      cosPitch * Math.cos(this.yaw),
      cosPitch * Math.sin(this.yaw),
      Math.sin(this.pitch),
    ]);
  }

  private advanceFlight(s: number, locate: LocateBody): void {
    const flight = this.flight;
    if (!flight) return;
    const from = Math.log(flight.fromDistance);
    const to = Math.log(this.targetDistance);
    let lift = 0;
    if (locate(flight.fromId, this.from)) {
      add(this.from, this.from, flight.fromOffset);
      // Pull back far enough on the way to see both ends of the trip.
      const separation = distance(this.from, this.destination);
      if (separation > 0) lift = Math.max(0, Math.log(separation) - Math.max(from, to));
      lerp(this.focusPosition, this.from, this.destination, s);
    }
    this.distance = Math.exp(from + (to - from) * s + lift * Math.sin(Math.PI * s));
  }

  private clampDistance(value: number): number {
    return Math.min(this.maxDistance, Math.max(this.minDistance, value));
  }
}

/** Yaw that shows a body mostly lit, with the terminator in view. */
export function sunlitYaw(body: Readonly<Vec3>, sun: Readonly<Vec3>): number {
  const toSun = sub([0, 0, 0], sun, body);
  return Math.atan2(toSun[1], toSun[0]) - 0.75;
}
