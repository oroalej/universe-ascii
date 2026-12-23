import { aftermathAt, inYears } from '@/core/earth/impact.ts';
import { iceAgeAt, iceMapAt, seaLevelAt } from '@/core/earth/climate.ts';
import { OLDEST_MAP } from '@/core/earth/maps.ts';
import type { SpotId } from '@/core/earth/places.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/** What the Earth looks like from outside at a moment. Shares go from 0 to 1. */
export interface EarthLook {
  /** In radii of today. */
  radius: number;
  /** How much of the ground glows as molten rock. */
  molten: number;
  /** Steam and thick cloud around all of it. */
  steam: number;
  /** An orange haze of methane. */
  haze: number;
  /** Water in the sea. */
  water: number;
  /** Colour of the open sea, and of the edge of the air. */
  sea: Vec3;
  air: Vec3;
  /** How much of the made-up land from before the first map stands above the sea. */
  islands: number;
  /** How far the published maps have taken over from that. */
  mapped: number;
  /** Ice from the poles to this latitude, degrees. 90 and more is none. */
  iceTo: number;
  /** How much of the ice that is painted on the maps is shown. */
  mapIce: number;
  /** Ice on Antarctica. */
  antarctica: number;
  /** The maps of the ice ages: how much they show, and which of them. */
  sheets: number;
  sheet: number;
  /** Green on the ground, and how much of that is forest. */
  plants: number;
  forest: number;
  /** Grass on open land, from which steppe and savanna get their colour. */
  grass: number;
  clouds: number;
  /** Height of the sea against today, km, and how far the Mediterranean has dried out. */
  seaLevel: number;
  dried: number;
  /** Degrees warmer or colder than the map. */
  warmer: number;
  /** Rain in the Sahara. */
  sahara: number;
  /** The Earth as photographed today, and its lights at night. */
  today: number;
  lights: number;
}

const M = 1e6;

/** Rises from 0 to 1 between two moments, both in millions of years ago. */
const from = (moment: number, start: number, end: number): number =>
  ramp(moment, -start * M, -end * M);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const between = (a: Readonly<Vec3>, b: Readonly<Vec3>, t: number): Vec3 => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
];

type Shade = readonly [age: number, color: Readonly<Vec3>];
function shadeAt(shades: readonly Shade[], moment: number): Vec3 {
  const age = -moment / M;
  const next = shades.findIndex(([at]) => at <= age);
  if (next <= 0) return [...shades.at(next)![1]];
  const [[older, a], [younger, b]] = [shades[next - 1], shades[next]];
  return between(a, b, smooth((older - age) / (older - younger)));
}

/** Millions of years ago, in the order of time. Before oxygen both colours are guesses. */
const SEAS: readonly Shade[] = [
  [4400, [0.05, 0.16, 0.2]],
  [3900, [0.05, 0.21, 0.16]],
  [2500, [0.05, 0.24, 0.17]],
  [2250, [0.04, 0.16, 0.3]],
  [1800, [0.02, 0.09, 0.27]],
];
const AIRS: readonly Shade[] = [
  [4478, [1, 0.5, 0.22]],
  [4380, [0.9, 0.78, 0.62]],
  [3800, [0.72, 0.68, 0.62]],
  [2720, [0.68, 0.64, 0.6]],
  [2690, [1, 0.55, 0.2]],
  [2510, [1, 0.6, 0.28]],
  [2430, [0.55, 0.68, 0.85]],
  [2200, [0.36, 0.6, 1]],
];

/**
 * How far its mass has got: most of it within some ten million years, as in Halliday & Canup 2023. The first bodies
 * of this story are already as wide as large moons, or there would be nothing to see.
 */
const GROWS = { over: 18, least: 0.22 };
export const START = -4567 * M;
const grown = (moment: number): number => 1 - Math.exp(-(moment - START) / (GROWS.over * M));
const radiusAt = (moment: number): number =>
  Math.min(1, Math.max(GROWS.least, Math.cbrt(grown(moment) / grown(-4480 * M))));

/** The two times that all of it froze, and two smaller ice ages: when ice grows and melts, millions of years ago. */
const FROZEN: readonly (readonly [
  grows: number,
  full: number,
  melts: number,
  gone: number,
  to: number,
])[] = [
  [2462, 2448, 2432, 2424, 14],
  [717.75, 717.0, 659.35, 659.0, 0],
  [645.25, 644.75, 635.4, 635.1, 0],
  // Too short to be seen at the pace of the story, so it is held for longer than it lasted.
  [580.7, 580, 579.4, 578.8, 48],
];
/** Ice that is this close to the equator grows by itself, within about 150 years. */
const RUNS_AWAY = 28;

function iceEdge(moment: number): number {
  for (const [grows, full, melts, gone, to] of FROZEN) {
    if (moment < -grows * M || moment > -gone * M) continue;
    const growing = from(moment, grows, full);
    const thaw = smooth(from(moment, melts, gone));
    const slow = 88 - (88 - Math.max(to, RUNS_AWAY)) * Math.min(1, growing / 0.72);
    const edge = slow - Math.max(0, slow - to) * smooth(ramp(growing, 0.72, 1));
    return edge + (95 - edge) * thaw;
  }
  return 95;
}

