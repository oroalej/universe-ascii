import type { Vec3 } from '@/core/math/vec3.ts';
import { brightStar, brightStars } from '@/core/reach/brightStars.ts';
import { type NearbyStar, stars } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm, starPosition } from '@/core/stars/position.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';

/** A star from which somebody could look at the Earth. */
export interface Watcher {
  id: string;
  name: string;
  /** Light-years, which is also how many years ago the light left that they get now. */
  distance: number;
  /** Km from the Sun on ecliptic axes. */
  position: Readonly<Vec3>;
  /** Its entry on the map of nearby stars, for the closer ones. */
  star: NearbyStar | null;
}

/** The solar system is only known as far back as 1800, so nobody further away gets a view of it. */
const FARTHEST = 220;

const byId = new Map(stars.map((star) => [star.id, star]));

/** @param tdb the date for which the place of the star is worked out */
export function watcherAt(id: string, tdb: number): Watcher | null {
  const star = byId.get(id);
  if (star) {
    const distance = starDistanceKm(star) / LIGHT_YEAR_KM;
    return { id, name: star.name, distance, position: starPosition(star, tdb), star };
  }
  const bright = brightStar(id);
  if (!bright || bright.distance > FARTHEST) return null;
  return {
    ...{ id, name: bright.name, distance: bright.distance },
    position: bright.position,
    star: null,
  };
}
export const isWatcher = (id: string): boolean =>
  byId.has(id) || (brightStar(id)?.distance ?? Infinity) <= FARTHEST;

/** Stars that everybody can find in the sky, for a list to choose from. */
const WELL_KNOWN = [
  ...['proxima-centauri', 'sirius', 'epsilon-eridani', 'altair', 'vega', 'fomalhaut', 'pollux'],
  ...['arcturus', 'trappist-1', 'capella', 'castor'],
];
export const wellKnownWatchers: readonly string[] = [
  ...WELL_KNOWN.filter((id) => byId.has(id)),
  ...brightStars
    .filter(({ distance, magnitude }) => distance <= FARTHEST && magnitude < 2.1)
    .map(({ id }) => id),
];

/** The date, in TDB days, on which the light left the Earth that gets there today. */
export const seenDate = ({ distance }: Pick<Watcher, 'distance'>, today: number): number =>
  today - distance * DAYS_PER_JULIAN_YEAR;
