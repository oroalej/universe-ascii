import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { figures, flightText } from '@/core/reach/words.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { formatUtc, MONTHS } from '@/core/time/index.ts';

/** Times, distances and dates as a trip writes them. */

/** s */
export const YEAR = LIGHT_YEAR_KM / SPEED_OF_LIGHT_KMS;
export const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

/** "0.8 ms", "35 min 32 s", "222 days", "72 trillion years" */
export function timeText(seconds: number): string {
  if (seconds > 0 && seconds < 0.1) return `${figures(seconds * 1000, 2)} ms`;
  const years = seconds / YEAR;
  if (years >= 999.5e12) return `${figures(years / 1e15, 3)} quadrillion years`;
  if (years >= 999.5e9) return `${figures(years / 1e12, 3)} trillion years`;
  // The dates of a flight stand next to it, so 16.5 years are not 17.
  if (years >= 9.95 && years < 99.5) return `${figures(years, 3)} years`;
  return flightText(seconds);
}

/** "146 m", "42,586 km", "70.7 million km", "40.2 trillion km" */
export function kmText(km: number): string {
  if (km < 1) return `${whole(km * 1000)} m`;
  if (km < 100) return `${km.toFixed(1)} km`;
  if (km < 1e6) return `${whole(km)} km`;
  if (km < 1e9) return `${(km / 1e6).toFixed(km < 1e8 ? 1 : 0)} million km`;
  if (km < 1e12) return `${(km / 1e9).toFixed(2)} billion km`;
  return `${(km / 1e12).toFixed(1)} trillion km`;
}

/** The same, in light-years from among the stars on. */
export function farText(km: number): string {
  const years = km / LIGHT_YEAR_KM;
  if (years < 5) return kmText(km);
  if (years < 999.5e3) return `${figures(years, 3)} light-years`;
  if (years < 999.5e6) return `${figures(years / 1e6, 3)} million light-years`;
  return `${figures(years / 1e9, 3)} billion light-years`;
}

/** "10 December 2028" */
export function dayText(tdb: number): string {
  const [date] = formatUtc(tdb).split(' ');
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
