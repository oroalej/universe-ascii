import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Smoke, steam, ice and spray as many soft balls. Each has a moment at which it starts, and from then on its place
 * follows from its age, so that a film can also run backwards or start in the middle. Places are in m: up, east and
 * north of a place on the ground, or along the axes of a craft. All of this is made up after films and pictures.
 */

/** Takes one ball: its place and radius in m, how dense it is from 0 to 1, how brightly it glows or whether it is mist, and its shade. */
export type AddPuff = (
  id: number,
  x: number,
  y: number,
  z: number,
  look: { radius: number; density: number; heat?: number; shade?: Shade },
) => void;

/** The flame below a rocket, which lights the smoke around it: its two ends on the axes of the pad, m, and 0 to 1. */
export interface Flame {
  from: Readonly<Vec3>;
  to: Readonly<Vec3>;
  strength: number;
}

/** For `heat`: soft all through, without a surface. */
export const MIST = -1;

export type Shade = 'smoke' | 'steam' | 'ice' | 'exhaust' | 'dust' | 'spray';

/** How a rocket starts. Times are in s after the moment from which its mission time counts. */
export interface Start {
  /** The first engines run, the largest ones are at full power, and it rises. */
  ignition: number;
  power: readonly [from: number, to: number];
  /** How much of the clouds the first engines make, 0 to 1. */
  first: number;
  liftoff: number;
  /** Heights from which cold vapour comes, m above the pad, and how far to the west of the middle. */
  vents: readonly number[];
  side: number;
  /** How much ice falls off its tanks, 0 to 1. */
  ice: number;
  /** The flame: how long it is, m, and how bright compared with the largest while only the first engines run. */
  flame: { length: number; first: number };
  /** Where the trench leads the clouds: to the north, and maybe to the south too. */
  ways: readonly (1 | -1)[];
  /**
   * Its trail: until when, how long each part of it is seen, how dense it is, how fast it gets thinner with the air,
   * and how far below the middle it begins.
   */
  trail: { until: number; lives: number; density: number; clears: number; back: number };
}

/** Times: NASA SP-4029, "Apollo 11 timeline". */
export const SATURN: Start = {
  ...{ ignition: -6.4, power: [-5.9, -0.9], first: 0.45, liftoff: 0.63 },
  ...{ vents: [41, 58, 79, 86], side: 5.5, ways: [1, -1], ice: 1 },
  flame: { length: 170, first: 0.6 },
  trail: { until: 161.6, lives: 26, density: 0.75, clears: 1.4, back: 62 },
};
/**
 * Its two boosters burn a solid fuel that leaves much more smoke. They light when the rocket leaves. NASA, "Launch
 * Complex 39B": the trench now leads all of it to the north. Foam covers its tanks, so little ice grows on them.
 */
export const ARTEMIS: Start = {
  ...{ ignition: -6.4, power: [-0.05, 0.5], first: 0.3, liftoff: 0.05 },
  ...{ vents: [58, 63, 78, 88], side: 4.6, ways: [1], ice: 0.2 },
  flame: { length: 150, first: 0.12 },
  trail: { until: 127, lives: 34, density: 1, clears: 0.6, back: 78 },
};

const fade = (value: number, from: number, to: number): number => {
  const s = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** How far something gets that starts at a speed and is slowed down by the air, m. */
const slowed = (speed: number, drag: number, age: number): number =>
  (speed * (1 - Math.exp(-drag * age))) / drag;

/** The wind in which the smoke drifts, m/s to the east and to the north. */
const WIND = [-2.6, 1.6] as const;

const TRENCH = { every: 0.03, until: 9, lives: 46 };

/** The clouds that the fire drives out of the trench below the rocket, to the north and to the south. */
function fromTrench(t: number, { ignition, power: grows, first, ways }: Start, add: AddPuff): void {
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
    const out = 38 + slowed((10 + 78 * a ** 1.4) * power, 0.34, age);
    const radius = 4 + 6 * b + slowed((2.2 + 3.4 * c) * (0.45 + 0.55 * power), 0.11, age);
    const side = (chanceAt(i, 15) - 0.5) * (18 + 0.6 * (out - 38)) + WIND[0] * age;
    const lift = (0.8 + 5.5 * c * c) * (age - (1 - Math.exp(-0.4 * age)) / 0.4);
    add(i, -4 + 0.5 * radius + lift * Math.exp(-0.022 * age), side, way * out + WIND[1] * age, {
      radius,
      density: 0.95 * fade(age, 0, 0.3) * (1 - fade(age, 0.45 * lives, lives)),
      heat: 0.8 * power * Math.exp(-age / 0.3),
      // Water that cools the platform turns into steam.
      shade: i % 5 < 2 ? 'smoke' : 'steam',
    });
  }
}

