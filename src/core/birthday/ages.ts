/**
 * Time for one turn around the Sun against the stars, days: NASA Planetary Fact Sheets,
 * nssdc.gsfc.nasa.gov/planetary/factsheet.
 */
export const YEARS_IN_DAYS = {
  mercury: 87.969,
  venus: 224.701,
  mars: 686.98,
  jupiter: 4332.589,
  saturn: 10_755.699,
  uranus: 30_685.4,
  neptune: 60_189.018,
} as const;
export type OtherPlanet = keyof typeof YEARS_IN_DAYS;

export interface AgeThere {
  id: OtherPlanet;
  /** In turns of that planet around the Sun. */
  age: number;
  /** When the next one is complete, TDB days. */
  next: number;
}

/** How old somebody is in the years of the other planets. */
export const agesElsewhere = (born: number, now: number): AgeThere[] =>
  Object.entries(YEARS_IN_DAYS).map(([id, year]) => {
    const age = (now - born) / year;
    return { id: id as OtherPlanet, age, next: born + (Math.floor(age) + 1) * year };
  });
