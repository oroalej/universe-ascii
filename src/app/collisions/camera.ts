import { smootherstep } from '@/app/CameraRig.ts';
import { DEG } from '@/core/constants.ts';
import { type Mat3, multiply, rotationY, rotationZ, turnBetween } from '@/core/math/mat3.ts';
import { addScaled, cross, dot, lerp, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { smoothWay } from '@/core/stories/smoothWay.ts';
import { ramp } from '@/core/stories/stages.ts';

/** Where the camera is at a second of the story: km from what it looks at, and degrees on the axes of the moment. */
export type ShotRow = readonly [at: number, distance: number, yaw: number, pitch: number];
/** From a second on, the camera moves over to something else, in so many seconds. */
export type Change<Id extends string> = readonly [at: number, seconds: number, to: Id];

/** How a story moves the camera. */
export interface Direction<Place extends string, Axes extends string> {
  /** What the camera circles. */
  places: readonly Change<Place>[];
  /** What yaw and pitch refer to. */
  axes: readonly Change<Axes>[];
}

/** Distance and angles of a shot, before the user turns or zooms it. */
export interface Shot {
  distance: number;
  /** Radians. */
  yaw: number;
  pitch: number;
}

/** One smooth move through all shots. */
export function cameraWay(shots: readonly ShotRow[]): (seconds: number) => Shot {
  const through = (value: (row: ShotRow) => number) =>
    smoothWay(
      shots.map(([at]) => at),
      shots.map(value),
    );
  // By its logarithm: a zoom at an even pace.
  const distance = through(([, km]) => Math.log(km));
  const yaw = through(([, , degrees]) => degrees * DEG);
  const pitch = through(([, , , degrees]) => degrees * DEG);
  return (seconds) => ({
    distance: Math.exp(distance(seconds)),
    yaw: yaw(seconds),
    pitch: pitch(seconds),
  });
}

/** Goes through the changes up to a second, and mixes what two of them stand for while one is under way. */
function mixed<Id extends string, T>(
  changes: readonly Change<Id>[],
  seconds: number,
  valueOf: (id: Id) => T,
  mix: (from: T, to: T, share: number) => T,
): T {
  // What came before a change that is over does not count any more.
  let first = 0;
  changes.forEach(([at, length], i) => {
    if (seconds >= at + length) first = i;
  });
  let value = valueOf(changes[first][2]);
  for (const [at, length, to] of changes.slice(first + 1)) {
    if (seconds <= at) break;
    value = mix(value, valueOf(to), smootherstep(ramp(seconds, at, at + length)));
  }
  return value;
}

export const placeIn = <Id extends string>(
  changes: readonly Change<Id>[],
  seconds: number,
  locate: (id: Id) => Vec3,
): Vec3 => mixed(changes, seconds, locate, (from, to, share) => lerp([0, 0, 0], from, to, share));

export const axesIn = <Id extends string>(
  changes: readonly Change<Id>[],
  seconds: number,
  axesOf: (id: Id) => Mat3,
): Mat3 => mixed(changes, seconds, axesOf, turnBetween);

/** Axes for a camera that looks from somewhere, with another direction as close to upwards as possible. */
export function lookingFrom(towards: Readonly<Vec3>, upwards: Readonly<Vec3>): Mat3 {
  const x = normalize([0, 0, 0], towards);
  const z = normalize([0, 0, 0], addScaled([0, 0, 0], upwards, x, -dot(upwards, x)));
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** Towards the camera, to the right and up, as columns. */
export const facing = (axes: Mat3, { yaw, pitch }: Shot): Mat3 =>
  multiply(multiply(axes, rotationZ(yaw)), rotationY(-pitch));
