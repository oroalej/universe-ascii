import { apply, applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import {
  type Vec3,
  add,
  addScaled,
  copy,
  distance,
  length,
  lerp,
  scale,
  sub,
} from '@/core/math/vec3.ts';

/** Height of the picture, degrees. */
export const FIELD_OF_VIEW = 45;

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
  seconds: number;
  /** Far trips zoom out, cross over and zoom in, at an even pace for the eye. */
  far: boolean;
  /** How the camera was turned at the start, for a flight that turns as evenly as it moves. */
  turn: { yaw: number; pitch: number; up: Vec3 } | null;
}

export type LocateBody = (id: string, out: Vec3) => boolean;

const FLIGHT_SECONDS = 2.2;
const MAX_PITCH = Math.PI / 2 - 0.01;
export const MAX_DISTANCE_KM = 3e11;
/** Higher is snappier: fraction of the remaining way closed per second, as an exponent. */
const DAMPING = 9;

/** Seconds per e-fold of zoom on a far trip, and the longest it may take. */
const FAR_PACE = { zoom: 0.24, longest: 8 };
/** How much a far trip zooms out for the way across: van Wijk & Nuij 2003 found 1.4 most pleasant. */
const RHO = 1.4;

export const smootherstep = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * An orbit camera that spans 27 orders of magnitude. It works in doubles on ecliptic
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
  /** Whether a view may move the camera by itself. Ends as soon as someone turns or zooms it. */
  guided = false;

  /** Columns are the axes that yaw and pitch refer to: the ecliptic, or an orbit to ride along. */
  private axes: Mat3 = identity();
  private targetYaw: number;
  private targetPitch: number;
  private targetDistance: number;
  private flight: Flight | null = null;
  /** Last known position of the focused body. */
  private readonly destination: Vec3 = [0, 0, 0];
  private readonly from: Vec3 = [0, 0, 0];
  /**
   * From the point the camera circles to both ends of its flight. Worked out apart from the places
   * themselves, whose doubles are too coarse for this at the distance of other galaxies.
   */
  private readonly toDestination: Vec3 = [0, 0, 0];
  private readonly toStart: Vec3 = [0, 0, 0];

  constructor(focusId: string, pose: CameraPose) {
    this.focusId = focusId;
    this.yaw = this.targetYaw = pose.yaw;
    this.pitch = this.targetPitch = pose.pitch;
    this.distance = this.targetDistance = pose.distance;
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  /** How far from its focus the camera ends up, km: during a flight it is still elsewhere. */
  get aim(): number {
    return this.targetDistance;
  }

  /** Moves the camera for a view that tells a story. */
  guide(turn: number, pitch: number, distance: number): void {
    this.targetYaw += turn;
    this.targetPitch = pitch;
    this.targetDistance = this.clampDistance(distance);
  }

  /** Circles on, on top of what the user does. */
  turn(yaw: number, pitch = 0): void {
    this.targetYaw += yaw;
    this.targetPitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.targetPitch + pitch));
  }

  rotate(deltaYaw: number, deltaPitch: number): void {
    this.guided = false;
    this.targetYaw += deltaYaw;
    this.targetPitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.targetPitch + deltaPitch));
  }

  /** Back to the side from which a story is told, the short way round. */
  face(): void {
    this.guided = false;
    this.targetYaw = this.yaw - Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.targetPitch = 0;
  }

  zoom(factor: number): void {
    this.guided = false;
    this.targetDistance = this.clampDistance(this.targetDistance * factor);
  }

  /** Moves in or out together with something that shrinks or grows, on top of what the user does. */
  carry(factor: number, minDistance: number): void {
    this.minDistance = minDistance;
    if (!this.flight) this.distance = Math.max(minDistance, this.distance * factor);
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
  flyTo(
    id: string,
    minDistance: number,
    pose: Partial<CameraPose>,
    { far = false, seconds = FLIGHT_SECONDS, even = false } = {},
  ): void {
    this.flight = {
      fromId: this.focusId,
      // Zero, unless this interrupts another flight.
      fromOffset: sub([0, 0, 0], this.focusPosition, this.destination),
      fromDistance: this.distance,
      elapsed: 0,
      seconds,
      far,
      turn: even ? { yaw: this.yaw, pitch: this.pitch, up: [...this.up] } : null,
    };
    this.focusId = id;
    this.guided = false;
    // Not known before the next update.
    this.toDestination.fill(Infinity);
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
    this.toDestination.fill(0);
    this.yaw = this.targetYaw;
    this.pitch = this.targetPitch;
    this.distance = this.targetDistance;
    this.turnUp(1);
  }

  update(seconds: number, locate: LocateBody): void {
    // If the focus has no position for this date, stay at its last known place.
    locate(this.focusId, this.destination);
    copy(this.focusPosition, this.destination);
    this.toDestination.fill(0);
    const ease = 1 - Math.exp(-DAMPING * seconds);
    let turnUp = ease;

    if (this.flight) {
      this.flight.elapsed += seconds;
      const t = Math.min(1, this.flight.elapsed / this.flight.seconds);
      const s = smootherstep(t);
      this.advanceFlight(s, locate);
      const { turn } = this.flight;
      if (turn) {
        this.yaw = turn.yaw + (this.targetYaw - turn.yaw) * s;
        this.pitch = turn.pitch + (this.targetPitch - turn.pitch) * s;
        copy(this.up, turn.up);
      } else {
        const share = 1 - Math.exp(-DAMPING * 0.4 * seconds);
        this.yaw += (this.targetYaw - this.yaw) * share;
        this.pitch += (this.targetPitch - this.pitch) * share;
      }
      if (t >= 1) this.flight = null;
      if (turn) turnUp = s;
      else if (this.flight) turnUp = 1 - Math.exp(-DAMPING * 0.4 * seconds);
    } else {
      this.yaw += (this.targetYaw - this.yaw) * ease;
      this.pitch += (this.targetPitch - this.pitch) * ease;
      this.distance *= (this.targetDistance / this.distance) ** ease;
    }

    addScaled(this.position, this.focusPosition, this.backward, this.distance);
    this.turnUp(turnUp);
  }

  /**
   * Where the camera is relative to the body it is at, came from or flies to, km; null for others.
   * It stays exact however far that is from the Sun.
   */
  offsetFrom(id: string): Vec3 | null {
    const back = this.backward;
    if (id === this.focusId)
      return addScaled(back, scale([0, 0, 0], this.toDestination, -1), back, this.distance);
    if (id !== this.flight?.fromId) return null;
    return addScaled(back, scale([0, 0, 0], this.toStart, -1), back, this.distance);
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
      const separation = distance(this.from, this.destination);
      const way = sub([0, 0, 0], this.destination, this.from);
      if (flight.far && separation > 0) {
        const step = zoomAndPan(flight.fromDistance, this.targetDistance, separation, s);
        // Counted from the closer end, or a trip across the universe would arrive in jumps.
        if (step.share < 0.5) lerp(this.focusPosition, this.from, this.destination, step.share);
        else lerp(this.focusPosition, this.destination, this.from, step.rest);
        scale(this.toDestination, way, step.left / separation);
        scale(this.toStart, way, -step.across / separation);
        this.distance = step.width;
        return;
      }
      scale(this.toDestination, way, 1 - s);
      scale(this.toStart, way, -s);
      // Pull back far enough on the way to see both ends of the trip.
      if (separation > 0) lift = Math.max(0, Math.log(separation) - Math.max(from, to));
      lerp(this.focusPosition, this.from, this.destination, s);
    }
    this.distance = Math.exp(from + (to - from) * s + lift * Math.sin(Math.PI * s));
  }

  private clampDistance(value: number): number {
    return Math.min(this.maxDistance, Math.max(this.minDistance, value));
  }
}