/** @param sinceImpact seconds since the asteroid hit: years from today are too coarse for that */
export function lookAt(moment: number, sinceImpact: number): EarthLook {
  const years = inYears(sinceImpact);
  const { cold } = aftermathAt(sinceImpact);
  const struck = sinceImpact > 0 ? ramp(years, 0.02, 0.8) * (1 - ramp(years, 5, 5e4)) : 0;
  const iceTo = iceEdge(moment);
  const frozen = 1 - ramp(iceTo, 5, 60);
  // It glows from its crashes, cools a little, is molten all over after the last one, and gets a crust.
  const crust = from(moment, 4480, 4478.6);
  const molten =
    moment < -4480 * M
      ? 0.45 +
        0.2 * from(moment, 4566, 4545) -
        0.2 * from(moment, 4530, 4500) +
        0.55 * from(moment, 4497, 4494)
      : 1 - 0.55 * ramp(moment + 4480 * M, 3e4, 1e6) - 0.45 * smooth(crust);
  const steam = 0.75 * ramp(moment + 4480 * M, 0, 2e5) + 0.25 * from(moment, 4479.4, 4478.8);
  const haze =
    smooth(from(moment, 2712, 2690)) * (1 - 0.75 * smooth(from(moment, 2650, 2600))) +
    0.5 * smooth(from(moment, 2590, 2560));
  const old = moment < -541 * M;
  const plants = 0.45 * from(moment, 470, 415) + 0.55 * from(moment, 400, 355) - 0.75 * struck;
  return {
    radius: radiusAt(moment),
    molten: Math.min(1, Math.max(0, molten)),
    steam: steam * (1 - 0.85 * smooth(from(moment, 4478, 4440))) * (1 - from(moment, 4300, 3900)),
    haze: haze * (1 - smooth(from(moment, 2530, 2500))),
    water: smooth(from(moment, 4478.6, 4474)),
    sea: shadeAt(SEAS, moment),
    air: shadeAt(AIRS, moment),
    islands:
      0.12 * from(moment, 4400, 4000) +
      0.4 * from(moment, 3400, 3150) +
      0.48 * from(moment, 2700, 2400),
    mapped: smooth(from(moment, OLDEST_MAP + 60, OLDEST_MAP)),
    iceTo,
    mapIce: old ? 0 : 1,
    antarctica: smooth(from(moment, 34, 33.6)),
    sheets: from(moment, 3, 2.5),
    sheet: iceMapAt(moment),
    plants: Math.max(0, plants),
    forest: from(moment, 392, 350),
    grass: from(moment, 26, 8),
    clouds: 0.62 - 0.4 * frozen + 0.2 * (1 - from(moment, 4400, 3800)),
    seaLevel: seaLevelAt(moment),
    dried: smooth(from(moment, 5.97, 5.6)) * (1 - smooth(from(moment, 5.36, 5.3))),
    warmer:
      -30 * cold +
      6 * from(moment, 56.02, 56) * (1 - from(moment, 55.95, 55.8)) -
      3 * iceAgeAt(moment),
    sahara: ramp(moment, -12_000, -10_000) * (1 - smooth(ramp(moment, -6000, -4700))),
    today: smooth(from(moment, 3.2, 2.6)),
    lights: ramp(moment, -140, -5),
  };
}

/** A mean of several looks, each with its weight. All weights together are 1. The first one names the map of the ice. */
export function meanLook(
  looks: readonly (readonly [look: EarthLook, weight: number])[],
): EarthLook {
  const mean = { ...looks[0][0] };
  for (const key of Object.keys(mean) as (keyof EarthLook)[]) {
    // The place on the sheet of the ice ages is no amount.
    if (key === 'sheet') continue;
    const sum = (of: (look: EarthLook) => number) =>
      looks.reduce((all, [look, weight]) => all + weight * of(look), 0);
    const value =
      typeof mean[key] === 'number'
        ? sum((look) => look[key] as number)
        : mean[key].map((_, i) => sum((look) => (look[key] as Vec3)[i]));
    Object.assign(mean, { [key]: value });
  }
  return mean;
}

/** Years from today, and seconds since the asteroid hit, at a second of the story. */
type When = (seconds: number) => readonly [moment: number, sinceImpact: number];

/**
 * The Earth freezes, thaws or is covered by lava within a blink of this story. So that nothing jumps, a picture is a
 * mean of what comes shortly before and after it: seconds of the story to both sides, and the weight of each.
 */
