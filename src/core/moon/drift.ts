import { G_KM3_KG_S2 } from '@/core/constants.ts';
import birth from '@/core/moon/birth.json';
import table from '@/core/moon/drift.json';

/**
 * How far away the Moon was and will be, and how long the day.
 *
 * The past is AstroGeo22: Farhat, Auclair-Desrotour, Boué & Laskar 2022, A&A 665, L1. It works out the tides of the
 * seas and of the ground, and agrees with the tides that old rocks have recorded. The very first million years,
 * before it starts, and the future are our own simple sums.
 */

/**
 * Years ago. AstroGeo22 brings the Moon back to the Earth 4.43 billion years ago, and Maurice et al. 2020 find
 * 4.425 ± 0.025 for its birth. Nimmo et al. 2024 argue for up to 4.53.
 */
export const BORN_AGO = 4.43e9;

export const EARTH_RADIUS = 6371;
export const MOON_RADIUS = 1737.4;
/** Mean distance today, km. */
export const DISTANCE = 384_399;
/** Around the stars, days. */
const MONTH = 27.321_66;
/** Hours. */
const YEAR = 365.25 * 24;
/** Measured with lasers, cm a year: Williams & Boggs 2016. */
export const DRIFT_CM = 3.83;

interface Row {
  /** Years ago. */
  ago: number;
  /** Of today's distance, and between which two it is. */
  away: number;
  range: readonly [number, number];
  /** Hours. */
  day: number;
  /** Tilt of the Earth's axis, degrees. */
  tilt: number;
}
const [[, NOW]] = table.rows;
const rows: readonly Row[] = table.rows.map(([age, away, low, high, day, tilt]) => ({
  ...{ ago: age * 1e6, away: away / NOW, range: [low / NOW, high / NOW], day, tilt },
}));
const oldest = rows[rows.length - 1];

/** Of today's distance: where the pieces have gathered into the Moon in tools/moon. */
export const FIRST_AWAY = birth.moon.distance / DISTANCE;

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** Tides push all the harder the closer the Moon is, which makes its distance grow like time to this power. */
const EARLY = 2 / 13;

const masses = { earth: 5.9722e24, moon: 7.346e22 };
const gm = G_KM3_KG_S2 * (masses.earth + masses.moon);
/** Turning of the Moon around the Earth today, and of the Earth itself. The Earth's core and mantle turn as one. */
const lap =
  ((masses.earth * masses.moon) / (masses.earth + masses.moon)) * Math.sqrt(gm * DISTANCE);
const spin = (0.3307 * masses.earth * EARTH_RADIUS ** 2 * (2 * Math.PI)) / 86_164;

export interface MoonState {
  /** Mean distance between their middles, km. */
  distance: number;
  /** Between which two it is, km. The same as the distance where that is only our own sum. */
  range: readonly [number, number];
  /** From noon to noon, hours. */
  day: number;
  /** Tilt of the Earth's axis, degrees. */
  tilt: number;
}

/** @param ago years before today; negative for the future */
export function moonAt(ago: number): MoonState {
  if (ago < 0) {
    const distance = DISTANCE - ago * DRIFT_CM * 1e-5;
    // What the Moon's lap gains, the turning of the Earth loses.
    const day = 24 / (1 - (lap * (Math.sqrt(distance / DISTANCE) - 1)) / spin);
    return { distance, range: [distance, distance], day, tilt: rows[0].tilt };
  }
  if (ago >= oldest.ago) {
    const share = Math.min(1, (BORN_AGO - ago) / (BORN_AGO - oldest.ago));
    const power = 1 / EARLY;
    const away =
      mix(FIRST_AWAY ** power, oldest.away ** power, Math.max(0, share)) ** EARLY * DISTANCE;
    // The Earth is still wide with heat at first, and turns faster as it shrinks.
    const day = mix(birth.earthDay, oldest.day, Math.sqrt(Math.max(0, share)));
    return { distance: away, range: [away, away], day, tilt: oldest.tilt };
  }
  const next = rows.findIndex((row) => row.ago > ago);
  const [from, to] = [rows[next - 1], rows[next]];
  const share = (ago - from.ago) / (to.ago - from.ago);
  return {
    distance: DISTANCE * mix(from.away, to.away, share),
    range: [
      DISTANCE * mix(from.range[0], to.range[0], share),
      DISTANCE * mix(from.range[1], to.range[1], share),
    ],
    day: mix(from.day, to.day, share),
    tilt: mix(from.tilt, to.tilt, share),
  };
}

/** One lap around the Earth, days of today: Kepler's third law. */
export const monthAt = (distance: number): number => MONTH * (distance / DISTANCE) ** 1.5;

/** The year has hardly changed, so shorter days were more days. */
export const daysPerYear = (day: number): number => YEAR / day;

/** Width of the Moon in the sky, degrees, seen from the middle of the Earth. */
export const widthInSky = (distance: number): number =>
  (2 * Math.asin(MOON_RADIUS / distance) * 180) / Math.PI;

/** How much stronger the tides are than today: with the third power of the distance. */
export const tideStrength = (distance: number): number => (DISTANCE / distance) ** 3;

/** How fast it moves away, cm a year, over the time around then. */
export function driftAt(ago: number): number {
  if (ago <= 0) return DRIFT_CM;
  const span = Math.max(1, Math.min(2e6, 0.02 * Math.max(BORN_AGO - ago, 1)));
  return ((moonAt(ago - span).distance - moonAt(ago + span).distance) / (2 * span)) * 1e5;
}

/** The Earth at its farthest from the Sun, km. */
export const FARTHEST_SUN = 152.1e6;

/** Farthest that the Moon's full shadow reaches, km: with the Earth where it is farthest from the Sun. */
export const shadowLength = (sunRadius: number): number =>
  (FARTHEST_SUN * MOON_RADIUS) / (sunRadius - MOON_RADIUS);

/** The Moon comes this much closer than on average, at most: 356 400 km today. */
export const CLOSEST = 356_400 / DISTANCE;
