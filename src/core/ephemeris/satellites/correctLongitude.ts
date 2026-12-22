import type { EquinoctialMoon } from './EquinoctialTheory.ts';

export interface LongitudeCorrection {
  /** Added to the mean longitude, radians and radians per day of the theory's time. */
  readonly offset: number;
  readonly rate: number;
  /** A sine term of the theory, as amplitude, phase, frequency, and what replaces it. */
  readonly libration: readonly number[];
  readonly refitted: readonly number[];
}

/**
 * Returns the moon with a corrected mean longitude.
 *
 * The replaced term is cancelled in a separate group instead of being edited in place,
 * because the first group also feeds the arguments of the other moons, whose own
 * coefficients were fitted together with the original value.
 */
export function correctLongitude(
  moon: EquinoctialMoon,
  { offset, rate, libration, refitted }: LongitudeCorrection,
): EquinoctialMoon {
  const [amplitude, phase, frequency] = libration;
  const [size, longitude, ...rest] = moon.series;
  return {
    ...moon,
    constants: moon.constants.map((c, i) => (i === 1 ? c + offset : c)),
    longitudeRate: moon.longitudeRate + rate,
    series: [size, [...longitude, { terms: [-amplitude, phase, frequency, ...refitted] }], ...rest],
  };
}
