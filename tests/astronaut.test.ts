import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { castShadows } from '@/core/math/shadows.ts';
import { dot, sub, type Vec3 } from '@/core/math/vec3.ts';
import { astronaut } from '@/scene/astronaut.ts';
import { loft } from '@/scene/parts/loft.ts';

const pointOf = (geometry: BufferGeometry, name: string, i: number): Vec3 => {
  const values = geometry.getAttribute(name);
  return [values.getX(i), values.getY(i), values.getZ(i)];
};
const finished = <T>(work: Generator<void, T, void>): T => {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
};

describe('a skin around rings', () => {
  it('looks outwards everywhere and keeps its width', () => {
    const skin = loft([
      { at: [0, 0, 0], wide: 0.2, deep: 0.1 },
      { at: [0, 0, 1], wide: 0.2, deep: 0.1 },
      { at: [0, 0, 2], wide: 0.2, deep: 0.1 },
    ]);
    skin.computeBoundingBox();
    const { min, max } = skin.boundingBox!;
    expect(max.x - min.x).toBeCloseTo(0.4, 5);
    expect(max.y - min.y).toBeCloseTo(0.2, 5);
    for (let i = 0; i < skin.getAttribute('position').count; i++) {
      const out = sub([0, 0, 0], pointOf(skin, 'position', i), [0, 0, 1]);
      expect(dot(out, pointOf(skin, 'normal', i))).toBeGreaterThan(0);
    }
  });
});

describe('shadows of balls', () => {
  it('fall away from the lamp, and close off what is next to a ball', () => {
    const shades = finished(
      castShadows({
        // Below a ball, beside it, and far away. All look up.
        positions: Float32Array.of(0, 0, 0, 2.5, 0, 0, 90, 0, 0),
        normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
        balls: Float32Array.of(0, 0, 2, 1),
        lamp: [0, 0, 1],
      }),
    );
    const [open, lit] = [0, 1].map((k) => [0, 1, 2].map((i) => shades[2 * i + k]));
    expect(lit).toEqual([0, 1, 1]);
    expect(open[0]).toBeLessThan(open[1]);
    expect(open[1]).toBeLessThan(open[2]);
    expect(open[2]).toBeCloseTo(1, 3);
  });
});

describe('the spacesuit', () => {
  it('is as tall as a person, and complete', () => {
    const { body, helmet, balls } = astronaut();
    for (const part of [body, helmet]) {
      part.computeBoundingBox();
      for (const { array } of Object.values(part.attributes))
        expect(array.every(Number.isFinite)).toBe(true);
    }
    // 1.8 m, and 10 cm more for the soles and what is on the helmet.
    expect(helmet.boundingBox!.max.z - body.boundingBox!.min.z).toBeLessThan(1.93);
    expect(helmet.boundingBox!.max.z - body.boundingBox!.min.z).toBeGreaterThan(1.75);
    expect(balls.length % 4).toBe(0);
  });
});
