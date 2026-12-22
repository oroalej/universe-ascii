import { DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import record from '@/core/physics/solarWindRecord.json';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * The solar wind at the Earth as spacecraft measured it, from NASA's OMNI 2 archive (King &
 * Papitashvili 2005, JGR 110, A02104): the average pressure of every year since 1964, and one turn
 * of the Sun hour by hour. `tools/solarwind` builds the file.
 */
export interface WindAtEarth {
  /** Pressure of the wind, nPa. */
  pressure: number;
  /** North-south part of its magnetic field, nT. */
  fieldNorth: number;
  /**
   * Where the wind blows to, radians away from straight out: towards the side that the Earth comes
   * from, and towards the north. The motion of the Earth is not in it.
   */
  longitude: number;
  latitude: number;
}

const { hours, yearly, firstYear } = record;
const HOURS = hours.pressure.length;
const lastYear = firstYear + yearly.length - 1;
const [startYear, startMonth, startDay] = record.start.split('-').map(Number);
const HOURLY_START = calendarToTdb(startYear, startMonth, startDay);
/** When the wind was measured hour by hour. */
export const HOURLY = { start: HOURLY_START, end: HOURLY_START + HOURS / 24 };

/** Five of the Sun's cycles of 11 years. */
const REPEAT_YEARS = 55;

export const yearOf = (tdb: number): number => 2000 + tdb / DAYS_PER_JULIAN_YEAR;

/** Whether the yearly pressure was measured then, or comes from another cycle of the Sun. */
export const pressureIsMeasured = (tdb: number): boolean => {
  const year = Math.floor(yearOf(tdb));
  return year >= firstYear && year <= lastYear;
};

function averageOf(year: number): number {
  // Nobody knows the wind of other years, so the record starts over as an example.
  let known = year;
  if (year > lastYear) known -= REPEAT_YEARS * Math.ceil((year - lastYear) / REPEAT_YEARS);
  if (year < firstYear) known += REPEAT_YEARS * Math.ceil((firstYear - year) / REPEAT_YEARS);
  return yearly[known - firstYear];
}

/** Average pressure of the solar wind at the Earth around a date, nPa. */
export function yearlyPressure(tdb: number): number {
  // The averages belong to the middle of each year.
  const at = yearOf(tdb) - 0.5;
  const year = Math.floor(at);
  return averageOf(year) + (averageOf(year + 1) - averageOf(year)) * (at - year);
}

const usualWhenMeasured = yearlyPressure((HOURLY.start + HOURLY.end) / 2);

/**
 * The wind at one moment. The measured hours repeat with every turn of the Sun as an example for all
 * other dates, made as strong as the wind was in that year.
 */
export function windAtEarth(tdb: number): WindAtEarth {
  const at = ((((tdb - HOURLY.start) * 24) % HOURS) + HOURS) % HOURS;
  const hour = Math.floor(at) % HOURS;
  const next = (hour + 1) % HOURS;
  const part = at % 1;
  // Without corners at the full hours.
  const eased = part * part * (3 - 2 * part);
  const value = (series: readonly number[]) => series[hour] + (series[next] - series[hour]) * eased;
  return {
    pressure: (value(hours.pressure) * yearlyPressure(tdb)) / usualWhenMeasured,
    fieldNorth: value(hours.fieldNorth),
    longitude: value(hours.longitude) * DEG,
    latitude: value(hours.latitude) * DEG,
  };
}
