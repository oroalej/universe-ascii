import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { tdbToUtcMs, utcMsToTdb } from '@/core/time/index.ts';

/** A date with a mark on a path. */
export interface DayMark {
  tdb: number;
  text: string;
  /** From the days of a month, over months and years, to decades. */
  rank: 0 | 1 | 2 | 3;
  /** How far the visitor gets until the next mark of its kind, km. */
  gap: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Days of a month that get a mark. */
const DAYS = [1, 11, 21];
/** Distances from the Sun within which there are marks for days and for months, au. */
const WITHIN = { days: 4, months: 20 };
const YEARS = { from: 1900, to: 2150 };
const STEP_DAYS = [10, 30.44, 365.25, 3652.5] as const;

/**
 * Round dates along a path, closer together where the visitor is close to the Sun.
 * @param at how far from the Sun it is, au, and how fast, km/s
 */
export function dayMarks(
  at: (tdb: number) => { distance: number; speed: number },
): readonly DayMark[] {
  const marks: DayMark[] = [];
  const add = (year: number, month: number, day: number): void => {
    const tdb = utcMsToTdb(Date.UTC(year, month, day));
    const { distance, speed } = at(tdb);
    const rank = day > 1 ? 0 : month > 0 ? 1 : year % 10 > 0 ? 2 : 3;
    if (rank === 0 && distance > WITHIN.days) return;
    if (rank === 1 && distance > WITHIN.months) return;
    const text =
      rank === 0 ? `${day} ${MONTHS[month]}` : rank === 1 ? `${MONTHS[month]} ${year}` : `${year}`;
    marks.push({ tdb, text, rank, gap: speed * STEP_DAYS[rank] * SECONDS_PER_DAY });
  };
  for (let year = YEARS.from; year <= YEARS.to; year++) {
    const near = at(utcMsToTdb(Date.UTC(year, 6, 1))).distance < 2 * WITHIN.months;
    for (let month = 0; month < (near ? 12 : 1); month++) {
      for (const day of near ? DAYS : [1]) add(year, month, day);
    }
  }
  return marks;
}

/** "19 Oct 2017" */
export function shortDate(tdb: number): string {
  const date = new Date(tdbToUtcMs(tdb));
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
