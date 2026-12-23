import { dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';

export interface ShadowOrder {
  /** Points of a surface and where it faces there, three numbers each. */
  positions: Float32Array;
  normals: Float32Array;
  /** What stands in the way, as balls: middle and radius of each. */
  balls: Float32Array;
  /** Direction towards the lamp. */
  lamp: Readonly<Vec3>;
}

/** Points between two pauses. */
const BATCH = 512;

/**
 * For each point, how open it is to light from all around, and how much of the lamp reaches it, 0 to 1. A thing made of
 * a few dozen balls casts soft shadows on itself this way, close enough to the shape that is drawn.
 */
export function* castShadows({
  positions,
  normals,
  balls,
  lamp,
}: ShadowOrder): Generator<void, Float32Array, void> {
  const shades = new Float32Array((positions.length / 3) * 2);
  const at: Vec3 = [0, 0, 0];
  const out: Vec3 = [0, 0, 0];
  const to: Vec3 = [0, 0, 0];
  for (let i = 0; i < positions.length / 3; i++) {
    if (i % BATCH === BATCH - 1) yield;
    for (let k = 0; k < 3; k++) {
      at[k] = positions[3 * i + k];
      out[k] = normals[3 * i + k];
    }
    let closed = 0;
    let lit = 1;
    for (let j = 0; j < balls.length; j += 4) {
      const size = balls[j + 3];
      for (let k = 0; k < 3; k++) to[k] = balls[j + k];
      sub(to, to, at);
      const away = length(to);
      const facing = dot(to, out) / Math.max(away, 1e-6);
      // The limb that the point is on lies behind it.
      if (facing > 0.02) closed += facing * Math.min(1, (size / away) ** 2);
      const along = dot(to, lamp);
      if (along < 0.7 * size || away < size) continue;
      const miss = Math.sqrt(Math.max(0, away * away - along * along)) / size;
      lit = Math.min(lit, Math.max(0, Math.min(1, (miss - 0.75) / 0.4)));
    }
    shades[2 * i] = Math.exp(-1.15 * closed);
    shades[2 * i + 1] = lit;
  }
  return shades;
}
