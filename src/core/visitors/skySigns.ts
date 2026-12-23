import type { VisitorId } from '@/core/visitors/visit.ts';

/** What is close to the two ends of each path in the sky. tests/visitors.test.ts checks the constellations. */
export const skySigns: Readonly<Record<VisitorId, { from: string; to: string }>> = {
  oumuamua: { from: 'It comes from here: Lyra, near Vega', to: 'It goes here: Pegasus' },
  borisov: { from: 'It comes from here: Cassiopeia', to: 'It goes here: Telescopium' },
  'atlas-3i': { from: 'It comes from here: Sagittarius', to: 'It goes here: Gemini' },
};
