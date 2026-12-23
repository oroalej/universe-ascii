import { ramp } from '@/core/stories/stages.ts';
import { dateOf } from '@/core/visitors/visit.ts';

/**
 * The piece that came off Borisov: Jewitt et al. 2020, ApJL 896, L39. The Hubble telescope saw it on
 * 30 March 2020, 180 km from the nucleus on the sky, and no longer on 3 April.
 */
const PIECE = {
  left: dateOf('2020-03-07'),
  shows: dateOf('2020-03-27'),
  seen: dateOf('2020-03-30'),
  fades: dateOf('2020-03-31'),
  gone: dateOf('2020-04-03'),
  apart: 180,
};

/** How far the piece is from the nucleus, km, and how bright, from 0 to 1. Null when there is nothing to see. */
export function pieceAt(tdb: number): { apart: number; shown: number } | null {
  const { left, shows, seen, fades, gone, apart } = PIECE;
  const shown = Math.min(ramp(tdb, shows, seen), 1 - ramp(tdb, fades, gone));
  if (shown <= 0) return null;
  return { apart: (apart * (tdb - left)) / (seen - left), shown };
}