/** The fire strikes the platform while the rocket climbs past it, and drives smoke and steam to all sides. */
function overPlatform(t: number, { liftoff }: Start, add: AddPuff): void {
  const [every, from, until, lives] = [0.045, liftoff + 0.5, 8.5, 24];
  for (let i = 0; i < (until - from) / every; i++) {
    const age = t - (from + i * every);
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 4), chanceAt(i, 5), chanceAt(i, 6)];
    const around = 2 * Math.PI * a;
    // Most of it stays close, and what gets far hugs the ground.
    const out = 11 + slowed(8 + 27 * b * b, 0.55, age);
    const radius = 3 + 4 * c + slowed(4.5, 0.2, age);
    const [east, north] = [Math.cos(around) * out, Math.sin(around) * out];
    const falls = 9 * Math.exp(-Math.max(0, out - 24) / 9);
    const lift = 2.6 * c * (age - (1 - Math.exp(-0.3 * age)) / 0.3);
    add(1000 + i, falls + 0.45 * radius + lift, east + WIND[0] * age, north + WIND[1] * age, {
      radius,
      density: 0.8 * fade(age, 0, 0.45) * (1 - fade(age, 0.4 * lives, lives)),
      shade: i % 3 ? 'steam' : 'smoke',
    });
  }
}

/** Wisps of cold vapour from the tanks before the start, m above the hardstand: they sink and drift away. */
function vapour(t: number, { vents, side, liftoff }: Start, add: AddPuff): void {
  const [every, lives] = [0.035, 4];
  // The rocket takes what is left of it along.
  const left = 1 - fade(t, liftoff, liftoff + 1.4);
  if (left === 0) return;
  const last = Math.floor((Math.min(t, liftoff) + 30) / every);
  for (let i = Math.max(0, last - Math.ceil((lives + 2) / every)); i <= last; i++) {
    const age = t - (i * every - 30);
    if (age < 0 || age > lives) continue;
    const [a, b] = [chanceAt(i, 7), chanceAt(i, 8)];
    const vent = vents[i % vents.length];
    add(
      2000 + i,
      vent - 1.5 * age - 1.1 * a * age,
      -side - (1.2 + 2.2 * b) * age,
      (b - 0.5) * 1.6 + (0.6 + 1.6 * a) * age,
      {
        ...{ radius: 0.5 + 0.4 * a + 0.75 * age, shade: 'steam' as const, heat: MIST },
        density: 0.55 * left * fade(age, 0, 0.3) * (1 - fade(age, 0.25 * lives, lives)),
      },
    );
  }
}

/** Smoke and steam at the launch pad. */
export function padSmoke(t: number, start: Start, add: AddPuff): void {
  if (t < 90) {
    vapour(t, start, add);
    if (t > start.ignition) fromTrench(t, start, add);
    if (t > start.liftoff) overPlatform(t, start, add);
  }
}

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
    strength:
      fade(t, ignition, ignition + 1) * (flame.first + (1 - flame.first) * fade(t, ...power)),
  };
}

/** Balls of the trail per second when it begins, and how many more each second later, because the rocket gets faster. */
const TRAIL = { first: 6, more: 0.22 };
/** How long a trail is drawn behind a fast rocket, m. */
const TRAIL_LENGTH = 6500;

