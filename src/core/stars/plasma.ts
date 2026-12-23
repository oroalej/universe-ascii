import { type LifeId, ramp, type StarLife, type StarState } from '@/core/stars/starLife.ts';
import { sunLife, TODAY } from '@/core/stars/sunLife.ts';

/**
 * Plasma above the surface of a star. Stars like the Sun hold hot plasma in magnetic loops, cool giants let
 * go of it as a slow wind, and very hot stars blow it off with their light.
 */
export interface Plasma {
  /** How much of a hot corona there is, held by magnetic loops, 0 to 1. */
  corona: number;
  /** How often and how strongly it bursts, compared with the Sun today. Follows the X-rays and ultraviolet light. */
  activity: number;
  /** How much of a slow, cool wind there is, and of a fast one that is driven by light, 0 to 1. */
  slow: number;
  fast: number;
  /** Lowest and highest speed of the wind, km/s. Null when it is not known, or when there is none. */
  speed: readonly [number, number] | null;
  /** Share of the surface that dark spots cover, 0 to 1. */
  spots: number;
}

const NONE: Plasma = { corona: 0, activity: 0, slow: 0, fast: 0, speed: null, spots: 0 };

/** Speed needed to get away from the Sun, km/s, from its nominal G M and radius (IAU 2015 Resolution B3). */
const SOLAR_ESCAPE = 617.7;
/** Kelvin over which a star gets too hot for convection to stir its surface, and light takes over the wind. */
const HOT = [8000, 10_000];
/**
 * Speeds of escape, km/s, over which a steady corona appears. In the models of Suzuki 2007, ApJ 659, 1592, it is
 * lost at about 300 km/s.
 */
const HOLDS = [250, 350];

const escapeSpeed = ({ mass, radius }: StarState): number =>
  SOLAR_ESCAPE * Math.sqrt(mass / radius);

/** Part of the gravity that light takes away, for gas with the hydrogen of the Sun: 2.6e-5 times light over mass. */
const lifted = ({ light, mass }: StarState): number => Math.min(0.9, (2.6e-5 * light) / mass);

const GYR = 1e9;
/** How light between 0.1 and 120 nm falls with age: Ribas et al. 2005, ApJ 622, 680, equation 1. */
const CALMS = -1.23;
/** The youngest star in that law, years. Before that the light does not grow any more. */
const YOUNGEST = 0.1 * GYR;
const atMost = (YOUNGEST / sunLife.sinceBirth(TODAY)) ** CALMS;
/**
 * Years for which a star of a tenth of the Sun's mass stays as active as it can be: Pass et al. 2025,
 * arXiv 2504.01182. That it then calms down by the law above is an assumption.
 */
const DWARF_STAYS = 4.4 * GYR;

const activityOf: Readonly<Record<LifeId, (age: number) => number>> = {
  sun: (age) => Math.min(atMost, (sunLife.sinceBirth(age) / sunLife.sinceBirth(TODAY)) ** CALMS),
  'red-dwarf': (age) => atMost * Math.max(1, age / DWARF_STAYS) ** CALMS,
  heavy: () => 0,
  heaviest: () => 0,
};

/**
 * Winds of the bare cores of giants: warmth of the surface in K, and speed in km/s. Krtička, Kubát & Krtičková
 * 2020, A&A 635, A173, table 2. On the way down as a white dwarf, below 105,000 K, there is no wind.
 */
const BARE_CORES = [
  [10_000, 130],
  [15_311, 90],
  [18_967, 230],
  [23_442, 270],
  [29_040, 540],
  [35_975, 590],
  [44_463, 760],
  [55_081, 1150],
  [67_920, 1550],
  [83_176, 2630],
  [99_083, 2530],
];

function coreWind(kelvin: number): number {
  const next = BARE_CORES.findIndex(([at]) => at > kelvin);
  if (next === 0) return BARE_CORES[0][1];
  if (next === -1) return BARE_CORES[BARE_CORES.length - 1][1];
  const [[from, slow], [to, fast]] = [BARE_CORES[next - 1], BARE_CORES[next]];
  return slow + ((kelvin - from) / (to - from)) * (fast - slow);
}

