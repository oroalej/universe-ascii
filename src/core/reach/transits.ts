import { DEG } from '@/core/constants.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { driftVelocity } from '@/core/stars/drift.ts';
import { starPosition } from '@/core/stars/position.ts';

/**
 * From a thin band around the sky, the Earth passes in front of the Sun once a year. That is how we have found most
 * planets of other stars, and how others could find us: Kaltenegger & Faherty 2021, Nature 594, 505.
 */

/** Half the width of that band, degrees from the plane of the Earth's orbit. The same paper. */
export const TRANSIT_ZONE = 0.264;
/** Years before and after today for which that paper follows the stars. */
const REACH = 5000;

/** Years from J2000 between which a star is in the band. Infinite beyond the reach of the sum. */
export interface TransitWindow {
  from: number;
  to: number;
}

/**
 * When a star sees the Earth pass in front of the Sun: the time in the band that is nearest to a year, or null. The
 * star moves in a straight line, and the plane of the orbit stays as it is, as in the paper.
 */
export function transitWindow(star: NearbyStar, year: number): TransitWindow | null {
  const place = starPosition(star, 0);
  const velocity = driftVelocity(star);
  const slope = Math.tan(TRANSIT_ZONE * DEG);
  // |z| = slope × √(x² + y²) at both edges.
  const [x, y, z] = place;
  const [u, v, w] = velocity;
  const k = slope * slope;
  const a = w * w - k * (u * u + v * v);
  const b = 2 * (z * w - k * (x * u + y * v));
  const c = z * z - k * (x * x + y * y);
  const inside = (at: number) => a * at * at + b * at + c < 0;
  const root = b * b - 4 * a * c;
  const now = year - 2000;
  if (root < 0 || a === 0) return inside(now) ? { from: -Infinity, to: Infinity } : null;
  const edges = [-1, 1]
    .map((sign) => (-b + sign * Math.sqrt(root)) / (2 * a))
    .sort((p, q) => p - q);
  const [from, to] = edges;
  // Nearly every star crosses the band from one side to the other.
  if (!inside((from + to) / 2)) return null;
  if (to < now - REACH || from > now + REACH) return null;
  return {
    from: from < now - REACH ? -Infinity : from,
    to: to > now + REACH ? Infinity : to,
  };
}

export interface TransitWatcher extends TransitWindow {
  star: NearbyStar;
}

/** All stars of the map that see it now, that saw it, or that will, in order of time. */
export const transitWatchers = (year: number): TransitWatcher[] =>
  stars
    .flatMap((star) => {
      const window = transitWindow(star, year);
      return window ? [{ star, ...window }] : [];
    })
    .sort((p, q) => p.to - q.to);

export const TRANSIT_SOURCE =
  'Who can see the Earth pass in front of the Sun: after Kaltenegger & Faherty 2021, Nature 594, 505, arXiv 2107.07936';
