const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

export interface Speed {
  rate: number;
  label: string;
}

/** Clock speeds offered by the slider, in simulated seconds per second. */
export const SPEEDS: readonly Speed[] = [
  { rate: 1, label: 'real time' },
  { rate: 10, label: '10 seconds / s' },
  { rate: MINUTE, label: '1 minute / s' },
  { rate: 10 * MINUTE, label: '10 minutes / s' },
  { rate: 30 * MINUTE, label: '30 minutes / s' },
  { rate: HOUR, label: '1 hour / s' },
  { rate: 6 * HOUR, label: '6 hours / s' },
  { rate: DAY, label: '1 day / s' },
  { rate: 5 * DAY, label: '5 days / s' },
  { rate: 30 * DAY, label: '30 days / s' },
  { rate: 180 * DAY, label: '180 days / s' },
  { rate: 365.25 * DAY, label: '1 year / s' },
];

/** Speeds on the map of nearby stars, in years per second. */
export const DRIFT_SPEEDS: readonly Speed[] = [100, 200, 500, 1000, 2000, 5000, 10_000].map(
  (rate) => ({ rate, label: `${rate.toLocaleString('en-US')} years / s` }),
);

/** Speeds in the view of the whole Milky Way, in years per second. */
export const GALAXY_SPEEDS: readonly Speed[] = [1, 2, 5, 10, 20].map((millions) => ({
  rate: millions * 1e6,
  label: `${millions} million years / s`,
}));

/** Speeds around the centre of the Milky Way, in years per second. */
export const CORE_SPEEDS: readonly Speed[] = [20, 50, 100, 200, 500].map((thousands) => ({
  rate: thousands * 1000,
  label: `${thousands},000 years / s`,
}));

/** Speeds next to its black hole, in years per second. */
export const SPIRAL_SPEEDS: readonly Speed[] = [500, 1000, 2000, 4000, 10_000].map((rate) => ({
  rate,
  label: `${rate.toLocaleString('en-US')} years / s`,
}));

/** Speeds while two black holes collide, in seconds per second. */
export const MERGER_SPEEDS: readonly Speed[] = [1000, 500, 200, 100, 50, 20, 10, 5, 1].map(
  (slower) => ({
    rate: 1 / slower,
    label: slower === 1 ? 'real time' : `${slower.toLocaleString('en-US')} times slower`,
  }),
);
/** Speeds of the story of the Sun, which has its own pace: it slows down where a lot happens. */
export const LIFE_SPEEDS: readonly Speed[] = [
  { rate: 0.1, label: '1/10 of the usual pace' },
  { rate: 0.25, label: '1/4 of the usual pace' },
  { rate: 0.5, label: 'half the usual pace' },
  { rate: 1, label: 'usual pace' },
  { rate: 2, label: '2 × the usual pace' },
  { rate: 4, label: '4 × the usual pace' },
];
/** Stands for the speed at which a second of the story is a second for its light. */
export const REAL_TIME = 0.001;
/** Speeds of the story about a flash of light, which also runs as fast as real light. */
export const FLASH_SPEEDS: readonly Speed[] = [
  { rate: REAL_TIME, label: 'real time' },
  ...LIFE_SPEEDS,
];

/** Index of the offered speed closest to `rate`, ignoring direction. */
export function speedIndex(rate: number, speeds: readonly Speed[] = SPEEDS): number {
  const target = Math.log(Math.abs(rate) || 1);
  let best = 0;
  speeds.forEach((speed, i) => {
    const gap = Math.abs(Math.log(speed.rate) - target);
    if (gap < Math.abs(Math.log(speeds[best].rate) - target)) best = i;
  });
  return best;
}
