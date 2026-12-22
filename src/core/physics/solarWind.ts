import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import record from '@/core/physics/solarWindRecord.json';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * The solar wind as spacecraft measured it at the Earth, from NASA's OMNI 2 archive (King &
 * Papitashvili 2005, JGR 110, A02104): the average pressure of every year since 1964, and one turn
 * of the Sun hour by hour. `tools/solarwind` builds the file.
 */
export interface Wind {
  /** Pressure of the wind, nPa. */
  pressure: number;
  /** North-south part of its magnetic field, nT. */
  fieldNorth: number;
  /**
   * Where the wind blows to, radians away from straight out: towards the side that the planet comes
   * from, and towards the north. The motion of the planet is not in it.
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
export function windAtEarth(tdb: number): Wind {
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

/** An ordinary speed of the wind, km/s. It hardly changes on the way out. */
export const WIND_SPEED = 400;

/** Where a planet is, as far as the wind is concerned. */
export interface WindPlace {
  /** Distance from the Sun. */
  au: number;
  /** How far it is ahead of the Earth on the way around the Sun, radians. */
  ahead: number;
}

/** Days from one meeting with a stream from the Sun to the next, at the Earth: the whole record. */
const TURN_DAYS = HOURS / 24;

/**
 * When the Earth met the stream of wind that is at a planet now. The Sun turns, so each stream sweeps
 * around like the water of a lawn sprinkler, and it takes four days for every au further out. This is the
 * usual way to map the wind over short distances (arXiv 2109.03742).
 */
export function metByEarth(tdb: number, { au, ahead }: WindPlace): number {
  const sweep = TAU / TURN_DAYS;
  const spin = sweep + TAU / DAYS_PER_JULIAN_YEAR;
  const flight = ((au - 1) * AU_KM) / WIND_SPEED / SECONDS_PER_DAY;
  return tdb - (spin * flight + ahead) / sweep;
}

/**
 * An estimate of the wind at another planet, from the hours measured at the Earth. It thins out with
 * the square of the distance (Richardson & Schwadron 2008, The Limits of Our Solar System). The way it
 * swings to the side fades further out (EGU General Assembly 2021, abstract 2877); how fast is an
 * estimate.
 */
export function windAtPlanet(tdb: number, place: WindPlace): Wind {
  const wind = windAtEarth(metByEarth(tdb, place));
  const fading = 1 / Math.max(1, place.au);
  return {
    pressure: wind.pressure / place.au ** 2,
    fieldNorth: wind.fieldNorth,
    longitude: wind.longitude * fading,
    latitude: wind.latitude * fading,
  };
}
