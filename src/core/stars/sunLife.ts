import record from '@/core/stars/sunLife.json';

/**
 * The life of the Sun, from its first million years to a cold white dwarf. tools/life builds the numbers and
 * says where each comes from. Ages count from the start of steady hydrogen burning, in years.
 */

/** Nominal effective temperature of the Sun: IAU 2015 Resolution B3. */
const SOLAR_TEMPERATURE = 5772;

type Row = [age: number, light: number, radius: number, mass: number];
const track = record.track as Row[];

export const { today: TODAY, tip: TIP, dwarf: DWARF, bare: BARE } = record;
const FIRST_AGE = track[0][0];
export const LAST_AGE = track[track.length - 1][0];

export interface SunState {
  age: number;
  /** Compared with today. */
  light: number;
  radius: number;
  mass: number;
  /** Kelvin. */
  temperature: number;
}

const between = (from: number, to: number, share: number): number => from * (to / from) ** share;

/** Size, light and mass at an age. Outside the record it is the first or the last entry. */
export function sunAt(age: number): SunState {
  const wanted = Math.min(LAST_AGE, Math.max(FIRST_AGE, age));
  let low = 0;
  let high = track.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (track[middle][0] <= wanted) low = middle;
    else high = middle;
  }
  const [from, to] = [track[low], track[high]];
  // A white dwarf cools ever more slowly, by a power of its own age.
  const share =
    from[0] > DWARF
      ? Math.log((wanted - DWARF) / (from[0] - DWARF)) /
        Math.log((to[0] - DWARF) / (from[0] - DWARF))
      : (wanted - from[0]) / (to[0] - from[0]);
  const light = between(from[1], to[1], share);
  const radius = between(from[2], to[2], share);
  return {
    age: wanted,
    light,
    radius,
    mass: between(from[3], to[3], share),
    temperature: SOLAR_TEMPERATURE * (light / radius ** 2) ** 0.25,
  };
}

/** Years since the Sun was born: its first 50 million years come before hydrogen burns steadily. */
export const sinceBirth = (age: number): number =>
  Math.max(age, Math.min(age - record.birth, -record.birth));

/** The whole record, for drawing it as a line. */
export const wholeLife: readonly SunState[] = track.map(([age]) => sunAt(age));

/**
 * When the planets end up in the Sun: Earth half a million years before the giant is largest, Venus 1.0 and
 * Mercury 3.8 million years before that (Schröder & Smith 2008, MNRAS 386, 155).
 */
const SWALLOWED: Readonly<Record<string, number>> = {
  mercury: TIP - 4.3e6,
  venus: TIP - 1.5e6,
  earth: TIP - 0.5e6,
};

export const swallowedAt = (planet: string): number => SWALLOWED[planet] ?? Infinity;

/**
 * How much wider orbits are than today. A star that loses mass slowly lets go of its planets: distance times
 * mass stays the same.
 */
export const orbitGrowth = ({ mass }: SunState): number => 1 / mass;

/** Sunlight at the Earth, compared with today. Null once the Earth is gone. */
export const sunlightOnEarth = (state: SunState): number | null =>
  state.age < swallowedAt('earth') ? state.light / orbitGrowth(state) ** 2 : null;

/** Speed of the gas that leaves a dying star, km/s: the usual value in Gesicki et al. 2018. */
const SHELL_SPEED = 20;
const SECONDS_PER_YEAR = 365.25 * 86_400;
/** Years before the core shows in which most of the visible shell was thrown off. */
const SHELL_HEAD_START = 1000;
/** Years after that until ultraviolet light makes the gas glow: the same paper. */
export const SHELL_LIT = 5000;
/** Years over which the shell thins out until it cannot be seen. */
const SHELL_FADES = [25_000, 48_000];

export interface GasShell {
  /** km */
  radius: number;
  /** 0 to 1, for both. */
  strength: number;
  /** Whether the gas glows itself, rather than only scatters the light of the star. */
  glow: number;
}

const ramp = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/** The gas around the dying Sun, or null while there is none to see. */
export function gasShell(age: number): GasShell | null {
  const years = age - BARE;
  const strength =
    ramp(years, -SHELL_HEAD_START, 1500) * (1 - ramp(years, SHELL_FADES[0], SHELL_FADES[1]));
  if (strength <= 0) return null;
  return {
    radius: (years + SHELL_HEAD_START) * SECONDS_PER_YEAR * SHELL_SPEED,
    strength,
    glow: ramp(years, SHELL_LIT, 2.5 * SHELL_LIT),
  };
}

export type StageId =
  | 'young'
  | 'steady'
  | 'swelling'
  | 'giant'
  | 'helium'
  | 'second-giant'
  | 'pulses'
  | 'shell'
  | 'dwarf';

export interface Stage {
  id: StageId;
  name: string;
  /** Other words that find it. */
  also?: string;
  text: string;
  start: number;
  end: number;
  /** Real seconds that the story spends on it. */
  seconds: number;
  /**
   * Where most of it happens: early or late stages have their time stretched there. `floor` is the finest
   * step, years. Without this, time runs evenly.
   */
  dense?: { at: 'start' | 'end'; floor: number };
}

