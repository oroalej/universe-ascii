import { DEG } from '@/core/constants.ts';
import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { PAD_BOX, type SmokeBox, type SmokePuff } from '@/core/missions/SmokeGrid.ts';

/**
 * Smoke, steam, ice and spray around the craft of a mission. Each puff has a moment at which it starts, and from then on
 * its place follows from its age, so that a film can also run backwards or start in the middle. Places are in m: up, east and
 * north of a place on the ground, or along the axes of a craft. All of this is made up after films and pictures.
 */

/** Takes one ball: its place and radius in m, how dense it is from 0 to 1, whether it is mist without a surface, and its shade. */
export type AddPuff = (
  id: number,
  x: number,
  y: number,
  z: number,
  look: { radius: number; density: number; mist?: boolean; shade?: Shade },
) => void;

/** Takes one ball of the clouds at the launch pad, which flow into each other. */
export type AddCloud = (puff: SmokePuff) => void;

/** The flame below a rocket, which lights the smoke around it: its two ends on the axes of the pad, m, and 0 to 1. */
export interface Flame {
  from: Readonly<Vec3>;
  to: Readonly<Vec3>;
  /** Its radius at both, m. */
  wide: readonly [number, number];
  strength: number;
}

/** Clouds that are drawn as one. Each has its own object, by which it is known. */
export interface Clouds {
  /** Adds all of its balls at a moment, s. Returns whether there are any. */
  fill: (t: number, add: AddCloud) => boolean;
  /** When the clouds that are there at a moment began to grow, s. */
  began: (t: number) => number;
  /** How much light gets stuck in it at a moment, 0 to 1. Thick from the start to the end without this. */
  thick?: (t: number) => number;
  /** The colours of steam and of smoke in it, and where its cells are. */
  tones: readonly [Readonly<Vec3>, Readonly<Vec3>];
  box: SmokeBox;
}

export type Shade = 'steam' | 'ice' | 'spray';

/** How a rocket starts. Times are in s after the moment from which its mission time counts. */
export interface Start {
  /** The first engines run, the largest ones are at full power, and it rises. */
  ignition: number;
  power: readonly [from: number, to: number];
  /** How much of the clouds the first engines make, 0 to 1. */
  first: number;
  liftoff: number;
  /**
   * Heights from which cold vapour comes, m above the pad, how far from the middle that is, and to which side it
   * drifts: degrees from north over east.
   */
  vents: readonly number[];
  side: number;
  drifts: number;
  /** How much ice falls off its tanks, 0 to 1. */
  ice: number;
  /** The flame: how long it is, m, and how bright compared with the largest while only the first engines run. */
  flame: { length: number; first: number; wide: readonly [number, number] };
  /** How large its clouds get, compared with those of the Saturn V. */
  mass: number;
  /** Where the trench leads the clouds: to the north, and maybe to the south too. */
  ways: readonly (1 | -1)[];
  /** Where the trench ends, m from the middle, how high the clouds are there, and how high the platform stands above that. */
  trench: { mouth: number; floor: number; platform: number };
  /** Between the steam is smoke, 0 for none. */
  sooty: number;
  /**
   * Its trail: until when, how long each part of it is seen, how dense it is, how fast it gets thinner with the air,
   * how far below the middle it begins, and its colour.
   */
  trail: {
    until: number;
    lives: number;
    density: number;
    clears: number;
    back: number;
    tone: Readonly<Vec3>;
  };
}

/** Times: NASA SP-4029, "Apollo 11 timeline". */
export const SATURN: Start = {
  ...{ ignition: -6.4, power: [-5.9, -0.9], first: 0.45, liftoff: 0.63 },
  ...{ vents: [41, 58, 79, 86], side: 5.5, drifts: 270, ways: [1, -1], ice: 1, mass: 1 },
  ...{ trench: { mouth: 38, floor: -4, platform: 9 }, sooty: 1 },
  flame: { length: 170, first: 0.6, wide: [5.5, 11] },
  trail: { until: 161.6, lives: 26, density: 0.75, clears: 1.4, back: 62, tone: [0.8, 0.73, 0.65] },
};
/**
 * Its two boosters burn a solid fuel that leaves much more smoke. They light when the rocket leaves. NASA, "Launch
 * Complex 39B": the trench now leads all of it to the north. Foam covers its tanks, so little ice grows on them.
 */
export const ARTEMIS: Start = {
  ...{ ignition: -6.4, power: [-0.05, 0.5], first: 0.3, liftoff: 0.05 },
  ...{ vents: [58, 63, 78, 88], side: 4.6, drifts: 270, ways: [1], ice: 0.2, mass: 1.4 },
  ...{ trench: { mouth: 38, floor: -4, platform: 9 }, sooty: 1 },
  flame: { length: 150, first: 0.12, wide: [7, 11] },
  trail: { until: 127, lives: 34, density: 1, clears: 0.6, back: 78, tone: [0.93, 0.89, 0.84] },
};

