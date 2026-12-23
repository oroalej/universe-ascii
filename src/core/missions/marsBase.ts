import type { BaseName } from '@/core/missions/moonBase.ts';

/** The Mars base next to the first Starship that lands there. Seconds count from the landing, as for the Moon base. */
export const MARS_BASE = {
  /** The first ships bring robots, which look for ice. */
  robots: 40,
  /** Ice and air become fuel. */
  fuel: 560,
  /** The first people, two years later or more. */
  crew: 1100,
  /** What SpaceX wants in the end. */
  city: 1700,
  end: 2340,
} as const;

/**
 * A place of the base as somebody sees it who looks at the first ship from the south-west: m to the right of it, which
 * is south-east, and m beyond it, which is north-east.
 */
export type Spot = readonly [right: number, beyond: number];

/** From there to m to the east and to the north. */
export const siteToGround = ([right, beyond]: Spot): [east: number, north: number] => [
  (right + beyond) * Math.SQRT1_2,
  (beyond - right) * Math.SQRT1_2,
];

/** What stands where. The arrangement is made up: only the first ship and the kinds of things are given. */
export const marsPlaces = {
  /**
   * Where cargo of the first ship reaches the ground: below the rails that come out of its hold. That side of it looks
   * 200 degrees from north over east.
   */
  foot: [5.5, -11.8],
  drill: [-72, -34],
  dish: [36, 26],
  crates: [-16, -37],
  /** Ice that lies open, and where excavators bring it. */
  pit: [-172, -64],
  hopper: [-122, 14],
  /** The plant that makes methane and oxygen. */
  plant: [-95, 45],
  /** Solar cells: the corner of a field that is nearest to the ship, how long its rows are, and how many. */
  fields: [
    { from: [135, -20], long: 130, rows: 12 },
    { from: [285, -20], long: 130, rows: 12 },
  ],
  /** Where the first people land, and where they come down to the ground. */
  crewPad: [-300, 340],
  crewFoot: [-287, 340],
  /** Another pad, closer than the ships before it. */
  nextPad: [262, 424],
  /** Their homes, with a round room in the middle. */
  homes: [62, 74],
  greenhouse: [124, 78],
  /** Where their rovers stand. */
  parked: [
    [34, 50],
    [92, 48],
  ],
  /** The first pads of the two long rows of ships, on both sides of the city. */
  rows: { right: [474, 30], left: [-424, 30], apart: 84 },
  /** Large greenhouses and round tanks of the city. */
  farm: [-196, 268],
  tanks: [-234, 46],
  /** The domes of the city: where, and how wide. */
  domes: [
    { at: [235, 222], radius: 66 },
    { at: [136, 300], radius: 40 },
    { at: [-186, 192], radius: 42 },
    { at: [366, 292], radius: 46 },
    { at: [-346, 176], radius: 34 },
  ],
} as const satisfies Record<string, unknown>;

/** A name over some spot of the base, so many m above the ground, and the seconds between which it is there. */
const name = (
  id: string,
  text: string,
  spot: Spot,
  high: number,
  [from, to]: readonly [from: number, to?: number],
): BaseName => ({ id, name: text, at: [high, ...siteToGround(spot)], from, to });

const { robots, crew, city } = MARS_BASE;
const { drill, dish, pit, plant, homes, greenhouse, farm, tanks, domes, rows } = marsPlaces;

/** Only a few at a time: each has its name while the film tells of it. */
export const marsBaseNames: readonly BaseName[] = [
  name('robots', 'Robots and cargo', marsPlaces.foot, 5, [robots + 80, 330]),
  name('drill', 'Ice drill', drill, 13, [320, crew]),
  name('first-cells', 'First solar cells', [80, -34], 4, [340, 700]),
  name('dish', 'Dish for calls to Earth', dish, 11, [440, 900]),
  name('second-ship', 'Second ship, 1 km away', [-420, 900], 57, [480, 760]),
  name('field', 'Solar field', [200, -80], 5, [760, city]),
  name('pit', 'Ice pit', pit, 4, [840, city]),
  name('plant', 'Fuel plant', [plant[0] - 2, plant[1]], 14, [900, city]),
  name('crew-ship', 'First people', marsPlaces.crewPad, 57, [crew, 1560]),
  name('homes', 'Homes under soil', homes, 9, [1340, 1900]),
  name('greenhouse', 'Greenhouses', greenhouse, 8, [1500, 1900]),
  name('dome', 'Glass dome', domes[0].at, 56, [1860]),
  name('tanks', 'Methane and oxygen', [tanks[0] - 28, tanks[1] + 15], 24, [1860]),
  name('farm', 'Farm', [farm[0] + 46, farm[1] + 34], 11, [1980]),
  name('rows', 'Rows of Starships', [rows.right[0], rows.right[1] + 3 * rows.apart], 57, [1980]),
  name('leaves', 'Back to Earth', rows.left, 57, [2040, 2180]),
];
