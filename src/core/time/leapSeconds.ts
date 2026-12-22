/**
 * TAI-UTC steps, from the NAIF leap-second kernel (latest_leapseconds.tls, naif0012 values).
 * Each entry is [UTC instant the value takes effect, TAI-UTC in seconds].
 */
const at = (year: number, month: 1 | 7, seconds: number): readonly [number, number] => [
  Date.UTC(year, month - 1, 1),
  seconds,
];

export const LEAP_SECONDS: readonly (readonly [startUtcMs: number, taiMinusUtc: number])[] = [
  at(1972, 1, 10),
  at(1972, 7, 11),
  at(1973, 1, 12),
  at(1974, 1, 13),
  at(1975, 1, 14),
  at(1976, 1, 15),
  at(1977, 1, 16),
  at(1978, 1, 17),
  at(1979, 1, 18),
  at(1980, 1, 19),
  at(1981, 7, 20),
  at(1982, 7, 21),
  at(1983, 7, 22),
  at(1985, 7, 23),
  at(1988, 1, 24),
  at(1990, 1, 25),
  at(1991, 1, 26),
  at(1992, 7, 27),
  at(1993, 7, 28),
  at(1994, 7, 29),
  at(1996, 1, 30),
  at(1997, 7, 31),
  at(1999, 1, 32),
  at(2006, 1, 33),
  at(2009, 1, 34),
  at(2012, 7, 35),
  at(2015, 7, 36),
  at(2017, 1, 37),
];

/** UTC in its present form (whole leap seconds) starts here. */
export const LEAP_SECOND_ERA_START_MS = LEAP_SECONDS[0][0];

/** TT-TAI, seconds, exact by definition. */
export const TT_MINUS_TAI = 32.184;