export const fade = (value: number, from: number, to: number): number => {
  const s = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** How far something gets that starts at a speed and is slowed down by the air, m. */
export const slowed = (speed: number, drag: number, age: number): number =>
  (speed * (1 - Math.exp(-drag * age))) / drag;

/** The wind in which the smoke drifts, m/s to the east and to the north. */
export const WIND = [-2.6, 1.6] as const;

const TRENCH = { every: 0.03, until: 9, lives: 46 };

/** The clouds that the fire drives out of the trench below the rocket, to the north and to the south. */
function fromTrench(
  t: number,
  { ignition, power: grows, first, ways, mass, trench, sooty }: Start,
  add: AddCloud,
): void {
  const { every, until, lives } = TRENCH;
  const count = Math.floor((until - ignition) / every);
  for (let i = 0; i < count; i++) {
    const age = t - (ignition + 0.35 + i * every);
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 1), chanceAt(i, 2), chanceAt(i, 3)];
    // The engines take some seconds to full power.
    const power = first + (1 - first) * fade(ignition + i * every, ...grows);
    const way = ways[i % ways.length];
    // Fast along the ground at first. It takes some seconds before the heat lifts it.
    const speed = (10 + 78 * a ** 1.4) * power;
    const gone = slowed(speed, 0.34, age);
    const large = 1 + (mass - 1) * power;
    const radius = large * (4 + 6 * b + slowed((2.2 + 3.4 * c) * (0.45 + 0.55 * power), 0.11, age));
    const side = (chanceAt(i, 15) - 0.5) * (18 + 0.6 * large * gone) + WIND[0] * age;
    const rises = large * (0.8 + 5.5 * c * c);
    const lift = rises * (age - (1 - Math.exp(-0.4 * age)) / 0.4);
    add({
      place: [
        trench.floor + 0.5 * radius + lift * Math.exp(-0.022 * age),
        side,
        way * (trench.mouth + gone) + WIND[1] * age,
      ],
      flow: [
        rises * (1 - Math.exp(-0.4 * age)),
        WIND[0],
        way * speed * Math.exp(-0.34 * age) + WIND[1],
      ],
      radius,
      density: 0.95 * fade(age, 0, 0.3) * (1 - fade(age, 0.45 * lives, lives)),
      heat: power * Math.exp(-age / 0.35),
      // Water that cools the platform turns into steam.
      smoke: sooty * (0.1 + 0.6 * chanceAt(Math.floor(i / 12), 23)),
    });
  }
}

/** The fire strikes the platform while the rocket climbs past it, and drives smoke and steam to all sides. */
function overPlatform(
  t: number,
  { liftoff, mass, trench: { platform }, sooty }: Start,
  add: AddCloud,
): void {
  const [every, from, until, lives] = [0.045, liftoff + 0.5, 8.5, 24];
  for (let i = 0; i < (until - from) / every; i++) {
    const age = t - (from + i * every);
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 4), chanceAt(i, 5), chanceAt(i, 6)];
    const around = 2 * Math.PI * a;
    // Most of it stays close, and what gets far hugs the ground.
    // The first of it does not run ahead of the rest.
    const speed = mass * (8 + 27 * b * b * fade(i * every, -0.6, 1.6));
    const out = 11 + slowed(speed, 0.55, age);
    const radius = mass * (3 + 4 * c + slowed(4.5, 0.2, age));
    const [east, north] = [Math.cos(around), Math.sin(around)];
    const falls = platform * Math.exp(-Math.max(0, out - 24) / 9);
    const lift = 2.6 * c * (age - (1 - Math.exp(-0.3 * age)) / 0.3);
    const now = speed * Math.exp(-0.55 * age);
    add({
      place: [
        falls + 0.45 * radius + lift,
        east * out + WIND[0] * age,
        north * out + WIND[1] * age,
      ],
      flow: [2.6 * c * (1 - Math.exp(-0.3 * age)), east * now + WIND[0], north * now + WIND[1]],
      radius,
      density: 0.8 * fade(age, 0, 0.45) * (1 - fade(age, 0.4 * lives, lives)),
      ...{ heat: 0.5 * Math.exp(-age / 0.3), smoke: 0.3 * sooty },
    });
  }
}

