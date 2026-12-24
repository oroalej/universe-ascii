import { DEG } from '@/core/constants.ts';
import { type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { length, type Vec3 } from '@/core/math/vec3.ts';

/** A turn by an angle about a direction. */
export function turnAbout([x, y, z]: Readonly<Vec3>, angle: number): Mat3 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const v = 1 - c;
  return [
    ...([x * x * v + c, x * y * v - z * s, x * z * v + y * s] as const),
    ...([x * y * v + z * s, y * y * v + c, y * z * v - x * s] as const),
    ...([x * z * v - y * s, y * z * v + x * s, z * z * v + c] as const),
  ];
}

/** Axes on the way from one position to another, turning evenly and the short way round. */
export function turnedBetween(from: Readonly<Mat3>, to: Readonly<Mat3>, share: number): Mat3 {
  if (share <= 0) return [...from];
  if (share >= 1) return [...to];
  const turn = multiply(to, transpose(from));
  const way: Vec3 = [turn[7] - turn[5], turn[2] - turn[6], turn[3] - turn[1]];
  const sine = length(way) / 2;
  const angle = Math.atan2(sine, (turn[0] + turn[4] + turn[8] - 1) / 2);
  if (sine < 1e-9) return share < 0.5 ? [...from] : [...to];
  const axis: Vec3 = [way[0] / (2 * sine), way[1] / (2 * sine), way[2] / (2 * sine)];
  return multiply(turnAbout(axis, angle * share), from);
}

/**
 * Axes towards a camera, to the right and up, from two angles in degrees.
 * @param frame the axes that the angles are measured from: the first one, and up from the third one's plane
 */
export function facing(frame: Readonly<Mat3> | null, yaw: number, pitch: number): Mat3 {
  const [a, b] = [yaw * DEG, pitch * DEG];
  const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
  const own: Mat3 = [cb * ca, -sa, -sb * ca, cb * sa, ca, -sb * sa, sb, 0, cb];
  return frame ? multiply(frame, own) : own;
}
