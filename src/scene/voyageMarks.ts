import { TRAVELLERS } from '@/core/voyage/space.ts';

/** The line at the top of the picture with the time, and the one below it with the scale. */
export const VOYAGE_COUNTER = 'voyage-counter';
export const VOYAGE_SCALE = 'voyage-scale';

/** Names of moments along a trail at the same time. Each keeps its own while it is in view. */
export const MOMENTS = 8;
export const momentMark = (count: number): string =>
  `voyage-moment-${((count % MOMENTS) + MOMENTS) % MOMENTS}`;

/** Names of the rings where an orbit was. */
export const RING_NAMES = 3;
export const ringMark = (count: number): string => `voyage-ring-${count % RING_NAMES}`;

/** The arrows: along with the Milky Way, around in it, and both together; and around the Sun. */
export const ARROWS = ['along', 'around', 'together', 'earth'] as const;
export type ArrowId = (typeof ARROWS)[number];

/** All names that the story of our way through space may write. What they say changes all the time. */
export const voyageMarks: readonly { id: string }[] = [
  ...[VOYAGE_COUNTER, VOYAGE_SCALE, 'voyage-circle', 'voyage-group'],
  ...Array.from({ length: MOMENTS }, (_, i) => momentMark(i)),
  ...Array.from({ length: RING_NAMES }, (_, i) => ringMark(i)),
  ...TRAVELLERS.flatMap((id) => [`voyage-${id}`, `voyage-speed-${id}`]),
  ...ARROWS.map((id) => `voyage-arrow-${id}`),
].map((id) => ({ id }));