/** Wisps of cold vapour from the tanks before the start, m above the hardstand: they sink and drift away. */
export function vapour(t: number, { vents, side, drifts, liftoff }: Start, add: AddPuff): void {
  const [every, lives] = [0.035, 4];
  const [sin, cos] = [Math.sin(drifts * DEG), Math.cos(drifts * DEG)];
  // The rocket takes what is left of it along.
  const left = 1 - fade(t, liftoff, liftoff + 1.4);
  if (left === 0) return;
  const last = Math.floor((Math.min(t, liftoff) + 30) / every);
  for (let i = Math.max(0, last - Math.ceil((lives + 2) / every)); i <= last; i++) {
    const age = t - (i * every - 30);
    if (age < 0 || age > lives) continue;
    const [a, b] = [chanceAt(i, 7), chanceAt(i, 8)];
    const vent = vents[i % vents.length];
    const out = side + (1.2 + 2.2 * b) * age;
    add(
      2000 + i,
      vent - 1.5 * age - 1.1 * a * age,
      sin * out,
      cos * out + (b - 0.5) * 1.6 + (0.6 + 1.6 * a) * age,
      {
        ...{ radius: 0.5 + 0.4 * a + 0.75 * age, shade: 'steam' as const, mist: true },
        density: 0.55 * left * fade(age, 0, 0.3) * (1 - fade(age, 0.25 * lives, lives)),
      },
    );
  }
}

/** The clouds at the launch pad. Returns whether there are any. */
export function padClouds(t: number, start: Start, add: AddCloud): boolean {
  if (t < start.ignition || t > TRENCH.until + TRENCH.lives) return false;
  fromTrench(t, start, add);
  if (t > start.liftoff) overPlatform(t, start, add);
  return true;
}

/** Colours of steam, and of what it washes off the pad. */
export const STEAM: Readonly<Vec3> = [0.95, 0.95, 0.96];

export const launchClouds = (start: Start): Clouds => ({
  fill: (t, add) => padClouds(t, start, add),
  began: () => start.ignition,
  tones: [STEAM, [0.74, 0.64, 0.53]],
  box: PAD_BOX,
});

/** Where the rocket was at a moment, on the axes of the launch pad, m, and its speed there. */
export type Climb = (t: number) => { place: Readonly<Vec3>; velocity: Readonly<Vec3> } | null;

/** The flame at a moment, above the platform. It bends with the path of the rocket. */
export function flameAt(t: number, climb: Climb, start: Start): Flame | null {
  const { ignition, power, liftoff, trail, flame } = start;
  const at = climb(t);
  if (!at || t < ignition || t > trail.until) return null;
  const speed = Math.hypot(...at.velocity);
  // Below the rocket, as long as it stands.
  const back = t < liftoff + 1 || speed === 0 ? [-1, 0, 0] : at.velocity.map((v) => -v / speed);
  // Not into the platform.
  const down = Math.max(0, at.place[0] - trail.back + 4) / Math.max(0.2, -back[0]);
  const far = Math.min(flame.length, down);
  const along = (away: number): Vec3 =>
    at.place.map((value, k) => value + back[k] * away) as unknown as Vec3;
  return {
    from: along(trail.back - 8),
    to: along(trail.back - 8 + far),
    wide: flame.wide,
    strength:
      fade(t, ignition, ignition + 1) * (flame.first + (1 - flame.first) * fade(t, ...power)),
  };
}

/** How long a trail is drawn behind a fast rocket, m. */
const TRAIL_LENGTH = 6500;
/** Moments at which the trail is worked out, before it is cut into parts of the right length. */
const MOMENTS = 120;
/** Numbers for each point of a trail: its place, m, its radius, m, and how dense it is. */
export const TRAIL_NUMBERS = 5;

/**
 * The trail in the air behind the first stage, from its top to its foot. The higher, the wider and thinner it gets.
 * Its points are closest together near the rocket, where it changes the most. Fills `trail` and returns whether there
 * is one.
 */
