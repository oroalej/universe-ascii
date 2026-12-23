import { CITIES } from '@/core/apophis/cities.ts';

/** All names that the story of Apophis may write. What they say changes all the time. */
export const apophisMarks: readonly { id: string }[] = [
  ...['tower', 'axis-own', 'axis-pole', 'axis-new', 'orbit-old', 'orbit-new'],
  ...['hits', 'possible', 'straight', 'angle', 'apex', 'tv', 'gps', 'crossing'],
  ...['apophis-height', 'below', 'ramses', 'gap'],
  ...[1, 2, 4, 5].map((i) => `tick-${i}`),
  ...[0, 1, 2].map((i) => `ring-${i}`),
  ...CITIES.map(({ id }) => `city-${id}`),
].map((id) => ({ id: `apophis-${id}` }));
