import type { MappedStar } from '@/app/StarViews.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';

/** Circles on the map of nearby stars, light-years from the Sun. */
export const RING_RADII = [10, 20, 30, 40, 50] as const;

export const ringMarks = RING_RADII.map((radius) => ({
  id: `stars-ring-${radius}`,
  label: `${radius} light-years`,
  radius,
}));
/** Trails show where a star was this many years ago, so that the fastest stars have the longest. */
export const TRAIL_YEARS = 6000;
export const ZONE_LABEL = 'habitable-zone';

/** The stars of the first magnitude, which everybody can find in the sky. */
export const isBrightest = ({ magnitude }: NearbyStar): boolean =>
  magnitude !== null && magnitude < 1.6;

/** Lower comes first when there is no room for every name. */
function rank(star: NearbyStar): number {
  const { planets, parallax } = star;
  const nearness = 1 - parallax / 1000;
  if (isBrightest(star)) return nearness;
  if (planets && (planets.length >= 7 || parallax > 270)) return 1 + nearness;
  if (planets) return 2 + nearness;
  return 3 + nearness;
}

const ranks = new Map<NearbyStar, number>();
const rankOf = (star: NearbyStar): number => {
  let value = ranks.get(star);
  if (value === undefined) ranks.set(star, (value = rank(star)));
  return value;
};

/** The order in which stars on the map get their names. */
export const byRank = (a: MappedStar, b: MappedStar): number => rankOf(a.star) - rankOf(b.star);
/** Dim stars without known planets are only named from close by. */
export const isMinor = (star: NearbyStar): boolean => rankOf(star) >= 3;
