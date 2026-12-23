import { DEG } from '@/core/constants.ts';
import { chanceAt } from '@/core/math/noise.ts';
import { PAD_BOX, smokeBox } from '@/core/missions/SmokeGrid.ts';
import {
  type AddCloud,
  type AddPuff,
  type Clouds,
  fade,
  padClouds,
  slowed,
  type Start,
  STEAM,
  WIND,
} from '@/core/missions/smoke.ts';
import { LAUNCH, MARS_LANDING, MIDDLE, TOWER } from '@/core/missions/starship.ts';

/**
 * Clouds that Starship and its booster stir up at the tower and on Mars. How they move is made up after films, like the
 * rest of the smoke.
 */

/** The water runs so long before the engines light, and before the booster is caught, s. */
const WATER_LEADS = 5;

/**
 * Starship burns methane, which leaves hardly any soot. What billows is water, which runs from about 5 s before the
 * ignition on, 400,000 gallons for a launch, and nearly all of it turns into steam. The mount stands on two buckets
 * that lead the fire to both ends of the trench. FAA, "Final EIS, SpaceX Starship at LC-39A", January 2026, volume I and
 * appendix B.1. Heights of the vents, amounts and speeds are made up.
 */
export const STARSHIP_START: Start = {
  ...{ ignition: LAUNCH.ignition, power: [LAUNCH.ignition, -0.8], first: 0.25, liftoff: 0 },
  ...{ vents: [52, 78, 90, 122], side: 4.8, drifts: 325, ways: [1, -1], ice: 0.5, mass: 1.25 },
  ...{ trench: { mouth: 32, floor: 3, platform: 4 }, sooty: 0 },
  flame: { length: 130, first: 0.4, wide: [5, 8] },
  trail: { until: 75, lives: 13, density: 0.2, clears: 1.6, back: MIDDLE.stack + 8, tone: STEAM },
};

/** Water that shoots out of the mount, and out of both ends of the trench, until the fire takes it. */
export function deluge(t: number, add: AddPuff): void {
  const [every, lives] = [0.0105, 1.9];
  const { ignition } = LAUNCH;
  const [from, until] = [ignition - WATER_LEADS, ignition + 0.6];
  if (t < from || t > until + lives) return;
  const last = Math.floor((Math.min(t, until) - from) / every);
  for (let i = Math.max(0, last - Math.ceil(lives / every)); i <= last; i++) {
    const age = t - (from + i * every);
    if (age < 0 || age > lives) continue;
    const [a, b, c] = [chanceAt(i, 32), chanceAt(i, 33), chanceAt(i, 34)];
    const strength = fade(from + i * every, from, from + 1.6);
    const out = 6 + (10 + 14 * b) * (0.4 + 0.6 * strength) * age;
    const way = i % 2 ? 1 : -1;
    // Up the end of each bucket, and down again.
    const rise = 3 + (2 + 7 * c * strength) * age - 2.6 * age * age;
    add(1700 + i, rise, (a - 0.5) * (15 + 5 * age), way * out, {
      ...{ radius: 0.9 + 0.7 * c + 2.1 * age, mist: true, shade: 'spray' as const },
      density: 0.8 * strength * fade(age, 0, 0.15) * (1 - fade(age, 0.4 * lives, lives)),
    });
  }
}

/** Seconds of the landing burn in which the booster blows water and dust off the pad, and how long that hangs in the air. */
const CATCH = { from: LAUNCH.caught - 10, full: LAUNCH.caught - 4, every: 0.026, lives: 30 };

/** What the booster blows off the pad when it comes back: dust until the water runs, and then steam. */
function catchClouds(t: number, add: AddCloud): boolean {
  const { from, full, every, lives } = CATCH;
  if (t < from || t > LAUNCH.caught + lives) return false;
  for (let i = 0; i < (LAUNCH.caught + 0.3 - from) / every; i++) {
    const start = from + i * every;
    const age = t - start;
    if (age < 0) break;
    if (age > lives) continue;
    const [a, b, c] = [chanceAt(i, 23), chanceAt(i, 24), chanceAt(i, 25)];
    const strength = fade(start, from, full);
    // A part of it leaves through the trench, and the rest spreads over the ground to all sides.
    const inTrench = i % 5 < 3;
    const around = inTrench ? ((i % 2) + 0.5 + 0.16 * (a - 0.5)) * Math.PI : 2 * Math.PI * a;
    const speed = (inTrench ? 40 : 21) * (0.4 + b) * (0.35 + 0.65 * strength);
    const out = (inTrench ? 30 : 7) + slowed(speed, 0.36, age);
    const radius = 4.5 + 5 * c + slowed(2.6 + 2.4 * b, 0.2, age);
    const [east, north] = [Math.cos(around), Math.sin(around)];
    const now = speed * Math.exp(-0.36 * age);
    const rises = 0.6 + 3 * c * c;
    add({
      place: [
        2 + 0.4 * radius + slowed(rises, 0.08, age),
        east * out + WIND[0] * age,
        north * out + WIND[1] * age,
      ],
      flow: [rises, east * now + WIND[0], north * now + WIND[1]],
      radius,
      density: 0.8 * strength * fade(age, 0, 0.5) * (1 - fade(age, 0.3 * lives, lives)),
      smoke: 0.85 * (1 - 0.8 * fade(start, LAUNCH.caught - WATER_LEADS, LAUNCH.caught - 3)),
      heat: 0,
    });
  }
  return true;
}