/** The numbers behind the smoothest path between two views: van Wijk & Nuij 2003, equation 9. */
function farPath(from: number, to: number, separation: number) {
  const pan = RHO ** 4 * separation ** 2;
  const start = -Math.asinh((to ** 2 - from ** 2 + pan) / (2 * from * RHO ** 2 * separation));
  const end = -Math.asinh((to ** 2 - from ** 2 - pan) / (2 * to * RHO ** 2 * separation));
  return { start, end, length: (end - start) / RHO };
}

/**
 * Where a far trip is after a share `s` of the way: how far across from the start, how far from the end,
 * and how wide the view.
 */
export function zoomAndPan(from: number, to: number, separation: number, s: number) {
  const { start, end, length: total } = farPath(from, to, separation);
  const here = RHO * s * total + start;
  const width = (from * Math.cosh(start)) / Math.cosh(here);
  // The way covered and the way left, each without taking two large numbers from each other.
  const across = (from / RHO ** 2) * (Math.sinh(here - start) / Math.cosh(here));
  const left = (to / RHO ** 2) * (Math.sinh(end - here) / Math.cosh(here));
  const part = (length: number): number => Math.min(1, Math.max(0, length / separation));
  return { width, across, left, share: part(across), rest: part(left) };
}

/** Time for a far trip, so that all of them zoom at about the same pace. */
export const farSeconds = (from: number, to: number, separation: number): number =>
  Math.min(
    FAR_PACE.longest,
    Math.max(FLIGHT_SECONDS, FAR_PACE.zoom * RHO * Math.abs(farPath(from, to, separation).length)),
  );

/** Yaw that shows a body mostly lit, with the terminator in view. */
export function sunlitYaw(body: Readonly<Vec3>, sun: Readonly<Vec3>): number {
  const toSun = sub([0, 0, 0], sun, body);
  return Math.atan2(toSun[1], toSun[0]) - 0.75;
}
