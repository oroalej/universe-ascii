import { describe, expect, it } from 'vitest';
import { glide } from '@/core/math/glide.ts';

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
