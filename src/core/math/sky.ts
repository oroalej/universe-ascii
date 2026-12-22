/** Quantities that depend on a direction, such as the distance to a surface around us. */
import { TAU } from '@/core/constants.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';

/** Takes a unit vector. */
export type SkyFunction = (toward: Readonly<Vec3>) => number;

export interface SkySample {
  readonly toward: Readonly<Vec3>;
  readonly value: number;
  /** One standard deviation. */
  readonly error: number;
}

/**
 * The smoothest function that agrees with some measurements to within their errors, and goes back
 * to zero away from them (Gaussian process regression).
 * @param spread how far the function typically strays from zero
 * @param reach angle in radians over which it stays much the same
 */
export function fitOnSky(
  samples: readonly SkySample[],
  { spread, reach }: { spread: number; reach: number },
): SkyFunction {
  const kinship = (a: Readonly<Vec3>, b: Readonly<Vec3>) =>
    spread * spread * Math.exp((dot(a, b) - 1) / (reach * reach));
  const matrix = samples.map((a, row) => [
    ...samples.map((b, i) => kinship(a.toward, b.toward) + (i === row ? a.error ** 2 : 0)),
    a.value,
  ]);
  const weights = solve(matrix);
  return (toward) =>
    samples.reduce((sum, sample, i) => sum + weights[i] * kinship(sample.toward, toward), 0);
}

/** Solves a symmetric positive definite system whose right-hand side is the last column. */
function solve(rows: number[][]): number[] {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const factor = rows[j][i] / rows[i][i];
      for (let k = i; k <= n; k++) rows[j][k] -= factor * rows[i][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = rows[i][n];
    for (let k = i + 1; k < n; k++) sum -= rows[i][k] * x[k];
    x[i] = sum / rows[i][i];
  }
  return x;
}

/** The same function read from a table, for when it is needed thousands of times per frame. */
export function tabulate(value: SkyFunction, rings = 90, sectors = 180): SkyFunction {
  const table = new Float32Array((rings + 1) * sectors);
  for (let ring = 0; ring <= rings; ring++) {
    const angle = (Math.PI * ring) / rings;
    for (let sector = 0; sector < sectors; sector++) {
      const around = (TAU * sector) / sectors;
      const off = Math.sin(angle);
      table[ring * sectors + sector] = value([
        Math.cos(angle),
        off * Math.cos(around),
        off * Math.sin(around),
      ]);
    }
  }
  return ([x, y, z]) => {
    const row = (Math.acos(Math.min(1, Math.max(-1, x))) / Math.PI) * rings;
    const column = ((Math.atan2(z, y) / TAU + 1) % 1) * sectors;
    const ring = Math.min(rings - 1, Math.floor(row));
    const [left, right] = [Math.floor(column) % sectors, (Math.floor(column) + 1) % sectors];
    const across = column - Math.floor(column);
    const at = (r: number) =>
      table[r * sectors + left] * (1 - across) + table[r * sectors + right] * across;
    return at(ring) * (1 - (row - ring)) + at(ring + 1) * (row - ring);
  };
}
