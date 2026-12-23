import { DEG } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * The Moon base next to the first Starship that lands there: what stands where, and when it comes. Seconds count from
 * the landing, in a film in which years of building go by in minutes.
 */
export const MOON_BASE = {
  /** The lift goes down with the first two astronauts. */
  steps: 60,
  /** The first years, 2029 to 2032. */
  outpost: 360,
  /** From 2032 on. */
  living: 1040,
  /** What SpaceX wants in the end. */
  goal: 1660,
  end: 2300,
} as const;

export interface BaseName {
  id: string;
  name: string;
  /** Up, east and north of the place where the first ship landed, m. */
  at: Readonly<Vec3>;
  /** Seconds after the landing between which it has its name. */
  from: number;
  to?: number;
}

/** Where the Sun stands on the day of the landing, degrees from north over east. Shadows point the other way. */
const SUN_AZIMUTH = 50;

/**
 * A place in the base, m: towards the Sun, and across that, to the south-east, where the Earth and the camera are.
 * Shadows here are 35 times as long as things are high, so what must not stand in the shade needs a lane of its own on
 * the second axis.
 */
export type Spot = readonly [sunward: number, across: number];

/** East and north of the first ship, m. */
export function fromSun([sunward, across]: Spot): [east: number, north: number] {
  const [sin, cos] = [Math.sin(SUN_AZIMUTH * DEG), Math.cos(SUN_AZIMUTH * DEG)];
  return [sunward * sin + across * cos, sunward * cos - across * sin];
}

/**
 * Where things stand. That is made up, as nobody has published a map of the base: NASA says that its parts will lie
 * apart from each other, "more akin to island chains than a single, dense base" (nasa.gov, "Volume 02: Moon Base", 2026,
 * page 8).
 */
export const PLACES = {
  /** Landers without a crew. The first one came before the people did, and is as far away as Surveyor 3 was. */
  pathfinder: [-150, 58],
  /** With the open rover, the drill, and the first solar mast. */
  landers: [
    [36, -57],
    [-72, 22],
    [-196, 14],
  ],
  /** Starships with cargo, next to the base as long as there are no pads. */
  rovers: [-222, -78],
  houses: [52, -128],
  module: [44, 36],
  inflatable: [80, 54],
  crane: [64, 10],
  radio: [-62, -50],
  drill: [-46, 35],
  masts: [
    [-150, -14],
    [-112, -36],
    [-20, -86],
    [-52, -104],
    [-98, -70],
    [-118, -122],
  ],
  /** NASA wants 1 km between the reactor and the people. */
  reactor: [-420, -900],
  /** Landing pads, more than 500 m away. */
  pads: [
    [-190, -560],
    [-430, -360],
    [110, -690],
    [-420, 330],
  ],
  halls: [
    [104, -196],
    [127, -177],
    [150, -158],
  ],
  /** Houses that robots print from dust. */
  printed: [
    [10, 84],
    [-18, 104],
    [38, 112],
  ],
  /** The first and the last of a row of tall solar masts. */
  field: [
    [-160, -160],
    [-330, -310],
  ],
  /** A tower with lamps, 100 m high. */
  tower: [-20, -162],
  /** Where the long track begins and ends. */
  driver: [
    [160, -216],
    [760, -930],
  ],
} as const satisfies Record<string, Spot | readonly Spot[]>;

/** When things come down, are built or opened, in seconds after the landing. The order follows NASA's three phases. */
export const COMES = {
  landers: [
    [372, 480],
    [428, 544],
    [505, 618],
  ],
  rovers: [545, 712],
  drill: 660,
  reactor: [860, 990],
  radiators: [1000, 1070],
  radio: [975, 1034],
  houses: [1045, 1185],
  module: [1240, 1400],
  cover: [1415, 1505],
  pads: [1150, 1385],
  inflatable: [1504, 1584],
  blueMoon: [1400, 1530],
  masts: [
    [730, 800],
    [968, 1036],
    [1405, 1475],
    [1505, 1575],
    [1405, 1475],
    [1505, 1575],
  ],
  lamps: [1480, 1545],
  halls: [1690, 1815],
  field: [1665, 1830],
  sails: [
    [1770, 1845],
    [1845, 1920],
  ],
  ships: [
    [1705, 1865],
    [1890, 2050],
    [2080, 2225],
  ],
  /** One of them leaves again. */
  leaves: [2130, 2290],
  tower: [1760, 1850],
  /** The long track is laid, and then used again and again. */
  driver: [1725, 1905],
  shots: 1935,
} as const;

const named = (
  id: string,
  name: string,
  [up, spot]: readonly [up: number, spot: Spot],
  ...[from, to]: [from: number, to?: number]
): BaseName => ({ id, name, at: [up, ...fromSun(spot)], from, ...(to && { to }) });

/** Each name comes when the thing is ready, and some go again before the next ones come. */
export const moonBaseNames: readonly BaseName[] = [
  named('robot-lander', 'Robot lander', [9, PLACES.pathfinder], MOON_BASE.outpost, 700),
  named('open-rover', 'Open rover', [4, PLACES.landers[0]], COMES.landers[0][1], 560),
  named('drill', 'Drill', [8, PLACES.drill], COMES.drill, 1100),
  named('cargo-starship', 'Cargo Starship', [56, PLACES.rovers], COMES.rovers[1], 1160),
  named('solar-mast', 'Solar mast', [18, PLACES.masts[0]], COMES.masts[0][1], 1300),
  named('radio-tower', 'Radio tower', [27, PLACES.radio], COMES.radio[1], MOON_BASE.goal),
  named('reactor', 'Reactor', [24, PLACES.reactor], COMES.radiators[1]),
  // Where it waits for the crew.
  named('pressurised-rover', 'Pressurised rover', [6, [8, 40]], 1062, 1610),
  named('landing-pad', 'Landing pad', [4, PLACES.pads[0]], COMES.pads[1], COMES.blueMoon[1]),
  named('habitation-module', 'Habitation module', [12, PLACES.module], COMES.module[1]),
  named('blue-moon', 'Blue Moon lander', [19, PLACES.pads[0]], COMES.blueMoon[1], 1900),
  named('inflatable-house', 'Inflatable house', [12, PLACES.inflatable], COMES.inflatable[1]),
  named('factory', 'Factory', [18, PLACES.halls[1]], COMES.halls[1]),
  named('lamp-tower', 'Lamp tower', [106, PLACES.tower], COMES.tower[1]),
  named('mass-driver', 'Mass driver', [14, [250, -323]], COMES.driver[1]),
  named('solar-field', 'Solar field', [37, [-245, -235]], COMES.sails[1][1]),
];
