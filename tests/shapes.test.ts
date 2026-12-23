import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import {
  depthBelow,
  HORIZON_DIRECTIONS,
  parseShape,
  type ShapeModel,
} from '@/core/bodies/shapeModel.ts';
import { landingById } from '@/core/landings/index.ts';
import { direction } from '@/core/math/frames.ts';
import { VISITORS } from '@/core/visitors/index.ts';
import { addScaled, cross, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

const comet = bodyById('churyumov-gerasimenko')!;

describe('the measured shape of comet 67P', () => {
  let shape: ShapeModel;
  let plates: [Vec3, Vec3, Vec3][];

  beforeAll(async () => {
    const file = new URL(`../public/data/shapes/${comet.appearance.shape!.file}`, import.meta.url);
    shape = parseShape(new Uint8Array(await readFile(file)).buffer, comet.appearance.shape!.step);
    const point = (i: number) => [...shape.positions.slice(i * 3, i * 3 + 3)] as Vec3;
    plates = Array.from({ length: shape.corners.length / 3 }, (_, i) => [
      point(shape.corners[i * 3]),
      point(shape.corners[i * 3 + 1]),
      point(shape.corners[i * 3 + 2]),
    ]);
  });

  it('is complete and closed', () => {
    const points = shape.positions.length / 3;
    expect([points, plates.length]).toEqual([2841, 5678]);
    expect(shape.horizons.length).toBe(points * HORIZON_DIRECTIONS);
    // Euler's rule for a surface without holes: every plate has three edges, each shared by two.
    expect(points - plates.length / 2).toBe(2);
  });

  it('knows how far below the ground a place is', () => {
    const { positions } = shape;
    for (let i = 0; i < positions.length; i += 300) {
      const ground = [...positions.slice(i, i + 3)] as Vec3;
      const up = normalize([0, 0, 0], ground);
      const moved = (by: number) => addScaled([0, 0, 0], ground, up, by);
      // Outside of everything, and above the highest ground on this line.
      expect(depthBelow(shape, moved(10), up)).toBe(0);
    }
    // The middle is inside.
    expect(depthBelow(shape, [0, 0, 0], [0, 0, 1])).toBeGreaterThan(0.3);
    const up: Vec3 = [0, 0, 1];
    const depth = depthBelow(shape, [0, 0, 0], up);
    expect(depthBelow(shape, [0, 0, depth - 0.01], up)).toBeCloseTo(0.01, 9);
    expect(depthBelow(shape, [0, 0, depth + 1e-6], up)).toBe(0);
  });

  it('has the volume that Jorda et al. 2016 published, 18.8 cubic km, around its centre', () => {
    const parts = plates.map(([a, b, c]) => dot(a, cross([0, 0, 0], b, c)) / 6);
    const volume = parts.reduce((sum, part) => sum + part, 0);
    expect(Math.abs(volume - 18.8)).toBeLessThan(0.3);
    expect(Math.abs(Math.cbrt((3 * volume) / (4 * Math.PI)) - comet.radius.mean)).toBeLessThan(
      0.01,
    );
    for (const axis of [0, 1, 2]) {
      const moment = parts.map((part, i) => {
        const [a, b, c] = plates[i];
        return (part * (a[axis] + b[axis] + c[axis])) / 4;
      });
      const centre = moment.reduce((sum, part) => sum + part, 0) / volume;
      expect(Math.abs(centre)).toBeLessThan(0.05);
    }
  });

  it('reaches as far as the camera has to stay away', () => {
    const reach = Math.max(...plates.flat().map((point) => length(point)));
    const kept = longestRadius(comet.radius);
    expect(kept).toBeGreaterThan(reach);
    expect(kept - reach).toBeLessThan(0.01);
  });

  it('puts Philae on the ground', () => {
    const { lat, lon, fromCentre } = landingById('philae')!;
    const ray = direction(lon, lat);
    const hits = plates.flatMap(([a, b, c]) => {
      const ab = sub([0, 0, 0], b, a);
      const ac = sub([0, 0, 0], c, a);
      const p = cross([0, 0, 0], ray, ac);
      const determinant = dot(ab, p);
      const from = sub([0, 0, 0], [0, 0, 0], a);
      const u = dot(from, p) / determinant;
      const q = cross([0, 0, 0], from, ab);
      const v = dot(ray, q) / determinant;
      const reach = dot(ac, q) / determinant;
      return u >= 0 && v >= 0 && u + v <= 1 && reach > 0 ? [reach] : [];
    });
    expect(fromCentre).toBeCloseTo(Math.max(...hits), 2);
  });
});

describe('the drawn shapes of the visitors from other stars', () => {
  it.each(VISITORS)('%s is closed, and has the published widths', async (id) => {
    const body = bodyById(id)!;
    const { file: name, step } = body.appearance.shape!;
    const file = new URL(`../public/data/shapes/${name}`, import.meta.url);
    const { positions, corners } = parseShape(new Uint8Array(await readFile(file)).buffer, step);
    expect(positions.length / 3 - corners.length / 6).toBe(2);
    const axes = semiAxes(body.radius);
    for (const axis of [0, 1, 2]) {
      const along = Array.from(positions).filter((_, i) => i % 3 === axis);
      const wide = Math.max(...along) - Math.min(...along);
      expect(Math.abs(wide / (2 * axes[axis]) - 1), `axis ${axis}`).toBeLessThan(0.02);
    }
    const reach = Math.max(
      ...Array.from({ length: positions.length / 3 }, (_, i) =>
        Math.hypot(...positions.slice(3 * i, 3 * i + 3)),
      ),
    );
    expect(reach).toBeLessThan(longestRadius(body.radius) * 1.07);
  });
});
