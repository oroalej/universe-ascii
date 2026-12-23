import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Smoke, steam, ice and spray as many soft balls. Each has a moment at which it starts, and from then on its place
 * follows from its age, so that a film can also run backwards or start in the middle. Places are in m: up, east and
 * north of a place on the ground, or along the axes of a craft. All of this is made up after films and pictures.
 */

/** Takes one ball: its place and radius in m, how dense it is from 0 to 1, how brightly it glows, and its shade. */
export type AddPuff = (
  id: number,
  x: number,
  y: number,
  z: number,
  look: { radius: number; density: number; heat?: number; shade?: Shade },
) => void;

export type Shade = 'smoke' | 'steam' | 'ice' | 'exhaust' | 'dust' | 'spray';

/** Seconds from the start of the first engines: NASA SP-4029, "Apollo 11 timeline". */
export const IGNITION = -6.4;
export const LIFTOFF = 0.63;

const fade = (value: number, from: number, to: number): number => {
  const s = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
/** How far something gets that starts at a speed and is slowed down by the air, m. */
const slowed = (speed: number, drag: number, age: number): number =>
  (speed * (1 - Math.exp(-drag * age))) / drag;

/** The wind in which the smoke drifts, m/s to the east and to the north. */
const WIND = [-2.6, 1.6] as const;

const TRENCH = { every: 0.042, until: 11, lives: 46 };

/** The clouds that the fire drives out of the trench below the rocket, to the north and to the south. */
function fromTrench(t: number, add: AddPuff): void {
  const { every, until, lives } = TRENCH;
  const count = Math.floor((until - IGNITION) / every);
  for (let i = 0; i < count; i++) {
    const age = t - (IGNITION + 0.35 + i * every);
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 1), chanceAt(i, 2), chanceAt(i, 3)];
    // The engines take some seconds to full power.
    const power = 0.45 + 0.55 * fade(i * every, 0.5, 5.5);
    const way = i % 2 ? 1 : -1;
    const out = 40 + slowed((14 + 100 * a ** 1.6) * power, 0.3, age);
    const radius = 7 + 11 * b + slowed(4 + 6 * c, 0.2, age);
    const side = (chanceAt(i, 15) - 0.5) * (16 + 0.7 * (out - 40)) + WIND[0] * age;
    const rise = -5 + 0.45 * radius + slowed(2 + 12 * c * c, 0.07, age);
    add(i, rise, side, way * out + WIND[1] * age, {
      radius,
      density: 0.95 * fade(age, 0, 0.35) * (1 - fade(age, 0.45 * lives, lives)),
      heat: 0.85 * power * Math.exp(-age / 0.42),
      // Water that cools the platform turns into steam.
      shade: i % 5 < 2 ? 'smoke' : 'steam',
    });
  }
}

/** Fire that strikes the platform while the rocket climbs past it, and spreads to all sides. */
function overPlatform(t: number, add: AddPuff): void {
  const [every, from, until, lives] = [0.11, LIFTOFF + 0.8, 10.5, 24];
  for (let i = 0; i < (until - from) / every; i++) {
    const age = t - (from + i * every);
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 4), chanceAt(i, 5), chanceAt(i, 6)];
    const around = 2 * Math.PI * a;
    const out = 9 + slowed(24 + 40 * b, 0.6, age);
    const radius = 5 + 7 * c + slowed(8, 0.3, age);
    const [east, north] = [Math.cos(around) * out, Math.sin(around) * out];
    add(1000 + i, 9 + 0.5 * radius + slowed(4 * c, 0.06, age), east + WIND[0] * age, north, {
      radius,
      density: 0.8 * fade(age, 0, 0.3) * (1 - fade(age, 0.4 * lives, lives)),
      heat: 0.7 * Math.exp(-age / 0.35),
      shade: i % 3 ? 'steam' : 'smoke',
    });
  }
}

/** Cold vapour from the tanks before the start, m above the hardstand: it sinks and drifts away. */
function vapour(t: number, add: AddPuff): void {
  const vents = [41, 58, 79, 86] as const;
  const [every, lives] = [0.11, 6];
  const last = Math.floor((Math.min(t, 1) + 30) / every);
  for (let i = Math.max(0, last - Math.ceil((lives + 2) / every)); i <= last; i++) {
    const age = t - (i * every - 30);
    if (age < 0 || age > lives) continue;
    const [a, b] = [chanceAt(i, 7), chanceAt(i, 8)];
    const vent = vents[i % vents.length];
    const radius = 0.9 + 0.8 * a + 0.6 * age;
    add(2000 + i, vent - 1.1 * age, -5.5 - (2.5 + 2 * b) * age, (b - 0.5) * 3 + 1.6 * age, {
      ...{ radius, shade: 'steam' as const },
      density: 0.5 * fade(age, 0, 0.5) * (1 - fade(age, 0.3 * lives, lives)),
    });
  }
}

/** Smoke and steam at the launch pad, some seconds after 13:32:00 UTC. */
export function padSmoke(t: number, add: AddPuff): void {
  if (t < 90) {
    vapour(t, add);
    if (t > IGNITION) fromTrench(t, add);
    if (t > LIFTOFF) overPlatform(t, add);
  }
}

/** Where the rocket was at a moment, on the axes of the launch pad, m, and its speed there. */
export type Climb = (t: number) => { place: Readonly<Vec3>; velocity: Readonly<Vec3> } | null;

/** Seconds between two balls of the trail, how long each is seen, and until when there is one. */
const TRAIL = { every: 0.16, lives: 26, until: 161.6 };

/** The trail in the air behind the first stage. The higher, the wider and thinner it gets. */
export function trailSmoke(t: number, climb: Climb, add: AddPuff): void {
  const { every, lives, until } = TRAIL;
  const from = LIFTOFF + 2.6;
  const last = Math.floor((Math.min(t, until) - from) / every);
  for (let i = Math.max(0, last - Math.ceil(lives / every)); i <= last; i++) {
    const start = from + i * every;
    const age = t - start;
    if (age < 0 || age > lives) continue;
    const at = climb(start);
    if (!at) continue;
    const [a, b, c] = [chanceAt(i, 9), chanceAt(i, 10), chanceAt(i, 11)];
    const speed = Math.hypot(...at.velocity) || 1;
    // How empty the air is there.
    const thin = 1 - Math.exp(-Math.max(0, at.place[0]) / 16000);
    const radius = (7 + 5 * a + slowed(7 + 5 * b, 0.35, age)) * (1 + 5 * thin);
    // Behind the flame, which drives it further back.
    const back = 62 + slowed(260, 1.6, age);
    const [x, y, z] = at.place.map((value, k) => value - (at.velocity[k] / speed) * back);
    const aside = 0.35 * radius;
    add(3000 + i, x, y + (b - 0.5) * aside + WIND[0] * age, z + (c - 0.5) * aside, {
      ...{ radius, shade: 'exhaust' as const },
      density:
        0.75 *
        (1 - thin) ** 1.6 *
        fade(age, 0.05, 0.7) *
        (1 - fade(age, 0.3, 1) * 0.35) *
        (1 - fade(age, 0.4 * lives, lives)),
      heat: 0.5 * Math.exp(-age / 0.22),
    });
  }
}

/** Ice that had grown on the cold tanks, and is shaken off by the start. */
export function fallingIce(t: number, climb: Climb, add: AddPuff): void {
  const [every, from, until, lives] = [0.05, -5.5, 12, 7];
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
        ...{ radius: 0.35 + 0.65 * c * c, density: 1, shade: 'ice' as const },
      },
    );
  }
}
