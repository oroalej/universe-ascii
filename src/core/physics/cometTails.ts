/**
 * The two tails of a comet.
 *
 * Dust: every grain leaves the nucleus and then goes its own way around the Sun. Sunlight pushes it
 * outwards, which takes away a share `beta` of the Sun's pull (Finson & Probstein 1968, ApJ 154, 327).
 * Small grains are pushed most. The tail is where all grains of the last weeks are now, so it lags
 * behind the comet and bends.
 *
 * Gas: ultraviolet light charges the gas, and the solar wind sweeps it away. That tail points nearly
 * straight away from the Sun, tilted by the comet's own motion (Brandt & Heise 1970, ApJ 159, 1057).
 */

import { AU_KM, DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';
import { addScaled, cross, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { coast } from '@/core/physics/coast.ts';
import { windAtEarth } from '@/core/physics/solarWind.ts';

/** Total magnitude from 1 au away: `absolute + slope * log10(distance to the Sun in au)`. */
interface LightCurve {
  absolute: number;
  slope: number;
}

/** Dust that comes out towards the Sun, slowly, until sunlight has turned it around. */
export interface DustFan {
  /** Speed of the grains at the nucleus, km/s, and the share of the pull of the Sun that sunlight takes away. */
  speed: number;
  beta: number;
  /** Until when the fan was all that showed, and since when the tail outshone it. TDB days since J2000. */
  until: number;
  gone: number;
}

export interface CometActivity {
  /** On the way in, and on the way out. */
  before: LightCurve;
  after: LightCurve;
  /** The light of its dust, where that was measured apart from the glow of the gas. */
  dust?: LightCurve;
  /** Distance from the Sun at which it falls asleep, au. */
  activeWithin: number;
  /** Which tails have been seen. */
  gasTail: boolean;
  dustTail: boolean;
  /** Distance from the Sun within which a tail of gas has been seen, if it was looked for further out, au. */
  gasTailWithin?: number;
  /** Greatest length observed compared with that of the formula, if they differ a lot. */
  longer?: number;
  /** Large grains that left its warm side towards the Sun. */
  fan?: DustFan;
  /** Days on which it got brighter all of a sudden, by so many magnitudes, and how fast that wears off. */
  flares?: readonly { from: number; to: number; magnitudes: number; fades: number }[];
  /** Every time it is closest to the Sun, in the years with data. TDB days since J2000. */
  perihelia: readonly number[];
}

export const cometActivity = {
  // Light curve: cometography.com, 1985-86. Start of the coma: Meech, Jewitt & Ricker 1986.
  halley: {
    before: { absolute: 4.69, slope: 12.5 },
    after: { absolute: 3.71, slope: 7.5 },
    activeWithin: 6,
    gasTail: true,
    dustTail: true,
    perihelia: [-59946.06, -32763.32, -5074.04, 22489.22, 49028.39],
  },
  // Light curve: A. Kammerer, FG Kometen, 2023. No dust tail: Rosenbush et al. 2021.
  encke: {
    before: { absolute: 11.3, slope: 10 },
    after: { absolute: 11.3, slope: 10 },
    activeWithin: 3,
    gasTail: true,
    dustTail: false,
    perihelia: [
      -6964.74, -5757.67, -4550.98, -3351.84, -2151.96, -952.85, 252.2, 1458.4, 2664.82, 3870.01,
      5073.2, 6277.59, 7481.35, 8695.03, 9901.73, 11108.59, 12314.37, 13521.17, 14729.64, 15937.61,
      17145.73, 18345.37, 19545.81, 20745.27,
    ],
  },
  // Slopes and no gas tail: Snodgrass et al. 2017. Magnitude 10.8 near the Sun, and a tail of 1.5
  // million km: FG Kometen, 2021.
  'churyumov-gerasimenko': {
    before: { absolute: 9.7, slope: 13 },
    after: { absolute: 9.7, slope: 13.5 },
    activeWithin: 4.3,
    gasTail: false,
    dustTail: true,
    longer: 10,
    perihelia: [
      -6259.7, -3849.3, -1444.96, 959.76, 3345.85, 5702.59, 7975.55, 10326.08, 12724.29, 15143.59,
      17564.66, 19985.84,
    ],
  },
  // Light curve: A. Kammerer, FG Kometen, 1997. Last clear coma: Szabo et al. 2008 and 2011.
  'hale-bopp': {
    before: { absolute: -0.5, slope: 7.7 },
    after: { absolute: -1.1, slope: 9 },
    activeWithin: 28,
    gasTail: true,
    dustTail: true,
    perihelia: [-1005.37],
  },
  // Light curve: JPL Small-Body Database. Awake at 7.8 au and not at 8.6: Ye et al. 2020. A tail of 0.3 to
  // 0.5 million km: Jewitt & Luu 2019 and the Keck picture of 24 November 2019, seen at a slant. The
  // brightening of 4 to 9 March 2020: Drahus et al. 2020, ATel 13549; how it wore off is a guess.
  borisov: {
    before: { absolute: 13.8, slope: 4.5 },
    after: { absolute: 13.8, slope: 4.5 },
    activeWithin: 8.6,
    gasTail: false,
    dustTail: true,
    longer: 150,
    flares: [{ from: 7367.8, to: 7372.8, magnitudes: 0.7, fades: 14 }],
    perihelia: [7281.05],
  },
  // Light curves of gas and dust: arXiv:2511.20810, a forecast for the way out. Awake since January 2025:
  // Liu et al. 2026. Tails of 0.2 million km in September and 6 to 11 in November 2025: Jewitt & Luu
  // 2025, DLR 2026, G. Masi. The fan: Jewitt et al. 2025. The tail showed from 29 July 2025 on, and was
  // brighter than the fan by the middle of August: Jewitt & Luu 2025.
  'atlas-3i': {
    before: { absolute: 4.75, slope: 20 },
    after: { absolute: 5.48, slope: 14.54 },
    dust: { absolute: 9.5, slope: 9.75 },
    activeWithin: 9.7,
    gasTail: true,
    gasTailWithin: 2.4,
    dustTail: true,
    longer: 5,
    fan: { speed: 0.005, beta: 0.004, until: 9334, gone: 9358 },
    perihelia: [9432.98],
  },
} satisfies Record<string, CometActivity>;

export type CometId = keyof typeof cometActivity;
export const isComet = (id: string): id is CometId => Object.hasOwn(cometActivity, id);

export interface CometState {
  /** From the Sun, au. */
  distance: number;
  /** Total magnitude as seen from 1 au. */
  magnitude: number;
  /** 0 while it sleeps, 1 when fully awake. */
  awake: number;
  /** Visible lengths of the tails and width of the coma, km. */
  gasTail: number;
  dustTail: number;
  coma: number;
  /** Water that turns to gas, kg/s. */
  water: number;
}

/** Of the way out to where it falls asleep, the share after which the comet starts to fade. */
const DROWSY = 0.7;
const WATER_MOLECULE_KG = 2.9915e-26;

/** From full length to nothing over the last fifth of the way out to the limit. */
const within = (au: number, limit?: number): number =>
  limit ? Math.min(1, Math.max(0, (limit - au) / (0.2 * limit))) : 1;

/** How much brighter than usual a comet is on a day, in magnitudes. */
export const flareAt = ({ flares = [] }: CometActivity, tdb: number): number =>
  flares.reduce((sum, { from, to, magnitudes, fades }) => {
    const grown = Math.min(1, Math.max(0, (tdb - from) / (to - from)));
    return sum + magnitudes * grown * Math.exp(-Math.max(0, tdb - to) / fades);
  }, 0);

const magnitudeAt = ({ absolute, slope }: LightCurve, au: number): number =>
  absolute + slope * Math.log10(au);

/**
 * How active a comet is.
 *
 * Lengths and widths: formulas that Andreas Kammerer fitted to visual observations, good to about 30
 * percent for most comets (projectpluto.com/update7b.htm). Water: Jorda, Crovisier & Green 2008.
 * @param state relative to the Sun
 * @param brighter than usual, in magnitudes
 */
export function cometState(
  activity: CometActivity,
  state: Readonly<StateVector>,
  brighter = 0,
): CometState {
  const { position, velocity } = state;
  const au = length(position) / AU_KM;
  // The two light curves do not quite meet. Go from one to the other around perihelion.
  const climb = Math.asin(dot(position, velocity) / (length(position) * length(velocity)));
  const past = Math.min(1, Math.max(0, 0.5 + climb / (20 * DEG)));
  const own =
    (1 - past) * magnitudeAt(activity.before, au) + past * magnitudeAt(activity.after, au);
  const dust = activity.dust ? 10 ** (-0.4 * magnitudeAt(activity.dust, au)) : 0;
  const m = -2.5 * Math.log10(10 ** (-0.4 * own) + dust) - brighter;
  const part = (activity.activeWithin - au) / (activity.activeWithin * (1 - DROWSY));
  const awake = Math.min(1, Math.max(0, part));
  const near = (power: number) => 1 - 10 ** (-power * au);
  const usual = 10 ** (-0.0075 * m * m - 0.19 * m + 2.1) * near(4) * near(2) * 1e6 * awake;
  const tail = usual * (activity.longer ?? 1);
  const coma = 10 ** (-0.0033 * m * m - 0.07 * m + 3.25) * near(2) * near(1) * 1e3 * awake;
  return {
    distance: au,
    magnitude: m,
    awake,
    gasTail: activity.gasTail ? tail * within(au, activity.gasTailWithin) : 0,
    dustTail: activity.dustTail ? tail : 0,
    coma,
    water: 10 ** (30.675 - 0.2453 * m) * WATER_MOLECULE_KG * awake,
  };
}

/** Share of the Sun's pull that sunlight takes away from a grain one thousandth of a mm in radius. */
const BETA_OF_MICRON = 0.577;
/** Speed at which the gas throws out such a grain at 1 au, km/s (Agarwal et al. 2023, table 1). */
const SPEED_OF_MICRON = 0.3;

/** Radius of a grain as heavy as water, thousandths of a mm (Agarwal et al. 2023, equation 15). */
export const grainRadius = (beta: number): number => BETA_OF_MICRON / beta;

/** From grains of a tenth of a mm to those half a thousandth of a mm in radius. */
export const BETAS = { smallest: 0.006, largest: 1.15 };

/** Where the dust is that left the nucleus at some time. */
export interface DustPlace {
  /** From the nucleus, km. */
  offset: Vec3;
  /** How far the grains have spread out around that place, km. */
  spread: number;
  /** Distance of the comet from the Sun when they left, au. */
  leftAt: number;
}

/**
 * Follows grains of dust that left the nucleus together, `days` ago.
 * @param comet relative to the Sun
 */
export function dustPlaces(
  comet: Readonly<StateVector>,
  days: number,
  betas: readonly number[],
): DustPlace[] {
  const seconds = days * SECONDS_PER_DAY;
  const left = coast(comet, GM_SUN, -seconds);
  const leftAt = length(left.position) / AU_KM;
  return betas.map((beta) => {
    const grain = coast(left, GM_SUN * (1 - beta), seconds);
    const speed = (SPEED_OF_MICRON * Math.sqrt(beta / BETA_OF_MICRON)) / leftAt;
    return {
      offset: sub([0, 0, 0], grain.position, comet.position),
      spread: speed * seconds,
      leftAt,
    };
  });
}

/** Days until sunlight has pushed the smallest grains out to the end of a tail. */
export function dustAge(tail: number, au: number): number {
  const push = (BETAS.largest * GM_SUN) / (au * AU_KM) ** 2;
  return Math.sqrt((2 * tail) / push) / SECONDS_PER_DAY;
}

/** Mean speed of the solar wind in the study of 1600 gas tails by Brandt & Heise 1970, km/s. */
export const WIND_SPEED = 450;

/** Average direction of the measured wind over two days, as two small angles. */
function swayAt(tdb: number): [along: number, north: number] {
  let along = 0;
  let north = 0;
  const samples = 9;
  for (let i = 0; i < samples; i++) {
    const wind = windAtEarth(tdb + (i / (samples - 1) - 0.5) * 2);
    along += wind.longitude / samples;
    north += wind.latitude / samples;
  }
  return [along, north];
}

/**
 * Where the gas is that the wind picked up `days` ago, from the nucleus, km. The wind itself blows
 * straight away from the Sun.
 * @param sway share of the changes in the direction of the wind, as it was measured at the Earth
 */
export function gasPlace(comet: Readonly<StateVector>, tdb: number, days: number, sway = 0): Vec3 {
  const seconds = days * SECONDS_PER_DAY;
  const left = coast(comet, GM_SUN, -seconds);
  const outward = normalize([0, 0, 0], left.position);
  const place = addScaled([0, 0, 0], left.position, outward, WIND_SPEED * seconds);
  sub(place, place, comet.position);
  if (sway > 0) {
    const normal = normalize([0, 0, 0], cross([0, 0, 0], left.position, left.velocity));
    const back = cross([0, 0, 0], outward, normal);
    const [along, north] = swayAt(tdb - days);
    addScaled(place, place, back, sway * along * WIND_SPEED * seconds);
    addScaled(place, place, normal, sway * north * WIND_SPEED * seconds);
  }
  return place;
}

/** Angle between a tail and the direction straight away from the Sun, radians. */
export function lagAngle({ position }: Readonly<StateVector>, tail: Readonly<Vec3>): number {
  const cosine = dot(position, tail) / (length(position) * length(tail));
  return Math.acos(Math.min(1, Math.max(-1, cosine)));
}

/** How much of the dust is still in the fan in front of the comet: 1 at first, and later 0. */
export const fanShare = ({ fan }: CometActivity, tdb: number): number =>
  fan ? Math.min(1, Math.max(0, (fan.gone - tdb) / (fan.gone - fan.until))) : 0;

/** How far grains get that left straight towards the Sun, until sunlight has stopped them, km. */
export const fanReach = ({ speed, beta }: DustFan, au: number): number =>
  (speed * (au * AU_KM)) ** 2 / (2 * beta * GM_SUN);

/** The passage by the Sun that is closest in time. */
export function nearestPerihelion({ perihelia }: CometActivity, tdb: number): number {
  return perihelia.reduce((a, b) => (Math.abs(b - tdb) < Math.abs(a - tdb) ? b : a));
}