export function trailBehind(t: number, climb: Climb, start: Start, trail: Float32Array): boolean {
  const { trail: look, mass } = start;
  const { lives, until, density: dense, clears, back: behind } = look;
  const from = start.liftoff + 2.2;
  const now = Math.min(t, until);
  if (now <= from + 0.1) return false;
  const oldest = Math.max(from, t - lives);
  if (oldest >= now) return false;
  const rows: number[][] = [];
  for (let i = 0; i <= MOMENTS; i++) {
    const left = now + (oldest - now) * (i / MOMENTS) ** 1.6;
    const age = t - left;
    const at = climb(left);
    if (!at) return false;
    const speed = Math.hypot(...at.velocity) || 1;
    const lasts = Math.min(lives, TRAIL_LENGTH / speed);
    // How empty the air is there.
    const thin = 1 - Math.exp(-Math.max(0, at.place[0]) / 16000);
    const radius = mass * (7 + slowed(9, 0.3, age)) * (1 + 3.5 * thin);
    // Behind the flame, which drives it further back.
    const back = behind + slowed(260, 1.6, age);
    const [x, y, z] = at.place.map((value, k) => value - (at.velocity[k] / speed) * back);
    const density =
      dense *
      (1 - thin) ** clears *
      // Where the flame ends, not after some time.
      fade(speed * age + back - behind - 0.8 * radius, 15, 150) *
      (1 - fade(age, 0.45 * lasts, lasts));
    rows.push([x, y + WIND[0] * age, z + WIND[1] * age, radius, density]);
  }
  const [top, foot] = [rows[0][0], Math.max(-4, rows[MOMENTS][0])];
  if (top <= foot + 1) return false;
  const points = trail.length / TRAIL_NUMBERS;
  let row = 0;
  for (let i = 0; i < points; i++) {
    const height = top + (foot - top) * (i / (points - 1)) ** 2;
    while (row < MOMENTS - 1 && rows[row + 1][0] > height) row++;
    const [above, below] = [rows[row], rows[row + 1]];
    const share = Math.min(1, (above[0] - height) / Math.max(1e-3, above[0] - below[0]));
    trail[TRAIL_NUMBERS * i] = height;
    for (let k = 1; k < TRAIL_NUMBERS; k++) {
      trail[TRAIL_NUMBERS * i + k] = above[k] + (below[k] - above[k]) * share;
    }
  }
  return true;
}

/** Ice that had grown on the cold tanks, and is shaken off by the start. */
export function fallingIce(t: number, climb: Climb, { ice }: Start, add: AddPuff): void {
  if (ice === 0) return;
  const [every, from, until, lives] = [0.05 / ice, -5.5, 12, 7];
  if (t < from || t > until + lives) return;
  const last = Math.floor((Math.min(t, until) - from) / every);
  for (let i = Math.max(0, last - Math.ceil(lives / every)); i <= last; i++) {
    const start = from + i * every;
    const age = t - start;
    const at = climb(start);
    if (age < 0 || age > lives || !at) continue;
    const [a, b, c] = [chanceAt(i, 12), chanceAt(i, 13), chanceAt(i, 14)];
    const around = 2 * Math.PI * a;
    const out = 5.4 + (0.6 + 1.6 * c) * age;
    // From between 30 m below the middle of the rocket and 26 m above it.
    const height = at.place[0] - 30 + 56 * b + at.velocity[0] * age - 4.9 * age * age;
    if (height < 1) continue;
    add(
      5000 + i,
      height,
      at.place[1] + Math.cos(around) * out,
      at.place[2] + Math.sin(around) * out,
      {
        ...{ radius: 0.18 + 0.4 * c * c, density: 1, shade: 'ice' as const },
      },
    );
  }
}

/** Fine spray that hangs in the air around a capsule that has just fallen into the sea, some s after that. */
export function splashMist(t: number, add: AddPuff): void {
  if (t < 0 || t > 6) return;
  for (let i = 0; i < 70; i++) {
    const [a, b, c, d] = [16, 17, 18, 19].map((which) => chanceAt(i, which));
    const age = t - 0.9 * d;
    if (age < 0) continue;
    const around = 2 * Math.PI * a;
    const far = 2 + slowed(1.5 + 3.5 * c, 0.9, age);
    const height = 0.3 + slowed(2.5 + 4.5 * b, 1.1, age) - 0.35 * age * age;
    add(
      6000 + i,
      Math.max(0.1, height),
      Math.cos(around) * far + 0.25 * WIND[0] * age,
      Math.sin(around) * far + 0.25 * WIND[1] * age,
      {
        ...{ radius: 0.8 + 1.1 * c + 0.7 * age, shade: 'spray' as const, mist: true },
        density: 0.13 * fade(age, 0, 0.35) * (1 - fade(age, 0.8, 4.5)),
      },
    );
  }
}

/** How hard the wind of a helicopter blows on the water, 0 to 1, when it is that high above it, m. */
export const blowing = (up: number): number => 1 - fade(up, 12.5, 26);

/** Mist that the wind of a helicopter blows over the water below it, all the time. */
export function rotorWash(
  clock: number,
  { up, east, north }: Readonly<Record<'up' | 'east' | 'north', number>>,
  add: AddPuff,
): void {
  const strength = blowing(up);
  if (strength <= 0) return;
  for (let i = 0; i < 90; i++) {
    const phase = clock / 1.7 + chanceAt(i, 20);
    const round = Math.floor(phase);
    const age = phase - round;
    const around = 2 * Math.PI * chanceAt(i, 21, round);
    const out = 6 + 13 * age;
    add(7000 + i, 0.1 + 0.5 * age, east + Math.cos(around) * out, north + Math.sin(around) * out, {
      ...{ radius: 0.8 + 1.7 * age, shade: 'spray' as const, mist: true },
      density: 0.2 * strength * Math.sin(Math.PI * age) * chanceAt(i, 22, round),
    });
  }
}
