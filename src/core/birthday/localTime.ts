/** Dates and times on the clocks of a place, with the rules for its time zone that the browser knows. */

export interface CivilDate {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}
export interface CivilTime extends CivilDate {
  hour: number;
  minute: number;
}

const MINUTE = 60_000;

const formats = new Map<string, Intl.DateTimeFormat>();
function formatOf(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      ...{ year: 'numeric', month: 'numeric', day: 'numeric' },
      ...{ hour: 'numeric', minute: 'numeric', second: 'numeric' },
    });
    formats.set(zone, format);
  }
  return format;
}

/** What the clocks of a time zone show at a moment. */
export function civilAt(utcMs: number, zone: string): CivilTime & { second: number } {
  const parts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const { type, value } of formatOf(zone).formatToParts(utcMs)) {
    if (type in parts) parts[type as keyof typeof parts] = Number(value);
  }
  return parts;
}

const asUtc = ({ year, month, day, hour, minute }: CivilTime, second = 0): number =>
  Date.UTC(year, month - 1, day, hour, minute, second);

/** How far the clocks of a time zone are ahead of UTC at a moment, milliseconds. */
export function offsetAt(utcMs: number, zone: string): number {
  const whole = Math.floor(utcMs / 1000) * 1000;
  const shown = civilAt(whole, zone);
  return asUtc(shown, shown.second) - whole;
}

/**
 * The moment at which the clocks of a time zone showed a date and time. Of an hour that came twice it is
 * the first, and one that was skipped counts from before the jump.
 */
export function utcOf(time: CivilTime, zone: string): number {
  const wall = asUtc(time);
  // Far enough to either side to be past any change of the clocks.
  const day = 24 * 60 * MINUTE;
  const [before, after] = [offsetAt(wall - day, zone), offsetAt(wall + day, zone)];
  const first = wall - before;
  if (offsetAt(first, zone) === before) return first;
  const second = wall - after;
  return offsetAt(second, zone) === after ? second : first;
}

/** Whole years between two dates, as people count their age. */
export function wholeYears(born: CivilDate, on: CivilDate): number {
  const reached = on.month > born.month || (on.month === born.month && on.day >= born.day);
  return on.year - born.year - (reached ? 0 : 1);
}

const isLeap = (year: number): boolean => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

/** The birthday in some year. Without a 29 February it is on 1 March. */
export const birthdayIn = ({ month, day }: CivilDate, year: number): CivilDate =>
  month === 2 && day === 29 && !isLeap(year) ? { year, month: 3, day: 1 } : { year, month, day };
