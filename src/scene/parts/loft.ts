import { BufferGeometry, Float32BufferAttribute } from 'three';
import { addScaled, cross, distance, dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

/** One ring on the way of a loft: where it is, half its width to the side, and half its depth. */
export interface Ring {
  at: Readonly<Vec3>;
  wide: number;
  deep?: number;
  /** How deep folds run around it here, as a share of the width. */
  folds?: number;
}

export interface LoftOptions {
  /** To which side a ring is `wide`, about. */
  side?: Readonly<Vec3>;
  around?: number;
  /** Rings that are drawn from one of those given to the next. */
  between?: number;
  /** From one fold to the next. */
  foldEvery?: number;
}

type Row = readonly [number, number, number, number, number, number];
const rowOf = ({ at, wide, deep = wide, folds = 0 }: Ring): Row => [...at, wide, deep, folds];

/** Catmull-Rom: a smooth way through all given rings. */
function between(rows: readonly Row[], i: number, t: number): number[] {
  const row = (k: number) => rows[Math.min(rows.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [row(i - 1), row(i), row(i + 1), row(i + 2)];
  return b.map((from, k) => {
    const [leave, arrive] = [(c[k] - a[k]) / 2, (d[k] - from) / 2];
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * from +
      (t3 - 2 * t2 + t) * leave +
      (3 * t2 - 2 * t3) * c[k] +
      (t3 - t2) * arrive
    );
  });
}

/**
 * A smooth skin around a row of rings, closed at both ends: an arm, a leg, a hose. Its `u` tells how far along the given
 * rings a point is, from 0 on, and `v` how far around.
 */
export function loft(
  rings: readonly Ring[],
  { side = [1, 0, 0], around = 24, between: steps = 8, foldEvery = 0.034 }: LoftOptions = {},
): BufferGeometry {
  const rows = rings.map(rowOf);
  const count = (rows.length - 1) * steps + 1;
  const way = Array.from({ length: count }, (_, k) => {
    const i = Math.min(rows.length - 2, Math.floor(k / steps));
    return between(rows, i, k / steps - i);
  });
  const middles = way.map(([x, y, z]): Vec3 => [x, y, z]);
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  let across: Vec3 = [...side];
  let along = 0;
  way.forEach(([, , , wide, deep, folds], k) => {
    if (k > 0) along += distance(middles[k], middles[k - 1]);
    const ahead = sub([0, 0, 0], middles[Math.min(count - 1, k + 1)], middles[Math.max(0, k - 1)]);
    normalize(ahead, ahead);
    // The ring before this one tells where its side is, so that the skin never twists.
    across = normalize(across, addScaled([0, 0, 0], across, ahead, -dot(across, ahead)));
    const front = cross([0, 0, 0], ahead, across);
    const swell = 1 - folds * (1 - Math.abs(Math.sin((Math.PI * along) / foldEvery)));
    for (let j = 0; j < around; j++) {
      const angle = (2 * Math.PI * j) / around;
      const at = addScaled([0, 0, 0], middles[k], across, Math.cos(angle) * wide * swell);
      positions.push(...addScaled(at, at, front, Math.sin(angle) * deep * swell));
      uvs.push(k / steps, j / around);
      if (k === count - 1) continue;
      const [here, next] = [k * around + j, k * around + ((j + 1) % around)];
      index.push(here, next, here + around, next, next + around, here + around);
    }
  });
  for (const [end, u] of [
    [0, 0],
    [count - 1, rings.length - 1],
  ]) {
    const tip = positions.length / 3;
    positions.push(...middles[end]);
    uvs.push(u, 0);
    for (let j = 0; j < around; j++) {
      const [here, next] = [end * around + j, end * around + ((j + 1) % around)];
      index.push(tip, ...(end === 0 ? [next, here] : [here, next]));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
