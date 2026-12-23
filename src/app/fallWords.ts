import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { inGees } from '@/core/gravity/freeFall.ts';

/** Numbers of the fall in words, for the names in the scene, the card and the time bar. */

/** Two or three significant figures, with words for what is large. */
export function count(value: number, digits = 2): string {
  for (const [size, name] of [
    [1e12, ' trillion'],
    [1e9, ' billion'],
    [1e6, ' million'],
  ] as const) {
    if (value >= 0.9995 * size && value < 1e15) return `${short(value / size, digits)}${name}`;
  }
  return value >= 1e15 || value < 1e-4 ? powerOfTen(value) : short(value, digits);
}
const short = (value: number, digits: number): string =>
  Number(value.toPrecision(digits)).toLocaleString('en-US', {
    maximumSignificantDigits: Math.max(digits, 1),
  });

/** 0.0000032 -> "3 × 10⁻⁶" */
function powerOfTen(value: number): string {
  const [mantissa, exponent] = value.toExponential(0).split('e');
  const digits = [...String(Number(exponent))].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? '⁻').join('');
  return `${mantissa} × 10${digits}`;
}

/** A distance in G M / c^2, for this black hole. */
export function kmOf(r: number): string {
  const km = r * GRAVITATIONAL_RADIUS_KM;
  return km < 1 ? `${count(km * 1000)} m` : `${count(km, 3)} km`;
}

/** "3 h 12 min", "24.3 s", "4.2 thousandths of a second": how long something takes. */
export function span(seconds: number): string {
  if (seconds >= 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  }
  if (seconds >= 100)
    return `${Math.floor(seconds / 60)} min ${String(Math.floor(seconds % 60)).padStart(2, '0')} s`;
  if (seconds >= 1) return `${seconds.toFixed(1)} s`;
  if (seconds >= 0.1) return `${seconds.toFixed(2)} s`;
  if (seconds >= 1e-3) return `${count(seconds * 1000)} thousandths of a second`;
  return `${count(seconds * 1e6)} millionths of a second`;
}

/** The same in as few letters as fit next to the slider for the speed. */
export function shortSpan(seconds: number): string {
  if (seconds >= 0.1) return span(seconds);
  return seconds >= 1e-3 ? `${count(seconds * 1000)} ms` : `${count(seconds * 1e6)} µs`;
}

/** An acceleration in m/s^2 as a multiple of the pull at the surface of the Earth. */
export function gees(acceleration: number): string {
  const value = inGees(acceleration);
  if (value < 1e-7) return `${count(value * 1e9)} billionths of g`;
  return value < 1e-3 ? `${count(value * 1e6)} millionths of g` : `${count(value)} g`;
}

/** "2.1 times redder", "3.9 times bluer". 1 means no change. */
export function shiftText(shift: number): string {
  if (shift > 0.985 && shift < 1.015) return 'unchanged';
  const times = shift > 1 ? shift : 1 / shift;
  const number = times < 10 ? times.toFixed(times < 1.95 ? 2 : 1) : count(times);
  return `${number} times ${shift > 1 ? 'bluer' : 'redder'}`;
}

/** "0.48 times as fast", for a clock. */
export const paceText = (pace: number): string =>
  pace > 0.01 ? `${Math.round(pace * 100)}%` : `${count(pace * 100)}%`;
