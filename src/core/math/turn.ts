import { addScaled, cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** How something is turned: two unit vectors at a right angle. */
export interface Stance {
  ahead: Vec3;
  up: Vec3;
}

/** The part of `up` that is across a direction, as a unit vector. */
export function across(up: Readonly<Vec3>, ahead: Readonly<Vec3>): Vec3 {
  const out = addScaled([0, 0, 0], up, ahead, -dot(up, ahead));
  return normalize(out, out);
}

/** Turns one stance into another around one axis, which is the short way round. */
export function turnBetween(a: Stance, b: Stance, share: number): Stance {
  if (share <= 0) return { ahead: [...a.ahead], up: [...a.up] };
  if (share >= 1) return { ahead: [...b.ahead], up: [...b.up] };
  const [from, to] = [a, b].map(({ ahead, up }) => [cross([0, 0, 0], up, ahead), up, ahead]);
  // The rotation that takes all axes of one to those of the other, as an angle around an axis.
  const m = (i: number, j: number) => from.reduce((sum, axis, k) => sum + to[k][i] * axis[j], 0);
  const angle = Math.acos(Math.min(1, Math.max(-1, (m(0, 0) + m(1, 1) + m(2, 2) - 1) / 2)));
  const axis: Vec3 = [m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1)];
  if (length(axis) < 1e-9) return { ahead: [...a.ahead], up: [...a.up] };
  normalize(axis, axis);
  const around = (v: Vec3): Vec3 => {
    const [c, s] = [Math.cos(angle * share), Math.sin(angle * share)];
    const out = scale([0, 0, 0], v, c);
    addScaled(out, out, cross([0, 0, 0], axis, v), s);
    return addScaled(out, out, axis, dot(axis, v) * (1 - c));
  };
  const ahead = around(a.ahead);
  return { ahead, up: across(around(a.up), ahead) };
}
