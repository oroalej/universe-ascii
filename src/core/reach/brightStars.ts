import rows from '@/core/reach/brightStars.json';
import { placeFrom } from '@/core/cosmos/sky.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';

/** A well-known star beyond the map of nearby stars. How they were read: tools/reach/README.md. */
export interface BrightStar {
  id: string;
  name: string;
  /** Degrees. */
  ra: number;
  dec: number;
  /** Light-years. For stars hundreds of light-years away it can be off by a tenth or more. */
  distance: number;
  magnitude: number;
  /** Km from the Sun on ecliptic axes. */
  position: Readonly<Vec3>;
}

type Row = [name: string, ra: number, dec: number, distance: number, magnitude: number];

export const brightStars: readonly BrightStar[] = (rows as Row[]).map(
  ([name, ra, dec, distance, magnitude]) => ({
    ...{ name, ra, dec, distance, magnitude },
    id: `bright-${name.toLowerCase().replaceAll(' ', '-')}`,
    position: placeFrom(ra, dec, distance * LIGHT_YEAR_KM),
  }),
);
const byId = new Map(brightStars.map((star) => [star.id, star]));
export const brightStar = (id: string): BrightStar | undefined => byId.get(id);

export const BRIGHT_STAR_SOURCE =
  'Distances of bright stars beyond 52 light-years: Wikipedia, List of brightest stars, mostly after the Hipparcos satellite';
