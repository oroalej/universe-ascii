import { describe, expect, it } from 'vitest';
import { shotDistance } from '@/app/life.ts';
import { glide } from '@/core/math/glide.ts';
import { lives } from '@/core/stars/lives.ts';

describe('glide', () => {
  const course = glide([
    [0, 0],
    [1, 1],
    [3, 5],
    [4, 5],
    [6, 2],
  ]);

  it('goes through its points, and stays within them', () => {
    for (const [at, value] of [
      [-1, 0],
      [1, 1],
      [3, 5],
      [3.5, 5],
      [9, 2],
    ])
      expect(course(at)).toBeCloseTo(value, 12);
    for (let at = 0; at < 3; at += 0.05)
      expect(course(at + 0.05)).toBeGreaterThanOrEqual(course(at));
  });

  it('keeps moving through a point on the way', () => {
    expect((course(1.01) - course(0.99)) / 0.02).toBeGreaterThan(0.5);
  });
});

describe('camera of the lives', () => {
  /** Powers of ten in distance per second. */
  const FASTEST = 3.2;

  it.each(lives.map((life) => [life.id, life] as const))('never jumps: %s', (_, life) => {
    const step = 0.05;
    let before = 0;
    for (let at = step; at < life.seconds; at += step) {
      const speed = Math.log10(shotDistance(life, at) / shotDistance(life, at - step)) / step;
      expect(Math.abs(speed)).toBeLessThan(FASTEST);
      // Nor does it start or stop at once.
      expect(Math.abs(speed - before)).toBeLessThan(0.6);
      before = speed;
    }
  });
});
