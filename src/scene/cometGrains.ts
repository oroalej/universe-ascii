import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { cross, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import type { ActiveComet } from '@/app/comets.ts';
import { SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import {
  BETAS,
  dustAge,
  type DustFan,
  dustPlaces,
  fanReach,
  gasPlace,
  WIND_SPEED,
} from '@/core/physics/cometTails.ts';
import { ONE, spread, THREE, TWO } from '@/scene/grains.ts';

/** Soft dots that make up a tail, from the nucleus on ecliptic axes, km. */
export interface TailGrains {
  readonly count: number;
  readonly position: Float32Array;
  /** Radius of the dot, km. */
  readonly size: Float32Array;
  readonly light: Float32Array;
}

export const createTailGrains = (count: number): TailGrains => ({
  count,
  position: new Float32Array(count * 3),
  size: new Float32Array(count),
  light: new Float32Array(count),
});

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The dust is worked out on a grid of ages and sizes of grain, and filled in between. */
const AGES = 20;
const SIZES = 9;
/** Grains bunch up near the nucleus, where the tail changes most. */
const AGE_POWER = 1.6;
/** Beyond the end of the tail in time, so that heavier grains get there too. */
const OLDEST = 1.4;
/** Outbursts in the life of the tail. */
const BANDS = 16;
const [least, most] = [Math.sqrt(BETAS.smallest), Math.sqrt(BETAS.largest)];
/** The light of grains in a tail is spread evenly over this scale: n(a) ~ a^-3.5, times a^2. */
const betas = Array.from({ length: SIZES }, (_, i) => mix(least, most, i / (SIZES - 1)) ** 2);
/** x, y, z, spread and distance from the Sun at the start. */
const FIELDS = 5;
const grid = new Float64Array(AGES * SIZES * FIELDS);

const fade = (share: number): number => Math.max(0, 1 - share) ** 0.9;

/**
 * Fills in the dust that left the nucleus in the last weeks. Faint bands show that it did not come out
 * evenly. When it did so is invented.
 */
export function fillDust(grains: TailGrains, { orbit, now }: ActiveComet, tdb: number): void {
  const { count, position, size, light } = grains;
  const tail = now.dustTail;
  const oldest = OLDEST * dustAge(tail, now.distance);
  for (let i = 0; i < AGES; i++) {
    const places = dustPlaces(orbit, oldest * (i / (AGES - 1)) ** AGE_POWER, betas);
    places.forEach(({ offset, spread: width, leftAt }, j) => {
      const at = (i * SIZES + j) * FIELDS;
      const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, offset);
      grid.set([...place, width, leftAt], at);
    });
  }
  const value = [0, 0, 0, 0, 0];
  for (let index = 0; index < count; index++) {
    // Evenly spread, without the clumps of random numbers (Roberts 2018, the R2 sequence).
    const age = (index * 0.7548776662) % 1;
    const row = Math.min(AGES - 2, Math.floor(age * (AGES - 1)));
    const column = ((index * 0.569840291) % 1) * (SIZES - 1);
    const left = Math.min(SIZES - 2, Math.floor(column));
    const [down, across] = [age * (AGES - 1) - row, column - left];
    const at = (row * SIZES + left) * FIELDS;
    for (let k = 0; k < FIELDS; k++) {
      const above = mix(grid[at + k], grid[at + FIELDS + k], across);
      const next = at + SIZES * FIELDS + k;
      value[k] = mix(above, mix(grid[next], grid[next + FIELDS], across), down);
    }
    const [x, y, z, width, leftAt] = value;
    // Thrown out to all sides.
    const height = 2 * spread(index, THREE) - 1;
    const turn = index * 2.39996;
    const ring = Math.sqrt(1 - height * height) * width * 0.8;
    position[index * 3] = x + ring * Math.cos(turn);
    position[index * 3 + 1] = y + ring * Math.sin(turn);
    position[index * 3 + 2] = z + height * width * 0.8;
    // Less dust came out while the comet was further away.
    const released = Math.min(1.5, (now.distance / leftAt) ** 3);
    const share = Math.hypot(x, y, z) / tail;
    size[index] = tail * (0.012 + 0.02 * share) + 0.45 * width;
    const leftOn = tdb - oldest * age ** AGE_POWER;
    const bands = 0.35 + 1.3 * noise((leftOn * BANDS) / oldest, 7);
    // The far end is lifted, or the head would be all that is bright enough to see.
    const lift = 0.02 + 1.3 * Math.sqrt(Math.min(1, share));
    light[index] = (age ** (AGE_POWER - 1) * released * fade(share) * bands * lift) / count;
  }
}

/** Speed to the sides, as a share of the speed towards the Sun: 7.5 and 50 m/s for the same grains (Jewitt et al. 2025). */
const ASIDE = 7.5 / 50;
/** How long grains are followed, in times until sunlight has stopped them. */
const FAN_AGE = 1.9;

/** Fills in the grains that left towards the Sun, and that its light turns around. */
export function fillFan(grains: TailGrains, { orbit, now }: ActiveComet, fan: DustFan): void {
  const { count, position, size, light } = grains;
  const reach = fanReach(fan, now.distance);
  const sunward = apply([0, 0, 0], ICRF_TO_ECLIPTIC, orbit.position);
  normalize(sunward, scale(sunward, sunward, -1));
  const side = normalize([0, 0, 0], cross([0, 0, 0], sunward, [0.3, 0.2, 0.93]));
  const up = cross([0, 0, 0], sunward, side);
  for (let index = 0; index < count; index++) {
    const age = FAN_AGE * spread(index, ONE);
    const turn = index * 2.39996;
    const swift = 0.35 + 0.65 * spread(index, THREE);
    // Evenly spread over a round cut. Seen from the side, the typical (rms) speed is then ASIDE.
    const aside = 2 * ASIDE * Math.sqrt(spread(index, TWO));
    // In units of the reach: the way out at an even speed, less the way that sunlight pushes it back.
    const out = reach * (2 * swift * age - age * age);
    const off = reach * 2 * aside * age;
    const [a, b] = [Math.cos(turn) * off, Math.sin(turn) * off];
    for (let k = 0; k < 3; k++) {
      position[index * 3 + k] = sunward[k] * out + side[k] * a + up[k] * b;
    }
    size[index] = reach * (0.05 + 0.1 * age);
    light[index] = Math.exp(-0.6 * age) / count;
  }
}

const STEPS = 18;
const STRANDS = 9;
const line = new Float64Array(STEPS * 3);

/** Smooth random numbers from 0 to 1 along one axis. */
function noise(x: number, seed: number): number {
  const hash = (n: number) => {
    const value = Math.sin(n * 127.1 + seed * 311.7) * 43_758.5453;
    return value - Math.floor(value);
  };
  const whole = Math.floor(x);
  const part = x - whole;
  return mix(hash(whole), hash(whole + 1), part * part * (3 - 2 * part));
}

/**
 * Fills in the gas that the wind carries away. The strands and knots in it are invented. They move
 * out with the gas.
 * @param calm 1 for a steady wind, 0 for one that turns and gusts; a fast clock would make it flicker
 */
export function fillGas(
  grains: TailGrains,
  { orbit, now }: ActiveComet,
  tdb: number,
  calm: number,
): void {
  const { count, position, size, light } = grains;
  const tail = now.gasTail;
  const days = tail / WIND_SPEED / SECONDS_PER_DAY;
  for (let i = 0; i < STEPS; i++) {
    const place = gasPlace(orbit, tdb, (days * i) / (STEPS - 1), 1 - calm);
    line.set(apply(place, ICRF_TO_ECLIPTIC, place), i * 3);
  }
  const end: Vec3 = [line[STEPS * 3 - 3], line[STEPS * 3 - 2], line[STEPS * 3 - 1]];
  const along = normalize([0, 0, 0], end);
  const side = normalize([0, 0, 0], cross([0, 0, 0], along, [0.3, 0.2, 0.93]));
  const up = cross([0, 0, 0], along, side);
  const gusts = 1 - calm;
  for (let index = 0; index < count; index++) {
    const share = spread(index, ONE) ** 1.35;
    const at = Math.min(STEPS - 2, Math.floor(share * (STEPS - 1)));
    const part = share * (STEPS - 1) - at;
    const strand = index % STRANDS;
    // When this gas left the head decides how it looks.
    const leftAt = tdb - days * share;
    const width = 0.05 * now.coma + tail * (0.004 + 0.075 * share ** 0.85);
    const turn = (strand / STRANDS) * TAU + 0.8 * gusts * (noise(leftAt * 1.3, strand) - 0.5);
    const off = width * (0.2 + 0.8 * ((strand * 0.618) % 1)) + width * 0.12 * spread(index, TWO);
    const [a, b] = [Math.cos(turn) * off, Math.sin(turn) * off];
    for (let k = 0; k < 3; k++) {
      const middle = mix(line[at * 3 + k], line[at * 3 + 3 + k], part);
      position[index * 3 + k] = middle + side[k] * a + up[k] * b;
    }
    size[index] = 0.004 * tail + 0.13 * width;
    const knots = mix(1, 0.35 + 1.3 * noise(leftAt * 3.1, strand + 20), 0.3 + 0.7 * gusts);
    const bright = 0.4 + 1.2 * ((strand * 0.381966 + 0.2) % 1);
    // All strands meet at the head, which would get too bright.
    const lift = Math.min(1, 0.08 + 5 * share);
    light[index] = (lift * Math.exp(-0.9 * share) * fade(share) * knots * bright) / count;
  }
}

/** Where the names of the tails go, from the nucleus on ecliptic axes, km. */
export function tailPlaces({ orbit, now }: ActiveComet, tdb: number) {
  const gas = now.gasTail
    ? gasPlace(orbit, tdb, (0.62 * now.gasTail) / WIND_SPEED / SECONDS_PER_DAY)
    : null;
  const dust = now.dustTail
    ? dustPlaces(orbit, 0.85 * dustAge(now.dustTail, now.distance), [0.75 * BETAS.largest])[0]
        .offset
    : null;
  const turned = (place: Vec3 | null) => place && apply(place, ICRF_TO_ECLIPTIC, place);
  return { gas: turned(gas), dust: turned(dust) };
}
