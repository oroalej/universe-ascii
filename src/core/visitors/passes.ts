import type { VisitorId } from '@/core/visitors/visit.ts';

/**
 * How each visitor passes the Sun: closest distance, au, and speed far away, km/s. From the paths,
 * see tests/visitors.test.ts.
 */
export const PASSES: Readonly<Record<VisitorId, { closest: number; far: number }>> = {
  oumuamua: { closest: 0.256, far: 26.4 },
  borisov: { closest: 2.007, far: 32.3 },
  'atlas-3i': { closest: 1.356, far: 58 },
};
