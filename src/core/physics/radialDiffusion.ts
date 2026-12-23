import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';

/**
 * Electrons of the outer belt, moved in and out by the storms that were measured. Shprits et al. 2005,
 * Ann. Geophys. 23, 1467: the electrons come from the edge at 7 Earth radii, waves of the magnetic field
 * shake them inwards, faster in storms, and other waves throw them into the air all the time.
 */

/** Distance from the magnetic axis at the equator, Earth radii. The electrons come in at the outer end. */
const INNER = 1;
const OUTER = 7;
const CELLS = 120;
const STEP = (OUTER - INNER) / CELLS;
/** Days of one step: as long as a value of Kp counts. */
export const PERIOD = 1 / 8;
/** Steps after which nothing is left of a wrong start: 60 days. */
const SPIN_UP = 60 / PERIOD;

/** How fast electrons are shaken in and out, per day. Brautigam & Albert 2000, JGR 105, 291. */
const diffusion = (kp: number, l: number): number => 10 ** (0.506 * kp - 9.325) * l ** 10;

/** Edge of the thin, cold gas that turns with the Earth. Carpenter & Anderson 1992, JGR 97, 1097. */
export const plasmapause = (highestKp: number): number => 5.6 - 0.46 * highestKp;

/** Days in which most electrons are thrown out: slowly inside that edge, and faster in storms outside. */
const lifetime = (kp: number, inside: boolean): number => (inside ? 10 : 3 / Math.max(kp, 0.5));

/** Kp at a date. */
export type Activity = (tdb: number) => number;

/** Where electrons are, as a share of how densely they fill the edge, from `INNER` to `OUTER`. */
export class ElectronBelt {
  private readonly shares = new Float64Array(CELLS + 1);
  private readonly before = new Float64Array(CELLS + 1);
  private period = Number.NaN;

  constructor(private readonly activity: Activity) {}

  /** Brings the belt to a date. After a jump it takes a run-up of 60 days, in about a hundredth of a second. */
  moveTo(tdb: number): void {
    const wanted = Math.floor(tdb / PERIOD);
    const ahead = wanted - this.period;
    if (ahead === 0) return;
    if (!(ahead > 0 && ahead < SPIN_UP)) {
      this.period = wanted - SPIN_UP;
      this.shares.forEach((_, i) => (this.shares[i] = (i / CELLS) ** 4));
    }
    while (this.period < wanted) this.advance(++this.period);
  }

  /** The share at a distance and a date within the period of the last call of `moveTo`. */
  at(l: number, tdb: number): number {
    const place = Math.min(CELLS, Math.max(0, (l - INNER) / STEP));
    const i = Math.min(CELLS - 1, Math.floor(place));
    const part = place - i;
    const read = (from: Float64Array) => from[i] + (from[i + 1] - from[i]) * part;
    const late = Math.min(1, Math.max(0, tdb / PERIOD - this.period));
    return read(this.before) + (read(this.shares) - read(this.before)) * late;
  }

  /** One step, worked out from where it ends, which stays calm at any speed. */
  private advance(period: number): void {
    const { shares, before, activity } = this;
    before.set(shares);
    const tdb = period * PERIOD;
    // The formulas were fitted to Kp from 1 to 6.
    const kp = Math.min(6, Math.max(1, activity(tdb)));
    let highest = 0;
    for (let i = 0; i < 1 / PERIOD; i++) highest = Math.max(highest, activity(tdb - i * PERIOD));
    const edge = plasmapause(highest);
    const flow = (l: number) => (diffusion(kp, l) / l ** 2) * (PERIOD / STEP ** 2);
    const [upper, right] = [new Float64Array(CELLS + 1), new Float64Array(CELLS + 1)];
    for (let i = 1; i < CELLS; i++) {
      const l = INNER + i * STEP;
      const [low, high] = [l * l * flow(l - STEP / 2), l * l * flow(l + STEP / 2)];
      const middle = 1 + low + high + PERIOD / lifetime(kp, l < edge);
      const scale = 1 / (middle - low * upper[i - 1]);
      upper[i] = high * scale;
      right[i] = (before[i] + low * right[i - 1]) * scale;
    }
    shares[CELLS] = 1;
    for (let i = CELLS - 1; i > 0; i--) shares[i] = right[i] + upper[i] * shares[i + 1];
    shares[0] = 0;
  }
}

const REST_MEV = 0.511;
const momentum2 = (energy: number): number => energy * (energy + 2 * REST_MEV);
/** Energies of the electrons at the edge, per cm2, sr, keV and s: the fit in the same paper. */
const atEdge = (energy: number): number => 8222.6 * Math.exp(-7.068 * energy);

/**
 * Electrons of an energy in MeV at a distance, per cm2, sr, keV and s, from the share that got there.
 * Electrons gain energy on the way in, because the field gets stronger.
 */
export function fluxAt(l: number, share: number, energy = 1): number {
  const outside2 = momentum2(energy) * (l / OUTER) ** 3;
  const outside = Math.sqrt(outside2 + REST_MEV ** 2) - REST_MEV;
  return atEdge(outside) * (OUTER / l) ** 3 * share;
}

/** Days of one cycle of the Sun, for dates that have no measured Kp. */
export const CYCLE = 11 * DAYS_PER_JULIAN_YEAR;