export const STARSHIP_CLOUDS: Clouds = {
  fill: (t, add) => (t < CATCH.from ? padClouds(t, STARSHIP_START, add) : catchClouds(t, add)),
  began: (t) => (t < CATCH.from ? LAUNCH.ignition : CATCH.from),
  tones: [STEAM, [0.62, 0.56, 0.48]],
  box: PAD_BOX,
};

/** The booster breathes out what is left in its tanks: heights above its engines, m, and for how long, s. */
const VENTING = { heights: [15.5, 47, 50], lasts: 62, every: 0.07, lives: 6 };

/** Vapour from the booster while it hangs in the arms. */
export function venting(t: number, add: AddPuff): void {
  const { heights, lasts, every, lives } = VENTING;
  const first = LAUNCH.caught - 1;
  if (t < first || t > LAUNCH.caught + lasts + lives) return;
  const last = Math.floor((Math.min(t, LAUNCH.caught + lasts) - first) / every);
  for (let i = Math.max(0, last - Math.ceil(lives / every)); i <= last; i++) {
    const age = t - (first + i * every);
    if (age < 0 || age > lives) continue;
    const [a, b] = [chanceAt(i, 26), chanceAt(i, 27)];
    const which = i % 3;
    // To both sides, away from the tower.
    const side = TOWER.azimuth * DEG + (which === 1 ? 1 : -1) * 1.9;
    const out = 4.4 + slowed(7 + 3 * a, 0.7, age);
    const weak = 1 - 0.75 * fade(t, LAUNCH.caught + 15, LAUNCH.caught + lasts);
    add(
      8500 + i,
      TOWER.caught + heights[which] - 0.45 * age * age * (0.4 + b),
      Math.sin(side) * out + (b - 0.5) * age + WIND[0] * age,
      Math.cos(side) * out + WIND[1] * age,
      {
        ...{ radius: 0.5 + 0.4 * a + 0.75 * age, mist: true },
        density: 0.55 * weak * fade(age, 0, 0.4) * (1 - fade(age, 0.25 * lives, lives)),
      },
    );
  }
}

/** The dust of a landing on Mars: how long it hangs in the air, s, and heights of the engines at which it begins to fly, m. */
const MARS_DUST = { lives: 50, from: 75, full: 14, every: 0.02 };
/** The story of the dust: how long before the touchdown it can begin, and when the last of it has settled, s. */
export const DUST = { before: 12, settles: MARS_LANDING.touchdown + MARS_DUST.lives } as const;

/**
 * Dust that the engines of Starship blow away on Mars, in s after they light: sheets that race outwards along the
 * ground, slow down in the thin air, and then hang there.
 * @param heightAt how high the engines were above the ground at a moment, m
 */
export function marsDust(heightAt: (t: number) => number): Clouds {
  const { lives, from, full, every } = MARS_DUST;
  const first = MARS_LANDING.touchdown - DUST.before;
  let began = MARS_LANDING.touchdown;
  while (began > first && heightAt(began) < from) began -= 0.25;
  return {
    fill: (t, add) => {
      if (t < began || t > DUST.settles) return false;
      for (let i = 0; i < DUST.before / every; i++) {
        const start = first + i * every;
        const age = t - start;
        if (age < 0) break;
        const strength = 1 - fade(heightAt(start), full, from);
        if (age > lives || strength < 0.02) continue;
        const [a, b, c, d] = [28, 29, 30, 31].map((which) => chanceAt(i, which));
        // More of it in some directions than in others, as each engine digs a furrow of its own.
        const around = 2 * Math.PI * (a + 0.035 * Math.sin(2 * Math.PI * (7 * a + 0.05 * start)));
        const speed = (9 + 56 * b ** 1.5) * (0.5 + 0.5 * strength);
        const out = 5 + slowed(speed, 0.3, age);
        const radius = 3 + 3.5 * c + 0.07 * out + slowed(0.35, 0.03, age);
        const rises = 0.15 + 0.8 * d * d;
        const [east, north] = [Math.cos(around), Math.sin(around)];
        const now = speed * Math.exp(-0.3 * age);
        add({
          place: [0.1 * radius + slowed(rises, 0.05, age), east * out, north * out],
          flow: [rises, east * now, north * now],
          radius,
          density:
            0.8 *
            strength *
            fade(age, 0, 0.4) *
            (1 - fade(age, 0.6 * lives, lives)) *
            (1 - fade(out, 170, 215)),
          ...{ smoke: 0.5 + 0.5 * c, heat: 0 },
        });
      }
      return true;
    },
    began: () => began,
    // It thins out as a whole, or only a few lumps would be left.
    thick: (t) => 0.5 * (1 - fade(t, MARS_LANDING.touchdown - 1, DUST.settles - 8)) ** 2.5,
    // Butterscotch, as the dusty sky.
    tones: [
      [0.98, 0.72, 0.48],
      [0.82, 0.55, 0.34],
    ],
    box: smokeBox([-5, -234, -231], [2.5, 13, 5.5]),
  };
}
