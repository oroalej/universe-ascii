import { readTable } from '@/core/math/table.ts';
import { DEG } from '@/core/constants.ts';
import { JET } from '@/core/kilonova/event.ts';

/**
 * Warmth of the light, K, by days: Sneppen et al. 2024, A&A 690, A398, table 1. From day 8.5 it stays at about 2,500
 * K: Drout et al. 2017, Science 358, 1570.
 */
const WARMTH = [
  ...[
    [0.48, 11_000],
    [0.53, 9300],
    [0.92, 6800],
    [1.17, 6400],
    [1.43, 5440],
    [2.42, 3940],
  ],
  ...[
    [3.41, 3420],
    [4.4, 3330],
    [5.4, 3070],
    [8.5, 2500],
  ],
];
/** How the light cooled when it was found: Drout et al. 2017. Before that nobody looked. */
const COOLING = -0.54;

/** Warmth of the light, K. Before the first picture it is continued backwards. */
export const warmthAt = (days: number): number =>
  days < WARMTH[0][0]
    ? WARMTH[0][1] * (days / WARMTH[0][0]) ** COOLING
    : readTable(WARMTH, days)[0];

/** Power of the Sun in erg per second: IAU 2015 Resolution B3. */
const SUN_POWER = 3.828e33;
/** Light in Suns: 1e42 erg/s half a day after the crash, then falling as fitted by Drout et al. 2017. */
export function lightAt(days: number): number {
  const kink = 5.5;
  const early = (1e42 / SUN_POWER) * (Math.min(days, kink) / 0.5) ** -0.85;
  return early * Math.max(1, days / kink) ** -1.33;
}

/**
 * Speed of the layer that the light comes from, as a share of that of light: Sneppen et al. 2024, from the line of
 * strontium. The cloud thins out, so one sees ever deeper.
 */
export const surfaceSpeed = (days: number): number =>
  readTable(
    [
      [0.3, 0.3],
      [1.43, 0.28],
      [5.4, 0.15],
      [10, 0.08],
      [20, 0.03],
    ],
    days,
  )[0];

/** The fastest matter of which there is a trace, as a share of the speed of light: the same paper. */
export const EDGE_SPEED = 0.35;

/** Radio light of the jet at 3 GHz, in millionths of a jansky: Katira et al. 2025, arXiv 2504.12241. */
const AFTERGLOW = { peak: 102, day: 150.5, rise: 0.85, fall: -1.76, sharp: 3 };
export function afterglowAt(days: number): number {
  const { peak, day, rise, fall, sharp } = AFTERGLOW;
  // Smooth where the two lines meet.
  const at = (x: number): number => (x ** (-rise * sharp) + x ** (-fall * sharp)) ** (-1 / sharp);
  // Its top is as high and as late as measured.
  const top = (-rise / fall) ** (1 / ((rise - fall) * sharp));
  return (peak * at((top * days) / day)) / at(top);
}

/** Fastest that the end of the jet is taken to go, and at 230 days, as the factor of Lorentz: Mooley et al. 2022. */
const FACTOR = { first: 40, seen: 4.7, day: 230 };

/**
 * Where the light of both ends of the jet shows them, in light-days, by days on arrival. The end that comes
 * towards us runs close behind its own light, so that it seems to be far ahead of light. Its speed drops as
 * the gas in its way piles up: its factor of Lorentz falls with the power 3/2 of the way (Blandford & McKee 1976).
 */
const WAY = (() => {
  const trace = (scale: number, towards: number): [day: number, reach: number][] => {
    const rows: [number, number][] = [[0, 0]];
    let days = 0;
    let reach = 0;
    for (let next = 0.01; next < 30_000; next *= 1.02) {
      const factor = Math.max(
        1.15,
        Math.min(FACTOR.first, (scale / (0.5 * (reach + next))) ** 1.5),
      );
      const speed = Math.sqrt(1 - factor ** -2);
      days += (next - reach) * (1 / speed - towards);
      reach = next;
      rows.push([days, reach]);
    }
    return rows;
  };
  const at = (rows: [number, number][], day: number): number => {
    const i = Math.max(
      1,
      rows.findIndex(([d]) => d >= day),
    );
    const [from, to] = [rows[i - 1], rows[i]];
    return from[1] + ((to[1] - from[1]) * (day - from[0])) / (to[0] - from[0]);
  };
  const towards = Math.cos(JET.tilt * DEG);
  // How far it gets before it slows down: so that its factor is as measured when it was.
  let [low, high] = [1, 1e6];
  for (let i = 0; i < 40; i++) {
    const scale = Math.sqrt(low * high);
    const reach = at(trace(scale, towards), FACTOR.day);
    if ((scale / reach) ** 1.5 < FACTOR.seen) low = scale;
    else high = scale;
  }
  const near = trace(low, towards);
  const far = trace(low, -towards);
  return { near: (day: number) => at(near, day), far: (day: number) => at(far, day) };
})();

/** How far the two ends of the jet have come, light-days: the one towards us, and the one away from us. */
export const jetEnds = (days: number): [near: number, far: number] => [
  WAY.near(days),
  WAY.far(days),
];

/** The end of the jet as it moved on the sky, light-days sideways. */
export const jetAside = (days: number): number => WAY.near(days) * Math.sin(JET.tilt * DEG);