const SOFT_SECONDS = 1.8;
const TO_EACH_SIDE = 8;
const SOFTLY = Array.from({ length: 2 * TO_EACH_SIDE + 1 }, (_, i) => {
  // From the middle outwards: 0, 1, -1, 2, -2 and so on.
  const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
  const weight = Math.cos((step * Math.PI) / (2 * TO_EACH_SIDE + 2)) ** 2 / (TO_EACH_SIDE + 1);
  return [(step / TO_EACH_SIDE) * SOFT_SECONDS, weight] as const;
});

export const softLookAt = (seconds: number, when: When): EarthLook =>
  meanLook(SOFTLY.map(([aside, weight]) => [lookAt(...when(seconds + aside)), weight]));

/** Lava that covers a part of a continent within a short time. */
export interface LavaFlood {
  spot: SpotId;
  /** How far from there it reaches, km. */
  reach: number;
  /** How much of it has flowed out, how much of that still glows, and how much is not yet weathered and overgrown. */
  spread: number;
  heat: number;
  bare: number;
}

/**
 * When lava flowed, millions of years ago: Pu et al. 2022; Huang et al. 2022; Burgess & Bowring 2015; Davies et al. 2017;
 * Gaynor et al. 2022; Rocha et al. 2023; Schoene et al. 2019; Hofmann et al. 1997. The reach is that of a disc with
 * about the area it covered. Where it lay exactly is a sketch, and so is how long it stays bare.
 */
const FLOODS: readonly (readonly [
  spot: SpotId,
  reach: number,
  start: number,
  end: number,
  gone: number,
])[] = [
  ['franklin', 1260, 719.86, 718.6, 714],
  ['emeishan', 310, 260.55, 259.1, 256],
  ['siberian-traps', 1250, 252.25, 251.4, 243],
  ['atlantic-traps', 1780, 201.68, 200.9, 190],
  ['karoo', 400, 183.25, 182.9, 172],
  ['parana', 540, 134.6, 133.6, 124],
  ['deccan', 560, 66.45, 65.6, 60],
  ['ethiopia', 440, 30.5, 29.5, 25],
];
/** So many can be drawn at the same time: one after the other takes turns. */
export const FLOODS_SHOWN = 2;

/** The lava of a moment, and which of the turns it takes. */
export function lavaAt(moment: number): (LavaFlood & { turn: number }) | null {
  const i = FLOODS.findIndex(([, , start, , gone]) => moment >= -start * M && moment <= -gone * M);
  if (i < 0) return null;
  const [spot, reach, start, end, gone] = FLOODS[i];
  return {
    ...{ spot, reach, turn: i % FLOODS_SHOWN },
    spread: Math.sqrt(from(moment, start, (start + end) / 2)),
    heat: from(moment, start, start - 0.05) * (1 - from(moment, end, end - 0.6)),
    bare: 1 - smooth(from(moment, end, gone)),
  };
}

/** The same at a second of the story, flowing out and fading softly. One entry for each turn. */
export function softLavaAt(seconds: number, when: When): (LavaFlood | null)[] {
  const shown: (LavaFlood | null)[] = Array.from({ length: FLOODS_SHOWN }, () => null);
  for (const [aside, weight] of SOFTLY) {
    const flood = lavaAt(when(seconds + aside)[0]);
    if (!flood) continue;
    const { turn, spot, reach, spread, heat, bare } = flood;
    const sum = (shown[turn] ??= { spot, reach, spread: 0, heat: 0, bare: 0 });
    // It is spread as wide as it gets: only its cover comes and goes.
    sum.spread = Math.max(sum.spread, spread);
    sum.heat += weight * heat;
    sum.bare += weight * bare;
  }
  return shown;
}

/** A body that hits the Earth before the one that ended the age of the dinosaurs. */
export interface Strike {
  moment: number;
  /** A place on the maps, or longitude and latitude in ages without a map: an example. */
  at: SpotId | readonly [longitude: number, latitude: number];
  /** Width of the body, km, and how far around it the ground glows, as a share of the Earth's radius. */
  width: number;
  reach: number;
}

export const strikes: readonly Strike[] = [
  { moment: -4552 * M, at: [-28, 12], width: 900, reach: 0.5 },
  { moment: -4541 * M, at: [22, -20], width: 1300, reach: 0.6 },
  { moment: -4529 * M, at: [-12, 30], width: 1500, reach: 0.7 },
  { moment: -4512 * M, at: [30, 14], width: 1100, reach: 0.55 },
  { moment: -4500 * M, at: [-30, -16], width: 1300, reach: 0.6 },
  { moment: -4300 * M, at: [12, 18], width: 500, reach: 0.75 },
  { moment: -4170 * M, at: [-32, -14], width: 500, reach: 0.7 },
  { moment: -3260 * M, at: [14, 8], width: 45, reach: 0.5 },
  { moment: -2020 * M, at: [-10, -12], width: 22, reach: 0.22 },
  { moment: -1849 * M, at: [24, 16], width: 13, reach: 0.17 },
];
/** In seconds of the story: how long before it is seen to come, and how long it glows. Far slower than real. */
export const STRIKE_SECONDS = { before: 1.6, glows: 3.2 };
