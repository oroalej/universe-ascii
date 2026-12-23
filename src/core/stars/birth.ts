import { AU_KM } from '@/core/constants.ts';
import { type GasShell, type Nursery, ramp, SECONDS_PER_YEAR } from '@/core/stars/starLife.ts';

/**
 * How stars are born: a cloud falls in, a star grows in its middle inside a disc, and throws part of the gas back out in two
 * jets. tools/life/README.md says where the numbers come from.
 */

const PARSEC_KM = 3.0857e13;
const MYR = 1e6;

/** Years before its birth at which the cloud around the Sun begins to fall in: see tools/life/build_life.py. */
export const CLOUD_FALLS = 100_000;
/** Until the star has most of its mass, and until it has left its cloud, years after birth: Evans et al. 2009. */
export const HALF_GROWN = 0.16 * MYR;
export const OUT_OF_CLOUD = 0.7 * MYR;
/** When the gas of the disc around the Sun was gone, years: Wang et al. 2017, Science 355, 623. */
export const DISC_GONE = 3.8 * MYR;
/** Years for which a heavy star grows inside its cloud: Motte, Bontemps & Louvet 2018, ARA&A 56, 41. */
export const HEAVY_GROWS = 3e5;

/** The dark cloud Barnard 68, about ready to fall in, is 12,500 au wide: Alves, Lada & Lada 2001, Nature 409, 159. */
const CLOUD = (12_500 / 2) * AU_KM;
/** The cloud around one heavy star is about 0.02 parsecs wide: Motte et al. 2018. */
const HEAVY_CLOUD = 0.01 * PARSEC_KM;
/** Usual size of such discs, as around HL Tauri: ALMA Partnership 2015, ApJL 808, L3. */
const DISC = 100 * AU_KM;
/** Jets get longer than a parsec, at some 100 km/s and more: Frank et al. 2014, Protostars and Planets VI. */
const JET_SPEED = 100;
const LONGEST_JET = PARSEC_KM;

/** @param born how far the disc has come, years since the birth of the star */
const jetLength = (born: number): number =>
  Math.min(LONGEST_JET, Math.max(0, born) * SECONDS_PER_YEAR * JET_SPEED);

/** The birth of a star like the Sun. Null once nothing is left of it. */
export function sunNursery(born: number): Nursery | null {
  if (born > DISC_GONE) return null;
  const fallen = ramp(born, -CLOUD_FALLS, 0);
  return {
    cloud: {
      radius: CLOUD,
      strength: 1 - ramp(born, 0.02 * MYR, OUT_OF_CLOUD),
      packed: fallen ** 3,
    },
    disc: {
      radius: DISC * (0.1 + 0.9 * ramp(born, 0, HALF_GROWN)),
      strength: ramp(born, 0, 0.03 * MYR) * (1 - ramp(born, 0.8 * DISC_GONE, DISC_GONE)) ** 2,
      // The rings of HL Tauri were there before it was a million years old.
      gaps: ramp(born, HALF_GROWN, OUT_OF_CLOUD),
    },
    jets: {
      length: jetLength(born),
      // A tenth of what falls in goes out again, and less and less falls in.
      strength:
        ramp(born, 0, 2000) *
        (1 - 0.75 * ramp(born, HALF_GROWN, 2 * MYR) - 0.25 * ramp(born, 2 * MYR, 3.5 * MYR)),
    },
    streams: ramp(born, 0.3 * MYR, OUT_OF_CLOUD) * (1 - ramp(born, 0.8 * DISC_GONE, DISC_GONE)),
  };
}

/** Years in which the disc around a small star goes. Nobody knows this well: an estimate. */
const SMALL_DISC = [5 * MYR, 10 * MYR];

/** Around a red dwarf that has just left its cloud. */
export function dwarfNursery(born: number): Nursery | null {
  const left = 1 - ramp(born, SMALL_DISC[0], SMALL_DISC[1]);
  if (left === 0) return null;
  return {
    cloud: { radius: CLOUD, strength: 0, packed: 1 },
    // Smaller than around the Sun: an estimate too.
    disc: { radius: 0.4 * DISC, strength: left, gaps: ramp(born, 0.5 * MYR, 2 * MYR) },
    jets: { length: LONGEST_JET / 4, strength: 0.4 * (1 - ramp(born, MYR, 3 * MYR)) },
    streams: left,
  };
}

/** Around a star that ends up with many times the mass of the Sun. */
export function heavyNursery(born: number): Nursery | null {
  if (born > 1.15 * HEAVY_GROWS) return null;
  const share = born / HEAVY_GROWS;
  return {
    cloud: {
      radius: HEAVY_CLOUD,
      strength: 1 - ramp(share, 0.8, 1.1),
      packed: ramp(share, 0, 0.3),
    },
    disc: {
      radius: 5 * DISC,
      strength: ramp(share, 0.05, 0.3) * (1 - ramp(share, 0.92, 1.15)),
      gaps: 0,
    },
    jets: { length: jetLength(born), strength: ramp(share, 0.02, 0.1) * (1 - ramp(share, 0.8, 1)) },
    streams: 0,
  };
}

/**
 * The bubble around the hot star of RCW 120: 4.5 parsecs wide after 150,000 years (Luisi et al. 2021, Science Advances 7,
 * eabe9511). A steady wind makes such a bubble grow with time to the power of 0.6 (Weaver et al. 1977, ApJ 218, 377).
 */
export const BUBBLE_AGE = 0.15 * MYR;
const BUBBLE = { radius: 2.25 * PARSEC_KM, power: 0.6 };
/** Years over which the cloud around it is gone. Such glowing gas is seen for 0.1 to 1 million years: Motte et al. 2018. */
const BUBBLE_FADES = [0.4 * MYR, MYR];

/** Gas that a hot star lights up and pushes away from where it was born. */
export function bubble(years: number): GasShell | null {
  const strength = ramp(years, 0, 8000) * (1 - ramp(years, BUBBLE_FADES[0], BUBBLE_FADES[1]));
  if (strength <= 0) return null;
  return {
    kind: 'bubble',
    radius: BUBBLE.radius * (years / BUBBLE_AGE) ** BUBBLE.power,
    strength,
    glow: 1,
  };
}

/** Around a young star as bright as the Sun, dust evaporates at 1,500 K, near 0.1 au: Dullemond & Monnier 2010, ARA&A 48, 205. */
const DUST_EVAPORATES = 0.1 * AU_KM;
/** Water froze from about 2.7 au on, as asteroids show: Lecar et al. 2006, ApJ 640, 1115. */
const WATER_FREEZES = 2.7 * AU_KM;

/**
 * Where dust begins in the disc around a young star, and where ice does, km. Light thins out with the square of the
 * distance.
 * @param light of the star, compared with the Sun today
 */
export const discEdges = (light: number) => ({
  dust: DUST_EVAPORATES * Math.sqrt(light),
  ice: WATER_FREEZES * Math.sqrt(light),
});