const STAGES: readonly Omit<Stage, 'start'>[] = [
  {
    id: 'young',
    name: 'Young Sun',
    also: 'birth protostar',
    text: 'One million years old, the Sun is still a loose ball of gas more than twice as wide as today. It shines only because it shrinks. That heats its core until hydrogen starts to burn.',
    end: record.steady,
    seconds: 7,
    dense: { at: 'start', floor: 2e6 },
  },
  {
    id: 'steady',
    name: 'Steady Sun',
    also: 'main sequence',
    text: 'The core turns hydrogen into helium and holds the Sun up for ten billion years. It gets brighter all the while, by about 1% every 110 million years. A billion years from now that is enough to dry out the oceans.',
    end: 10e9,
    seconds: 24,
  },
  {
    id: 'swelling',
    name: 'Core runs out',
    also: 'subgiant',
    text: 'The hydrogen in the core is used up. It goes on burning in a shell around the core, and the outside of the Sun swells and cools.',
    end: 11.6e9,
    seconds: 8,
  },
  {
    id: 'giant',
    name: 'Red giant',
    text: 'The shell burns faster and faster. The Sun grows to 256 times its size today and swallows Mercury, then Venus, and probably the Earth. It blows a third of its mass into space, so the other planets drift outwards.',
    end: TIP,
    seconds: 26,
    dense: { at: 'end', floor: 0.12e6 },
  },
  {
    id: 'helium',
    name: 'Helium burns',
    also: 'helium flash red clump horizontal branch',
    text: 'At 100 million degrees the core suddenly lights its helium. From outside nothing explodes: the Sun shrinks to 11 times its size today, and stays calm for some 130 million years.',
    end: record.secondClimb,
    seconds: 10,
    dense: { at: 'start', floor: 0.15e6 },
  },
  {
    id: 'second-giant',
    name: 'Giant again',
    also: 'asymptotic giant branch agb',
    text: 'The helium in the core is used up too. A core of carbon and oxygen is left, with two burning shells around it, and the Sun swells for the second time.',
    end: record.pulses,
    seconds: 8,
    dense: { at: 'end', floor: 0.6e6 },
  },
  {
    id: 'pulses',
    name: 'Last pulses',
    also: 'thermal pulses',
    text: 'The helium shell lights up in flashes, over a hundred thousand years apart. With every one the Sun throbs, and it loses the rest of its outer layers.',
    end: BARE,
    seconds: 10,
  },
  {
    id: 'shell',
    name: 'Shell of gas',
    also: 'planetary nebula',
    text: 'The outer layers drift away and lay the hot core bare. Its ultraviolet light may make the gas glow for some ten thousand years, as a faint planetary nebula. The Sun is barely heavy enough for one.',
    end: DWARF,
    seconds: 15,
  },
  {
    id: 'dwarf',
    name: 'White dwarf',
    text: 'What is left is half of the Sun’s mass in a ball half again as wide as the Earth. Nothing burns any more. It cools, first from blue to white, then over billions of years to a dim orange.',
    end: LAST_AGE,
    seconds: 22,
    dense: { at: 'start', floor: 30_000 },
  },
];

export const stages: readonly Stage[] = STAGES.map((stage, i) => ({
  ...stage,
  start: i === 0 ? FIRST_AGE : STAGES[i - 1].end,
}));

/** Real seconds from the start of the story to each stage. */
export const stageStarts: readonly number[] = stages.map((_, i) =>
  stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
);
/** How long the whole story takes at the usual pace. */
export const STORY_SECONDS = stages.reduce((sum, { seconds }) => sum + seconds, 0);

const indexAt = (values: readonly number[], value: number): number => {
  const next = values.findIndex((start) => start > value);
  return next === -1 ? values.length - 1 : Math.max(0, next - 1);
};
const ageStarts = stages.map(({ start }) => start);

export const stageAt = (age: number): Stage => stages[indexAt(ageStarts, age)];

/** The age that the story has reached after some seconds. Time slows down where a lot happens. */
export function ageAt(seconds: number): number {
  const at = indexAt(stageStarts, seconds);
  const { start, end, seconds: length, dense } = stages[at];
  const share = Math.min(1, Math.max(0, (seconds - stageStarts[at]) / length));
  if (!dense) return start + share * (end - start);
  const spread = (part: number) => dense.floor * ((1 + (end - start) / dense.floor) ** part - 1);
  return dense.at === 'start' ? start + spread(share) : end - spread(1 - share);
}

/** The other way round: where in the story an age comes. */
export function secondsAt(age: number): number {
  const at = indexAt(ageStarts, age);
  const { start, end, seconds, dense } = stages[at];
  const past = Math.min(end - start, Math.max(0, age - start));
  const part = (years: number) =>
    dense ? Math.log1p(years / dense.floor) / Math.log1p((end - start) / dense.floor) : 0;
  const share = !dense
    ? past / (end - start)
    : dense.at === 'start'
      ? part(past)
      : 1 - part(end - start - past);
  return stageStarts[at] + share * seconds;
}

/** Years that go by per second of the story. */
export function yearsPerSecond(seconds: number): number {
  const step = 0.05;
  const from = Math.min(STORY_SECONDS - step, Math.max(0, seconds - step / 2));
  return (ageAt(from + step) - ageAt(from)) / step;
}
