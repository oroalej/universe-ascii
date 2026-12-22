import { DEG } from '@/core/constants.ts';

/**
 * Solar longitude of Mars, Ls, in degrees: 0 at the start of northern spring, 180 at the start of
 * southern spring, when the dusty half of the year begins. Allison & McEwen 2000, Planetary and
 * Space Science 48, 215, without the pulls of other planets, which move it by 0.02 at most.
 */
export function marsSolarLongitude(tdb: number): number {
  const total = unreduced(tdb);
  return total - 360 * Math.floor(total / 360);
}

/** The same, counted on from year to year. */
function unreduced(tdb: number): number {
  const m = (19.3871 + 0.52402073 * tdb) * DEG;
  const mean = 270.3871 + 0.524038496 * tdb;
  const center =
    (10.691 + 3e-7 * tdb) * Math.sin(m) +
    0.623 * Math.sin(2 * m) +
    0.05 * Math.sin(3 * m) +
    0.005 * Math.sin(4 * m) +
    0.0005 * Math.sin(5 * m);
  return mean + center;
}

/** Turns around the Sun by J2000 since the northern spring of 11 April 1955, where year 1 began. */
const YEARS_BEFORE = 24;

/** Number of the Mars year. The dust storm of 2018 was in year 34. */
export const marsYear = (tdb: number): number => Math.floor(unreduced(tdb) / 360) + YEARS_BEFORE;

/** The day on which the Sun reaches a solar longitude in a Mars year. */
export function marsSeasonStart(year: number, ls: number): number {
  const wanted = 360 * (year - YEARS_BEFORE) + ls;
  let tdb = (wanted - 270.3871) / 0.524038496;
  for (let i = 0; i < 20; i++) tdb += (wanted - unreduced(tdb)) / 0.524;
  return tdb;
}