/** From here on a bare core only cools. */
const embers = (life: StarLife): number =>
  life.id === 'sun' || life.id === 'red-dwarf'
    ? life.whole.reduce((best, state) => (state.temperature > best.temperature ? state : best)).age
    : (life.collapse ?? Infinity);
const embersOf = new Map<LifeId, number>();

/** A bare core that has lost its hydrogen, from this warmth on, K, and the wind of such stars: Gräfener et al. 2017, A&A 608, A34. */
const WOLF_RAYET = { from: 1e5, speed: [1800, 1800] } as const;

function fastWind(life: StarLife, state: StarState): readonly [number, number] {
  const { temperature } = state;
  if (life.id === 'sun') {
    const speed = coreWind(temperature);
    return [speed, speed];
  }
  if (temperature > WOLF_RAYET.from) return WOLF_RAYET.speed;
  // Vink et al. 2001, A&A 369, 574: it jumps at 21,000 K.
  const ratio = temperature > 21_000 ? 2.65 : 1.4;
  const speed = ratio * escapeSpeed(state) * Math.sqrt(1 - lifted(state));
  return [speed, speed];
}

/** Of the wind of a red giant as heavy as the Sun, km/s: Suzuki 2007. */
const GIANT_SPEED = [10, 100] as const;
/** Usual for red supergiants, km/s: Georgy et al. 2013, A&A 559, A69. */
const SUPERGIANT_SPEED = [25, 25] as const;
/** Solar wind today, from its slow and its fast streams: Vidotto 2021, Living Reviews in Solar Physics 18, 3. */
const SOLAR_SPEED = [400, 800] as const;

/**
 * Spots cover about 0.2% of the Sun in busy years. On the coolest stars of the Pleiades, 125 million years old, it is up to
 * half: Fang et al. 2016, MNRAS 463, 2494. In between, a power of the activity joins the two.
 */
const SPOTS_TODAY = 0.002;
const MOST_SPOTS = 0.45;
const SPOTS_GROW = Math.log(MOST_SPOTS / SPOTS_TODAY) / Math.log(atMost);

export function plasmaAt(life: StarLife, age: number): Plasma {
  if (life.kindAt(age) !== 'star') return NONE;
  let ends = embersOf.get(life.id);
  if (ends === undefined) embersOf.set(life.id, (ends = embers(life)));
  if (age > ends) return NONE;
  const state = life.stateAt(age);
  const hot = ramp(state.temperature, HOT[0], HOT[1]);
  const held = ramp(escapeSpeed(state), HOLDS[0], HOLDS[1]);
  const activity = activityOf[life.id](age);
  const corona = activity > 0 ? (1 - hot) * held : 0;
  const slow = (1 - hot) * (1 - held);
  const speed =
    hot > 0.5
      ? fastWind(life, state)
      : slow > 0.5
        ? life.collapse
          ? SUPERGIANT_SPEED
          : GIANT_SPEED
        : // Nobody has measured the wind of a Sun of another age.
          life.id === 'sun' && Math.abs(age - TODAY) < 0.5 * GYR
          ? SOLAR_SPEED
          : null;
  const covered = Math.min(MOST_SPOTS, SPOTS_TODAY * activity ** SPOTS_GROW);
  const spots = corona * covered;
  return { corona, activity: corona > 0 ? activity : 0, slow, fast: hot, speed, spots };
}

/** Years in which a young neutron star still lights up the wreckage around it: an estimate. */
const PULSAR_FADES = [10_000, 40_000];

/** The glow of the plasma that a pulsar blows into the wreckage, 0 to 1. */
export function pulsarGlow(life: StarLife, age: number): number {
  if (life.kindAt(age) !== 'neutron-star') return 0;
  return 1 - ramp(age - life.collapse!, PULSAR_FADES[0], PULSAR_FADES[1]);
}