/** The trail in the air behind the first stage. The higher, the wider and thinner it gets. */
export function trailSmoke(t: number, climb: Climb, start: Start, add: AddPuff): void {
  const { lives, until, density: dense, clears, back: behind } = start.trail;
  const from = start.liftoff + 2.6;
  // How many there were until a moment, and the other way round.
  const { first, more } = TRAIL;
  const leftAt = (i: number): number =>
    from + (Math.sqrt(first * first + 2 * more * i) - first) / more;
  const count = (since: number): number => first * since + (more * since * since) / 2;
  const last = Math.floor(count(Math.min(t, until) - from));
  for (let i = last; i >= 0; i--) {
    const left = leftAt(i);
    const age = t - left;
    if (age > lives) break;
    const at = climb(left);
    if (!at) continue;
    const speed = Math.hypot(...at.velocity) || 1;
    const lasts = Math.min(lives, TRAIL_LENGTH / speed);
    if (age > lasts) break;
    const [a, b, c] = [chanceAt(i, 9), chanceAt(i, 10), chanceAt(i, 11)];
    // How empty the air is there.
    const thin = 1 - Math.exp(-Math.max(0, at.place[0]) / 16000);
    const radius = (7 + 5 * a + slowed(7 + 5 * b, 0.35, age)) * (1 + 3.5 * thin);
    // Behind the flame, which drives it further back.
    const back = behind + slowed(260, 1.6, age);
    const [x, y, z] = at.place.map((value, k) => value - (at.velocity[k] / speed) * back);
    const aside = 0.35 * radius;
    add(3000 + i, x, y + (b - 0.5) * aside + WIND[0] * age, z + (c - 0.5) * aside, {
      ...{ radius, shade: 'exhaust' as const },
      density:
        dense *
        (1 - thin) ** clears *
        // Where the flame ends, not after some time.
        fade(speed * age + back - behind - 1.5 * radius, 15, 160) *
        (1 - fade(age, 0.5 * lasts, lasts)),
    });
  }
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

/** Water that is thrown up when a capsule falls into the sea, some s after that. */
export function splash(t: number, add: AddPuff): void {
  if (t < 0 || t > 12) return;
  for (let i = 0; i < 420; i++) {
    const [a, b, c, d] = [16, 17, 18, 19].map((which) => chanceAt(i, which));
    const age = t - 0.4 * d;
    if (age < 0) continue;
    const around = 2 * Math.PI * a;
    // A crown of drops around it, and a column in the middle.
    const crown = i % 4 !== 0;
    const up = crown ? 3 + 7.5 * b : 5 + 8 * b;
    const speed = crown ? 1.4 + 3.6 * c : 1.1 * c;
    const from = crown ? 1.8 : 0.4;
    const height = up * age - 4.9 * age * age;
    const falls = up / 4.9;
    const far = from + speed * Math.min(age, falls) + 0.25 * Math.max(0, age - falls);
    const [east, north] = [Math.cos(around) * far, Math.sin(around) * far];
    if (age > falls) {
      // Foam floats where a drop fell.
      add(6000 + i, -0.05, east, north, {
        ...{ radius: 0.7 + 0.8 * c, shade: 'spray' as const, heat: MIST },
        density: 1.3 * (1 - fade(t, 2.5, 12)),
      });
    } else {
      add(6000 + i, height, east, north, {
        ...{ radius: 0.1 + 0.16 * c + 0.13 * age, shade: 'spray' as const },
        density: 0.8 * (1 - 0.6 * fade(age, 0.3, 2)),
      });
      if (i % 5 === 0) {
        add(6500 + i, height, east, north, {
          ...{ radius: 0.9 + 0.8 * age, shade: 'spray' as const },
          ...{ density: 0.35 * (1 - fade(age, 0.3, 2)), heat: MIST },
        });
      }
    }
  }
}

/** Mist that the wind of a helicopter blows over the water below it, all the time. */
export function rotorWash(
  clock: number,
  { up, east, north }: Readonly<Record<'up' | 'east' | 'north', number>>,
  add: AddPuff,
): void {
  const strength = 1 - fade(up, 12.5, 26);
  if (strength <= 0) return;
  for (let i = 0; i < 90; i++) {
    const phase = clock / 1.7 + chanceAt(i, 20);
    const round = Math.floor(phase);
    const age = phase - round;
    const around = 2 * Math.PI * chanceAt(i, 21, round);
    const out = 6 + 13 * age;
    add(7000 + i, 0.2 + 0.7 * age, east + Math.cos(around) * out, north + Math.sin(around) * out, {
      ...{ radius: 1.2 + 2.6 * age, shade: 'spray' as const, heat: MIST },
      density: 0.55 * strength * Math.sin(Math.PI * age) * chanceAt(i, 22, round),
    });
  }
}
