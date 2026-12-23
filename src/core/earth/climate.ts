import climate from '@/core/earth/climate.json';
import { IMPACT } from '@/core/earth/impact.ts';
import { ICE_SHEET } from '@/core/earth/maps.ts';
import { indexAt, ramp } from '@/core/stories/stages.ts';

const M = 1e6;

/** A line through points in the order of time. */
function along(points: readonly (readonly [at: number, value: number])[]): (at: number) => number {
  const places = points.map(([at]) => at);
  return (at) => {
    const i = Math.min(points.length - 2, indexAt(places, at));
    const [[from, start], [to, end]] = [points[i], points[i + 1]];
    return start + ramp(at, from, to) * (end - start);
  };
}

/** The end of the last ice ages, years from today: Lisiecki & Raymo 2005, Paleoceanography 20, table 3. */
const TERMINATIONS = [-621e3, -533e3, -424e3, -337e3, -243e3, -130e3, -14e3] as const;
/** An ice age ends within so many years of that. */
const ENDS_WITHIN = 7000;
/** Before that the ice ages are too short to follow. */
export const SHOWN_CYCLES = -700e3;

/** Million cubic kilometres of ice on land in each map of PaleoMIST 1.0, from 80,000 years ago to today. */
const ICE = [
  ...[32.6, 32.2, 33.9, 36.5, 39.5, 43.9, 48.9, 56.4, 59.8, 55, 51.1, 47, 43.3, 45, 43.9, 39, 40.2],
  ...[
    44.2, 46.2, 49.3, 53.1, 60.4, 67.2, 72.7, 74.5, 71.1, 60.8, 50.6, 40.2, 32.2, 30.6, 29.4, 28.6,
  ],
];
const TODAY_ICE = ICE[ICE.length - 1];
/** The map with the most ice: 20,000 years ago. */
const FULLEST = ICE.indexOf(Math.max(...ICE));

/** How far the Earth is into an ice age, 0 as today to 1 at the coldest. A saw's tooth before the maps begin. */
export function iceAgeAt(moment: number): number {
  if (moment >= -ICE_SHEET.since) {
    const at = Math.min(ICE.length - 1.001, (moment + ICE_SHEET.since) / ICE_SHEET.step);
    const i = Math.floor(at);
    const ice = ICE[i] + (at - i) * (ICE[i + 1] - ICE[i]);
    return (ice - TODAY_ICE) / (ICE[FULLEST] - TODAY_ICE);
  }
  // Before the long cycles, ice came and went every 41,000 years: about half of it on the mean.
  if (moment < SHOWN_CYCLES) return 0.45 * ramp(moment, -3 * M, -2.4 * M);
  const next = TERMINATIONS.findIndex((at) => at + ENDS_WITHIN > moment);
  const end = TERMINATIONS[next];
  const start = next > 0 ? TERMINATIONS[next - 1] + ENDS_WITHIN : SHOWN_CYCLES;
  const low = next > 0 ? 0 : 0.45;
  if (moment > end - ENDS_WITHIN) return 1 - ramp(moment, end - ENDS_WITHIN, end + ENDS_WITHIN);
  // It joins the first map, which has less ice than the pattern would have by then.
  const tooth = low + (1 - low) * ramp(moment, start, end - ENDS_WITHIN) ** 1.4;
  const joins = ramp(moment, -110e3, -ICE_SHEET.since);
  return tooth + joins * (iceAgeAt(-ICE_SHEET.since) - tooth);
}

/** Which map of the ice belongs to a moment, as a number between two of them. Earlier ice is drawn like the last. */
export const iceMapAt = (moment: number): number =>
  moment >= -ICE_SHEET.since
    ? Math.min(ICE.length - 1, (moment + ICE_SHEET.since) / ICE_SHEET.step)
    : ICE.length - 1 - (ICE.length - 1 - FULLEST) * Math.sqrt(iceAgeAt(moment));

/** How much lower the sea stood when there was most ice, km: Gowan et al. 2021. */
const LOWEST_SEA = 0.116;
/** The same at the end of the Ordovician and when Antarctica froze, roughly. */
export function seaLevelAt(moment: number): number {
  if (moment > -3 * M) return -LOWEST_SEA * iceAgeAt(moment);
  if (moment < -440 * M)
    return -0.1 * ramp(moment, -446 * M, -445 * M) * (1 - ramp(moment, -444 * M, -443 * M));
  return 0;
}

/**
 * Mean temperatures of Scotese et al. 2021, where the hot start of the Triassic begins with the lava in Siberia and
 * not five million years before it, as a line between two maps would have it.
 */
const means = along(
  [
    ...climate.filter(([age]) => age !== 250).map(([age, value]) => [-age * M, value] as const),
    [-252 * M, 18.9] as const,
    [-251.6 * M, 32.9] as const,
    [-250 * M, 32.9] as const,
  ].sort(([a], [b]) => a - b),
);

/** The same before the first map of temperature: not known. */
const FIRST_MEAN = -540 * M;

/** Mean temperature near the ground, degrees C, or null where nobody has mapped it. */
export function temperatureAt(moment: number): number | null {
  if (moment < FIRST_MEAN) return null;
  const years = moment - IMPACT;
  // 15 to 26 degrees colder for some years: Morgan et al. 2022. The middle of that.
  if (years > 0.1 && years < 30)
    return means(moment) - 20 * ramp(years, 0.1, 2) * (1 - ramp(years, 8, 30));
  // About 14 degrees before there were engines, and 6 less when it was coldest: Tierney et al. 2020.
  if (moment > -2.58 * M) return 14 - 6 * iceAgeAt(moment) + 1.4 * ramp(moment, -100, 0);
  // The hot spell 56 million years ago, 5 to 8 degrees: McInerney & Wing 2011.
  const spell = ramp(moment, -56.02 * M, -56 * M) * (1 - ramp(moment, -55.92 * M, -55.8 * M));
  return means(moment) + 6 * spell;
}

/** A day, hours: under 10 when the Moon formed, 17 at 2.46 billion years, 19.5 for over a billion years, now 24. */
export const dayAt = along([
  [-4490 * M, 9],
  [-2460 * M, 17],
  [-2000 * M, 19.5],
  [-600 * M, 19.5],
  [0, 24],
]);

/** Oxygen in the air in words, where the studies read for this agree on something. */
export function oxygenAt(moment: number): string | null {
  const age = -moment / M;
  if (age > 4400) return null;
  if (age > 2430) return 'almost none';
  if (age > 2220) return 'comes and goes';
  if (age > 540) return 'far less than today';
  if (age > 480) return '5 to 10% of the air';
  if (age > 420) return null;
  if (age > 360) return 'up to 15 to 20% of the air';
  if (age > 330) return null;
  if (age > 270) return 'more than 25% of the air';
  return moment > -1e6 ? '21% of the air' : null;
}

/** Carbon dioxide in the air in words, where it was measured or worked out. */
export function carbonAt(moment: number): string | null {
  const age = -moment / M;
  if ((age < 670 && age > 658.9) || (age < 638 && age > 635)) return '1 to 10% of the air';
  if (moment < -800e3) return null;
  if (moment > -30) return 'about 420 in a million';
  if (moment > -250) return 'rises from 280 in a million';
  // Between the 172 and 300 that bubbles in the ice hold: Lüthi et al. 2008.
  return `about ${Math.round((280 - 100 * iceAgeAt(moment)) / 10) * 10} in a million`;
}

/** All means with their moments, for a chart. */
export const temperatureRecord: readonly (readonly [moment: number, mean: number])[] = climate.map(
  ([age, mean]) => [-age * M, mean] as const,
);
