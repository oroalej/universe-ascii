import { type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import { chanceAt } from '@/core/math/noise.ts';
import {
  type Landmark,
  landmarksStarship,
  lightningTowers,
  PAD_A,
  PAD_HEIGHT,
} from '@/core/missions/launchPad.ts';
import { LAUNCH, STARSHIP, TOWER } from '@/core/missions/starship.ts';
import { assemblyBuilding, hardstand, mound, otherPad } from '@/scene/launchPadModel.ts';
import type { Fire, LoosePart, MissionModel } from '@/scene/missionModels.ts';
import {
  along,
  beam,
  both,
  box,
  build,
  lathe,
  paint,
  sheet,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/**
 * Starship's pad and tower at Launch Complex 39A in Florida, as they stand at the end of 2026, in m: x is up from the
 * ground, y east and z north, and the middle of the launch mount is at y = z = 0. Built from what these tell:
 * - teslarati.com, "SpaceX begins stacking Florida Starship launch tower": 146 m high, of nine sections.
 * - spaceflightnow.com, 16 June 2022: 1000 feet east of the pad of Falcon 9. 18 December 2026: a booster on the mount.
 * - FAA, "Final EIS, SpaceX Starship at LC-39A", January 2026, volume I and appendix B.1: the mount on two buckets that
 *   lead the fire to two open sides, water from 5 s before the ignition on, and the areas of the tanks and the pond.
 * - nasaspaceflight.com, 23 July 2025: water tanks behind the tower, two rows of lying tanks east of the trench, nine
 *   pumps for oxygen and eight for methane between them. April, September and November 2025: buckets of welded pipes
 *   with a ridge between them, four legs, seven water tanks, six for oxygen. December 2024: the old ball for hydrogen
 *   now holds methane. January 2026: the arm for the ship. February 2026: the older tower without the arm for crews.
 * - pushdup.com, "Starship's Florida launch pads": sheets on the tower, a sloped roof over the winch, hoods over the
 *   plugs of the booster, 20 arms that hold it down, a blast wall, and drains beyond the trench.
 * - ediweekly.com, "Starship's catch glove": shorter arms, moved by electric motors.
 * - The older tower is 347 feet high with its mast, and the old water tower 290 feet: grokipedia.com, "Kennedy Space
 *   Center Launch Complex 39A".
 *
 * No plan of the pad is public. So these are estimated or made up: that the tower is west of the mount and the trench
 * goes from north to south, their distance, the heights of the mount and of the mound around it, the length of the
 * arms, sizes and exact places of tanks, pond, roads, lamps, sheds and the hangar, and most colors.
 */
const BLACK: Triple = [0.1, 0.1, 0.115];
const DARK: Triple = [0.19, 0.2, 0.225];
const STEEL: Triple = [0.42, 0.44, 0.48];
const LIGHT: Triple = [0.7, 0.72, 0.76];
const YELLOW: Triple = [0.95, 0.72, 0.12];
const CONCRETE: Triple = [0.7, 0.69, 0.65];
const LAMP: Triple = [3.4, 3.1, 2.4];
const SOOT: Triple = [0.2, 0.18, 0.17];
const RUST: Triple = [0.5, 0.4, 0.33];
/** Pipes with water. */
const WATER: Triple = [0.3, 0.46, 0.62];

/** From the mount to the middle of the tower, and half the width of that, m. */
const AWAY = 27;
const HALF = 6.1;
/** Heights of the tower: its feet, and its top. */
const [FEET, TOP] = [9, 146];

/** A bar with four sides and open ends, for the many that are only seen from afar. */
function strut(from: Triple, to: Triple, width: number, color: Triple): BufferGeometry {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const round = width / Math.SQRT2;
  const bar = new CylinderGeometry(round, round, long, 4, 1, true);
  return paint(along(bar.rotateY(Math.PI / 4).rotateZ(-Math.PI / 2), from, to), color, [0, 0, 0]);
}

/** Parts that are laid out with the tower towards +z, turned to where it really stands. */
const aimed = (parts: BufferGeometry[]): BufferGeometry[] =>
  parts.map((part) => part.rotateX(-TOWER.azimuth * DEG));

/** Four legs with cross beams on every level, open so that light comes through. */
function lattice(
  [y0, z0]: readonly [number, number],
  [from, to]: readonly [number, number],
  {
    half,
    levels,
    legs,
    bars,
    color,
    bar,
  }: {
    half: number;
    levels: number;
    legs: number;
    bars: number;
    color: Triple;
    bar: Triple;
  },
): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const step = (to - from) / levels;
  corners.forEach(([a, b], i) => {
    const [c, d] = corners[(i + 1) % 4];
    const [y, z, y2, z2] = [y0 + a * half, z0 + b * half, y0 + c * half, z0 + d * half];
    parts.push(strut([from, y, z], [to, y, z], legs, color));
    for (let k = 0; k < levels; k++) {
      const [x, next] = [from + k * step, from + (k + 1) * step];
      const middle: Triple = [next, (y + y2) / 2, (z + z2) / 2];
      parts.push(
        strut([next, y, z], [next, y2, z2], 1.1 * bars, color),
        // Two bars that meet in the middle of the beam above them, and a thin beam across.
        strut([x, y, z], middle, bars, bar),
        strut([x, y2, z2], middle, bars, bar),
        strut([x + step / 2, y, z], [x + step / 2, y2, z2], 0.55 * bars, bar),
      );
    }
  });
  return parts;
}

/** Height of the rails on which the catch fins of the booster rest, m: its pins are at 64 to 65 m above its engines. */
const RAIL = TOWER.caught + 64.2;
/** Where the arms turn on their carriage, how long they are, and how wide each of them is, m. */
const ARMS = { hinge: AWAY - HALF - 1.6, side: 6.1, long: 25, wide: 2, open: 40 * DEG } as const;
/** The arm that fills the ship meets it 3 m above the lower edge of its skirt. */
const SHIP_ARM = TOWER.mount + STARSHIP.booster + 3.05;

/** Stairs that go back and forth, a lift, pipes and lamps inside of the tower and along it. */
function inside(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const back = AWAY + 3.4;
  const flight = 4.1;
  const flights = Math.floor((TOP - 6 - FEET) / flight);
  for (let i = 0; i < flights; i++) {
    const [x, side] = [FEET + i * flight, i % 2 ? 1 : -1];
    parts.push(
      strut([x, side * 4, back], [x + flight, -side * 4, back], 0.5, STEEL),
      strut(
        [x + 1.1, side * 4, back + 0.7],
        [x + flight + 1.1, -side * 4, back + 0.7],
        0.14,
        LIGHT,
      ),
      box([0.16, 1.6, 2.4], [x + flight, -side * 4.7, back], STEEL),
    );
    // Floors of steel grating around the shaft of the lift.
    if (i % 2 === 0) parts.push(box([0.14, 11.4, 3.2], [x + flight, 0, AWAY + 4], DARK));
    if (i % 4 === 1) {
      parts.push(
        ...both((side) => [box([0.5, 0.9, 0.5], [x, side * (HALF + 0.5), AWAY - HALF + 1], LAMP)]),
      );
    }
  }
  for (const [y, z] of [
    [-1.4, -2],
    [1.4, -2],
    [1.4, 0.8],
    [-1.4, 0.8],
  ]) {
    parts.push(strut([0, y, AWAY + z], [TOP - 4, y, AWAY + z], 0.28, STEEL));
  }
  // The car of the lift, and what brings cold oxygen, methane and water up to the arm.
  parts.push(box([3, 2.5, 2.5], [31, 0, AWAY - 0.6], YELLOW));
  [
    [0.95, WHITE],
    [0.8, LIGHT],
    [0.45, STEEL],
    [0.45, LIGHT],
  ].forEach(([width, color], i) => {
    const z = AWAY - 3.8 + 1.5 * i;
    parts.push(
      strut([1, HALF + 0.9, z], [SHIP_ARM - 2, HALF + 0.9, z], width as number, color as Triple),
    );
  });
  return parts;
}

/** Sheets of steel on the lower part of the tower, which it got in 2026, with doors and gaps. */
function cladding(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const out = HALF + 0.75;
  const [levels, high] = [4, (TOP - 5 - FEET) / 17];
  for (let i = 0; i < levels; i++) {
    for (let k = 0; k < 5; k++) {
      const at = -HALF + 1.55 + 2.4 * k;
      const x = FEET + (i + 0.5) * high;
      const tone = 0.34 + 0.1 * chanceAt(i, k, 61);
      const color: Triple = [tone, 1.02 * tone, 1.08 * tone];
      // The side of the pipes stays open, and so do some fields of the others.
      if (chanceAt(i, k, 62) > 0.12)
        parts.push(box([high - 0.5, 2.2, 0.14], [x, at, AWAY - out], color));
      if (chanceAt(i, k, 63) > 0.2)
        parts.push(box([high - 0.5, 0.14, 2.2], [x, -out, AWAY + at], color));
      if (chanceAt(i, k, 64) > 0.3)
        parts.push(box([high - 0.5, 2.2, 0.14], [x, at, AWAY + out], color));
    }
  }
  return parts;
}

/** Chains of links that carry the cables to the carriage and to the arm of the ship, and hoses that hang through. */
function hanging(): BufferGeometry[] {
  const front = AWAY - HALF - 1.2;
  const parts: BufferGeometry[] = [];
  const line = (places: readonly Triple[], width: number, color: Triple) =>
    parts.push(...places.slice(1).map((place, i) => strut(places[i], place, width, color)));
  line(
    [
      [RAIL - 8, -3.9, front],
      [52, -3.9, front],
      [49.6, -3.6, front - 0.5],
      [49.6, -3, front - 0.5],
      [52, -2.7, front],
      [69, -2.7, front],
    ],
    0.6,
    BLACK,
  );
  for (const [y, width] of [
    [3.2, 0.42],
    [4, 0.34],
    [4.7, 0.28],
  ]) {
    line(
      [0, 1, 2, 3, 4, 5].map((k): Triple => {
        const s = k / 5;
        return [SHIP_ARM - 7 + 6 * s - 9 * s * (1 - s), y + 1.4 * s, front - 0.4 - 0.6 * s];
      }),
      width,
      WHITE,
    );
  }
  return parts;
}

/** The roof with the wheels over which the cables of the arms run, a mast against lightning, and lamps for aircraft. */
function roof(): BufferGeometry[] {
  const { hinge } = ARMS;
  const rope = (from: Triple, to: Triple) => strut(from, to, 0.24, BLACK);
  return [
    box([0.4, 2 * HALF + 2, 2 * HALF + 3], [TOP - 5, 0, AWAY], DARK),
    ...both((side) => [
      strut([TOP - 3.7, side * 7, 19], [TOP - 3.7, side * 7, 35], 0.16, YELLOW),
      box([3.6, 1.2, 15], [TOP - 3, side * 2.6, AWAY - 1], DARK),
      tube('y', 0.5, 3, [TOP - 1.6, side * 2.6, hinge + 0.7], STEEL),
      tube('y', 0.5, 3, [TOP - 1.6, side * 2.6, AWAY + 6.4], STEEL),
      // Down to the carriage in front, and to the winch behind.
      ...[-0.5, 0.5].flatMap((y) => [
        rope([TOP - 1, side * 2.6 + y, hinge - 0.8], [RAIL + 1, side * 2.6 + y, hinge - 0.8]),
        rope([TOP - 1, side * 2.6 + y, AWAY + 7.9], [PAD.top + 7, side * 1.4 + y, AWAY + 8.6]),
      ]),
    ]),
    strut([TOP - 3, 0, AWAY + 2], [TOP + 8, 0, AWAY + 2], 0.5, LIGHT),
    strut([TOP + 8, 0, AWAY + 2], [TOP + 12, 0, AWAY + 2], 0.2, WHITE),
    // The winch is in a house with a sloping roof against what the engines throw at it.
    box([5, 8, 6], [PAD.top + 2.5, 0, AWAY + 10.5], LIGHT),
    solid(
      [-4.6, 4.6].flatMap((y) => [
        [PAD.top + 5, y, AWAY + 7] as const,
        [PAD.top + 8.4, y, AWAY + 7] as const,
        [PAD.top + 5, y, AWAY + 15] as const,
      ]),
      STEEL,
    ),
    ...both((side) =>
      [-1, 1].map((z) =>
        box(
          [FEET - PAD.top + 0.6, 3.8, 3.8],
          [(FEET + PAD.top) / 2, side * HALF, AWAY + z * HALF],
          CONCRETE,
        ),
      ),
    ),
  ];
}

/** What holds the arms: it reaches around three sides of the tower, and runs up and down on its legs. */
function carriage(): BufferGeometry[] {
  const { hinge, side: out } = ARMS;
  const [low, high] = [RAIL - 8.6, RAIL - 0.6];
  const front = AWAY - HALF - 0.9;
  return [
    ...[low, high].flatMap((x) => [
      strut([x, -out - 1.4, front], [x, out + 1.4, front], 1.3, DARK),
      ...both((side) => [
        strut([x, side * (HALF + 1.3), front], [x, side * (HALF + 1.3), AWAY + HALF], 1, DARK),
      ]),
    ]),
    ...both((side) => [
      strut([low, side * out, front], [high, side * out, front], 1.6, DARK),
      strut([low, side * 2.6, front], [high, side * 2.6, front], 1, STEEL),
      strut([low, side * 2.6, front], [high, side * out, front], 0.7, STEEL),
      strut(
        [low, side * (HALF + 1.3), AWAY + HALF],
        [high, side * (HALF + 1.3), front],
        0.7,
        STEEL,
      ),
      strut(
        [low, side * (HALF + 1.3), front],
        [high, side * (HALF + 1.3), AWAY + HALF],
        0.7,
        STEEL,
      ),
      // The pins on which the arms turn.
      tube('x', high - low + 1, 1.1, [(high + low) / 2, side * out, hinge], LIGHT),
      box([0.5, 1.2, 1.2], [high + 1, side * out, hinge], YELLOW),
    ]),
  ];
}

/** One of the two arms, from the pin at its end to its tip: a truss with a rail on top for the fins of the booster. */
function catchArm(side: 1 | -1): BufferGeometry[] {
  const { long, wide } = ARMS;
  const half = wide / 2;
  const parts: BufferGeometry[] = [];
  /** Height of its lower edge: the arm is thinner at its tip. */
  const low = (s: number) => -4.4 + 1.9 * Math.max(0, (s - 0.35) / 0.65);
  const steps = 9;
  for (const y of [-half, half]) {
    parts.push(
      strut([-0.35, y, 0], [-0.35, y, -long], 0.62, DARK),
      strut([low(0), y, 0], [low(0.35), y, -0.35 * long], 0.62, DARK),
      strut([low(0.35), y, -0.35 * long], [low(1), y, -long], 0.62, DARK),
    );
    for (let k = 0; k < steps; k++) {
      const [s, next] = [k / steps, (k + 1) / steps];
      const up = k % 2 === 0;
      parts.push(
        strut(
          [up ? low(s) : -0.35, y, -s * long],
          [up ? -0.35 : low(next), y, -next * long],
          0.34,
          STEEL,
        ),
        strut([low(next), y, -next * long], [-0.35, y, -next * long], 0.3, STEEL),
      );
    }
  }
  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    parts.push(strut([low(s), -half, -s * long], [low(s), half, -s * long], 0.36, STEEL));
  }
  parts.push(
    // A walkway with a rail on the outside, and lamps below it.
    box([0.12, 0.9, long - 1], [-1.6, side * (half + 0.6), -long / 2], STEEL),
    strut([-0.5, side * (half + 1), -0.5], [-0.5, side * (half + 1), 0.5 - long], 0.12, YELLOW),
    ...[0.2, 0.5, 0.8].map((s) => box([0.3, 0.5, 0.5], [low(s) - 0.4, 0, -s * long], LAMP)),
    // The rail on which the fins come down, on springs.
    box([0.34, 1.1, 0.62 * long], [-0.02, 0, -0.66 * long], LIGHT),
    ...Array.from({ length: 7 }, (_, k) =>
      box([0.4, 1.5, 0.4], [-0.22, 0, -(0.38 + 0.093 * k) * long], YELLOW),
    ),
    // Pads that push the hull into the middle.
    ...[-0.62, -0.78, -0.92].map((s) =>
      box([1.4, 0.42, 1.5], [-1.3, -side * (half + 0.18), s * long], BLACK),
    ),
    // What closes it: a thick cylinder with a bright rod.
    strut([-2.6, -side * 3, 0.6], [-2.6, -side * 1.6, -3.6], 0.8, STEEL),
    strut([-2.6, -side * 1.6, -3.6], [-2.6, -side * half, -6.4], 0.45, WHITE),
    box([4.6, 2.2, 1.6], [-2.4, 0, -0.2], DARK),
  );
  return parts;
}

/** From 0 to 1 between two moments, gently at both ends. */
const eased = (value: number, from: number, to: number): number => {
  const s = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return s * s * (3 - 2 * s);
};

/** The arms begin to close so many s before they hold the booster. */
const CLOSES = 6;

/** How far the arms are open, 0 to 1. */
function openAt(t: number): number {
  return 1 - eased(t, LAUNCH.caught - CLOSES, LAUNCH.caught);
}

const turnedBy = -TOWER.azimuth * DEG;
/** A place with the tower towards +z, turned to where that really stands. */
const placed = (x: number, y: number, z: number): Triple => [
  x,
  y * Math.cos(turnedBy) - z * Math.sin(turnedBy),
  y * Math.sin(turnedBy) + z * Math.cos(turnedBy),
];

/** The two arms that catch the booster below its fins. Seconds count from the start of the look. */
const catchArms = (): LoosePart[] =>
  ([1, -1] as const).map((side) => ({
    geometry: build(catchArm(side)).hull,
    move: (mesh, age) => {
      const open = openAt(age - LAUNCH.countdown);
      mesh.position.set(...placed(RAIL, side * ARMS.side, ARMS.hinge));
      mesh.rotation.set(turnedBy + side * ARMS.open * open, 0, 0);
      return true;
    },
  }));

/** The arm through which the ship is filled. */
function shipArm(): BufferGeometry[] {
  const long = AWAY - HALF - 4.9;
  const parts: BufferGeometry[] = [];
  const steps = 6;
  for (const y of [-1, 1]) {
    for (const x of [-0.95, 0.95])
      parts.push(strut([x, y, 0], [0.8 * x, 0.8 * y, -long], 0.34, DARK));
    for (let k = 0; k < steps; k++) {
      const [z, next] = [(-long * k) / steps, (-long * (k + 1)) / steps];
      const up = k % 2 ? 0.95 : -0.95;
      parts.push(strut([up, y, z], [-up, 0.95 * y, next], 0.22, STEEL));
    }
  }
  parts.push(
    beam([0.3, -0.45, 0], [0.2, -0.4, -long], 0.62, WHITE),
    beam([0.3, 0.45, 0], [0.2, 0.4, -long], 0.5, LIGHT),
    box([2.6, 2.6, 1.2], [0, 0, 0.4 - long], LIGHT),
    box([1.1, 1, 0.8], [0, 0, -0.3 - long], BLACK),
    box([0.1, 1.9, long - 1], [-1, 0, -long / 2], STEEL),
    strut([1.6, 1.1, -0.4], [1.4, 0.9, 0.4 - long], 0.12, YELLOW),
  );
  return parts;
}

const armOfShip = (): LoosePart => ({
  geometry: build(shipArm()).hull,
  move: (mesh, age) => {
    // Lets go as the engines light, and is out of the way before the fins come past.
    const swung = eased(age - LAUNCH.countdown, -0.6, 4.6);
    mesh.position.set(...placed(SHIP_ARM, HALF, AWAY - HALF - 0.6));
    // Its pin is at a corner of the tower.
    mesh.rotation.set(turnedBy - Math.atan(HALF / (AWAY - HALF - 4.9)) + 2.1 * swung, 0, 0);
    return true;
  },
});

/** The hard ground of the pad, which stands on a mound here so that the trench below the mount can be seen, m. */
const PAD = { top: 6, south: -64, north: 64, west: 78, east: -46 } as const;
/** Half the width of the trench, where its ramps begin, and where they end at the height of the pad, m. */
const TRENCH = { half: 10.5, ramp: 23, end: 44 } as const;
/** The deck of the launch mount: its upper side, how thick it is, half its width, and the hole for the engines, m. */
const DECK = { top: TOWER.mount + 2.1, thick: 3.4, half: 12, hole: 5.7 } as const;

/** A flat piece of ground between corners, some m high, on the axes of the parts next to it. */
const flat = (corners: readonly (readonly [number, number])[], top: number, color: Triple) =>
  sheet(
    corners.map(([y, z]) => [top, y, z] as const),
    color,
  );

/** The mound, with the trench through it, and slabs of concrete in slightly different tones on top. */
function padGround(): BufferGeometry[] {
  const { top, south, north, west, east } = PAD;
  const { half, ramp, end } = TRENCH;
  const heights = [top, 0] as const;
  const slab = (i: number, j: number): Triple => {
    const tone = 0.9 + 0.2 * chanceAt(i, j, 5);
    return [0.68 * tone, 0.67 * tone, 0.63 * tone];
  };
  const parts = [
    mound([south, north], [half, west], [14, 14, 0, 14], CONCRETE, heights),
    mound([south, north], [east, -half], [14, 14, 14, 0], CONCRETE, heights),
    ...both((side) => [
      mound(
        side > 0 ? [end, north] : [south, -end],
        [-half, half],
        side > 0 ? [0, 14, 0, 0] : [14, 0, 0, 0],
        CONCRETE,
        heights,
      ),
      // The ramp that leads the fire upwards, black from it, and a drain behind its upper end.
      sheet(
        [
          [0.4, side * ramp, -half],
          [0.4, side * ramp, half],
          [top + 0.05, side * end, half],
          [top + 0.05, side * end, -half],
        ],
        [0.36, 0.34, 0.32],
      ),
      box([0.1, 1.6, 2 * half + 6], [top + 0.06, side * (end + 3), 0], DARK),
      // Walls of the trench, with a yellow rail on top.
      strut(
        [top + 1.1, -end, side * (half + 0.6)],
        [top + 1.1, end, side * (half + 0.6)],
        0.18,
        YELLOW,
      ),
    ]),
    box([0.4, 2 * ramp, 2 * half], [0.2, 0, 0], SOOT),
  ];
  const tile = 14;
  for (let y = south; y < north; y += tile) {
    for (let z = east; z < west; z += tile) {
      const middle = [y + tile / 2, z + tile / 2];
      const [y1, z1] = [Math.min(north, y + tile - 0.5), Math.min(west, z + tile - 0.5)];
      if (Math.abs(middle[0]) < end + 7 && Math.abs(middle[1]) < half + 6) continue;
      parts.push(
        flat(
          [
            [y, z],
            [y1, z],
            [y1, z1],
            [y, z1],
          ],
          top + 0.08,
          slab(y + 200, z + 200),
        ),
      );
    }
  }
  return parts;
}

/** Steel pipes, bent into two buckets with a ridge between them, which turn the fire of 33 engines to both sides. */
function flameBuckets(): BufferGeometry[] {
  const { half, ramp } = TRENCH;
  const steps = 8;
  const at = (s: number): readonly [number, number] => {
    // Down from the ridge, and up again where it leaves.
    const turn = s * 1.9;
    return [
      0.9 +
        6.4 * (1 - Math.sin(Math.min(turn, Math.PI / 2))) +
        1.5 * Math.max(0, turn - Math.PI / 2) ** 2 * 6,
      0.4 + 17 * (1 - Math.cos(turn)) * 0.76,
    ];
  };
  return both((side) => {
    const parts: BufferGeometry[] = [];
    for (let k = 0; k < steps; k++) {
      const [[x, y], [x2, y2]] = [at(k / steps), at((k + 1) / steps)];
      parts.push(
        sheet(
          [
            [x, side * y, -half],
            [x2, side * y2, -half],
            [x2, side * y2, half],
            [x, side * y, half],
          ],
          k % 2 ? STEEL : [0.36, 0.33, 0.31],
        ),
      );
      for (let i = 0; i < 9; i++) {
        const z = -half + 1.2 + (i * (2 * half - 2.4)) / 8;
        parts.push(
          strut([x + 0.15, side * y, z], [x2 + 0.15, side * y2, z], 0.5, i % 2 ? RUST : STEEL),
        );
      }
    }
    parts.push(tube('z', 2 * half, 1.5, [1.2, side * (ramp + 3), 0], WATER));
    return parts;
  });
}

/** The mount: a thick deck on four legs over the trench, with a hole for the engines and 20 arms that hold the booster. */
function launchMount(): BufferGeometry[] {
  const { top, thick, half, hole } = DECK;
  const middle = top - thick / 2;
  const wall = half - hole;
  const parts: BufferGeometry[] = [
    ...both((side) => [
      box(
        [thick, 2 * half, wall - 0.6],
        [middle, 0, side * (hole + 0.6 + (wall - 0.6) / 2)],
        STEEL,
      ),
      box(
        [thick, wall - 0.6, 2 * hole + 1.2],
        [middle, side * (hole + 0.6 + (wall - 0.6) / 2), 0],
        STEEL,
      ),
      // Stiff ribs on its sides, and the pipes that bring water to it.
      ...[-10, -6, -2, 2, 6, 10].flatMap((a) => [
        box([thick, 0.5, 0.5], [middle, a, side * (half + 0.2)], DARK),
        box([thick, 0.5, 0.5], [middle, side * (half + 0.2), a], DARK),
      ]),
      tube('z', 2 * half + 2, 1.1, [top - 0.9, side * (half + 1), 0], WATER),
      tube('y', 2 * half + 2, 1.1, [top - 2.4, 0, side * (half + 1)], WATER),
      strut(
        [PAD.top, side * (half + 1), -half - 1],
        [top - 0.9, side * (half + 1), -half - 1],
        1.1,
        WATER,
      ),
      strut(
        [PAD.top, side * (half + 1), half + 1],
        [top - 0.9, side * (half + 1), half + 1],
        1.1,
        WATER,
      ),
      // Four legs beside the trench, with cross beams along it.
      ...[-1, 1].map((z) =>
        box(
          [top - thick - 1, 3.2, 2.6],
          [(top - thick + 1) / 2, side * 9.6, z * 12],
          [0.34, 0.35, 0.38],
        ),
      ),
      strut([PAD.top + 0.5, -9.6, side * 12], [top - thick, 9.6, side * 12], 0.8, DARK),
      strut([PAD.top + 0.5, 9.6, side * 12], [top - thick, -9.6, side * 12], 0.8, DARK),
      // Rails, stairs and lamps on the deck.
      strut([top + 1.1, -half, side * half], [top + 1.1, half, side * half], 0.13, YELLOW),
      strut([top + 1.1, side * half, -half], [top + 1.1, side * half, half], 0.13, YELLOW),
      ...[-1, 1].map((z) =>
        box([1.6, 0.6, 0.6], [top + 0.8, side * (half - 0.8), z * (half - 0.8)], LAMP),
      ),
    ]),
    // The inside of the hole.
    lathe(
      [
        [top - thick - 0.6, hole + 1.1],
        [top - 1, hole + 0.5],
        [top + 0.35, hole + 0.2],
      ].reverse() as [number, number][],
      SOOT,
      40,
    ),
    // The round plate that is cooled with water.
    ...Array.from({ length: 20 }, (_, i) => {
      const [a, b] = [i, i + 1].map((k) => (k * Math.PI) / 10);
      const ring = (angle: number, r: number): Triple => [
        top + 0.12,
        r * Math.cos(angle),
        r * Math.sin(angle),
      ];
      return sheet(
        [ring(a, hole + 0.3), ring(a, 10.6), ring(b, 10.6), ring(b, hole + 0.3)],
        i % 2 ? LIGHT : [0.6, 0.62, 0.66],
      );
    }),
  ];
  for (let i = 0; i < 20; i++) {
    const angle = ((i + 0.5) * Math.PI) / 10;
    const clamp = [
      box([1.3, 0.75, 1.5], [top + 0.7, 0, hole + 1.1], DARK),
      box([0.5, 0.6, 0.9], [top + 1.45, 0, hole + 0.1], YELLOW),
    ];
    parts.push(...clamp.map((part) => part.rotateX(-angle)));
  }
  return parts;
}

/** Between the mount and the tower: a clad building with its roof level with the deck, full of valves and pipes. */
function serviceStructure(): BufferGeometry[] {
  const { top, half } = DECK;
  const [near, far] = [half + 1.6, AWAY - HALF - 2.6];
  const middle = (near + far) / 2;
  const high = top - PAD.top;
  const parts = [
    box([high, 21, far - near], [PAD.top + high / 2, 0, middle], LIGHT),
    box([0.3, 22, far - near + 1], [top + 0.05, 0, middle], STEEL),
    box([0.24, 5, 2.4], [top, 0, near - 0.8], STEEL),
  ];
  for (let i = 0; i < 14; i++) {
    const y = -9.9 + (i * 19.8) / 13;
    parts.push(
      ...[near, far].map((z) =>
        box([high, 0.2, 0.2], [PAD.top + high / 2, y, z], [0.5, 0.52, 0.56]),
      ),
    );
  }
  parts.push(
    ...both((side) => [
      box([3.4, 0.2, 3], [PAD.top + 1.8, side * 10.55, middle], DARK),
      strut([top + 1.2, side * 11, near], [top + 1.2, side * 11, far], 0.13, YELLOW),
      // Steps up to its roof.
      strut([PAD.top, side * 12.4, far + 1], [top, side * 12.4, near - 1], 1, STEEL),
    ]),
  );
  return parts;
}

/** The two plugs that fill the booster, each below a hood that closes when it leaves. */
const boosterPlug = (side: 1 | -1): LoosePart => ({
  geometry: build([
    box([2.5, 2.7, 2.6], [1.25, 0, 0.6], [0.82, 0.83, 0.86]),
    box([0.5, 2.9, 3.6], [2.7, 0, 0.4], LIGHT),
    box([1.7, 2, 1.1], [1, 0, -0.9], side > 0 ? [0.55, 0.62, 0.72] : [0.7, 0.55, 0.42]),
    box([1.9, 0.3, 0.3], [0.95, side * 1.4, -0.9], YELLOW),
  ]).hull,
  move: (mesh, age) => {
    const back = 2.6 * eased(age - LAUNCH.countdown, -0.4, 1.3);
    mesh.position.set(...placed(DECK.top + 0.2, side * 2.6, 6.7 + back));
    mesh.rotation.set(turnedBy, 0, 0);
    return true;
  },
});
/** A tank that lies on saddles, with round ends, along y or along z. */
function lyingTank(
  way: 'y' | 'z',
  [x, y, z]: Triple,
  [long, wide]: readonly [number, number],
  color: Triple,
): BufferGeometry[] {
  const r = wide / 2;
  const half = long / 2;
  const end = [0.35, 0.7, 0.92, 1] as const;
  const profile = [
    [-half - 0.42 * r, 0.01],
    ...end.map((s) => [-half - 0.42 * r * Math.sqrt(1 - s * s), s * r] as const),
    ...[...end].reverse().map((s) => [half + 0.42 * r * Math.sqrt(1 - s * s), s * r] as const),
    [half + 0.42 * r, 0.01],
  ] as const;
  const turn = (part: BufferGeometry) =>
    (way === 'y' ? part.rotateZ(Math.PI / 2) : part.rotateY(-Math.PI / 2)).translate(x, y, z);
  const saddle = (at: number) =>
    way === 'y'
      ? box([x - 0.4 * r, 0.8, 1.5 * r], [(x - 0.4 * r) / 2, y + at, z], CONCRETE)
      : box([x - 0.4 * r, 1.5 * r, 0.8], [(x - 0.4 * r) / 2, y, z + at], CONCRETE);
  return [
    turn(lathe(profile, color, 18)),
    ...[-0.62, 0, 0.62].map((s) => turn(tube('x', 0.25, wide + 0.16, [s * half, 0, 0], STEEL))),
    ...[-0.62, 0.62].map((s) => saddle(s * half)),
    // Pipes and valves at one end.
    turn(box([0.9, 1.6, 1], [half + 0.4 * r + 0.3, 0, 0], STEEL)),
  ];
}

/** The tanks with water behind the tower, which nitrogen presses to the mount through thick pipes. */
function waterFarm(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const base = PAD.top;
  for (let i = 0; i < 7; i++) {
    const y = -27 + 9 * i;
    parts.push(
      ...lyingTank('z', [2.7, y, 61], [20, 4.4], WHITE).map((part) => part.translate(base, 0, 0)),
      strut([base + 0.9, y, 49], [base + 0.9, y, 46.4], 0.9, WATER),
      box([2.2, 2.2, 2.6], [base + 1.1, y + 4.4, 49], i % 2 ? LIGHT : STEEL),
    );
  }
  return [
    ...parts,
    strut([base + 0.9, -31, 46.4], [base + 0.9, 31, 46.4], 1.5, WATER),
    ...both((side) => [
      strut([base + 0.9, side * 17, 46.4], [base + 0.9, side * 17, 13], 1.5, WATER),
      strut([base + 0.9, side * 17, 13], [base + 0.9, side * 13, 13], 1.5, WATER),
      // Bottles with gas under pressure.
      ...[0, 1, 2, 3, 4].map((k) =>
        tube('x', 9, 1.5, [base + 4.5, side * 40, 50 + 2.4 * k], LIGHT),
      ),
    ]),
  ];
}

/** Two rows of tanks to the east with pumps in between, and the wall that shields them from the engines. y east, z north. */
function tankFarm(): BufferGeometry[] {
  const [middle, low, long, wide] = [80, 0.5, 30, 6] as const;
  const parts: BufferGeometry[] = [
    flat(
      [
        [56, -98],
        [106, -98],
        [106, 66],
        [56, 66],
      ],
      0.42,
      [0.62, 0.61, 0.57],
    ),
  ];
  const row = (from: number, color: Triple, stripe: Triple) => {
    for (let i = 0; i < 6; i++) {
      const z = from + 8.4 * i;
      parts.push(
        ...lyingTank('y', [4.6, middle, z], [long, wide], color),
        box([0.9, 0.2, 2.2], [4.6, middle - long / 2 - 1.6, z], stripe),
        strut([1.4, middle - 19, z], [1.4, middle - 21.5, z], 0.6, WHITE),
      );
    }
    parts.push(
      strut([1.4, middle - 21.5, from - 2], [1.4, middle - 21.5, from + 44], 0.9, WHITE),
      strut([8.6, middle, from - 2], [8.6, middle, from + 44], 0.35, STEEL),
    );
  };
  row(-90, WHITE, [0.3, 0.45, 0.85]);
  row(14, [0.86, 0.87, 0.9], [0.9, 0.4, 0.14]);
  // Pumps in two rows, and round coolers next to them.
  for (let i = 0; i < 9; i++) {
    const y = middle - 15 + 3.8 * i;
    parts.push(
      box([1.9, 2, 3.4], [low + 1, y, -33], STEEL),
      tube('x', 2.4, 1.1, [low + 1.6, y, -29.6], [0.3, 0.45, 0.85]),
    );
    if (i < 8) {
      parts.push(
        box([1.9, 2, 3.4], [low + 1, y, 0], STEEL),
        tube('x', 2.4, 1.1, [low + 1.6, y, -3.4], [0.9, 0.4, 0.14]),
      );
    }
  }
  for (const z of [-24, -17, -10]) {
    parts.push(...lyingTank('y', [3, middle - 4, z], [15, 3.6], [0.72, 0.75, 0.8]));
  }
  // Pipes from there to the mount and the tower, on low frames.
  for (const [k, color] of [WHITE, LIGHT, WHITE, STEEL].entries()) {
    const z = -20 + 1.5 * k;
    parts.push(
      strut([1.6, 58, z], [1.6, 47, z], 0.75, color),
      strut([1.6, 47, z], [PAD.top + 1.2, 34, z], 0.75, color),
      strut([PAD.top + 1.2, 34, z], [PAD.top + 1.2, 16, z], 0.75, color),
    );
  }
  // The wall, of steel frames filled with sand.
  for (let i = 0; i < 17; i++) {
    const z = -96 + 10 * i;
    if (Math.abs(z + 17) < 5) continue;
    parts.push(
      box([10, 1.5, 9.8], [5, 53, z], i % 2 ? [0.56, 0.52, 0.45] : [0.61, 0.57, 0.5]),
      box([10.4, 0.5, 0.5], [5.2, 52, z + 5], DARK),
    );
  }
  return parts;
}

/** A road along some places, y east and z north. */
const road = (
  way: readonly (readonly [number, number])[],
  wide: number,
  color: Triple,
  top = 0.4,
): BufferGeometry[] =>
  way.slice(1).flatMap(([y2, z2], i) => {
    const [y, z] = way[i];
    const long = Math.hypot(y2 - y, z2 - z);
    // A little longer than the piece, so that the bends have no gaps.
    const [a, b] = [(y2 - y) / long, (z2 - z) / long].map((v) => (v * wide) / 2);
    const more = 0.45;
    return [
      flat(
        [
          [y - more * a - b, z - more * b + a],
          [y2 + more * a - b, z2 + more * b + a],
          [y2 + more * a + b, z2 + more * b - a],
          [y - more * a + b, z - more * b - a],
        ],
        top + 0.02 * i,
        color,
      ),
    ];
  });

/** Cleared ground, roads, a pond and lamps around the pad. y east, z north. */
function site(): BufferGeometry[] {
  const [tar, sand]: Triple[] = [
    [0.4, 0.39, 0.37],
    [0.66, 0.6, 0.47],
  ];
  const parts = [
    // Where the ground was dug up and filled again.
    flat(
      [
        [-120, -150],
        [70, -168],
        [118, -110],
        [118, 84],
        [60, 120],
        [-60, 132],
        [-128, 84],
      ],
      0.24,
      sand,
    ),
    flat(
      [
        [-70, -96],
        [50, -96],
        [50, 86],
        [-70, 86],
      ],
      0.32,
      [0.58, 0.55, 0.47],
    ),
    // From the gate at the hangar to the ramp of the pad, for the stands that bring the rocket.
    ...road(
      [
        [-300, -392],
        [-206, -352],
        [-92, -232],
        [-34, -150],
        [-20, -100],
      ],
      20,
      [0.6, 0.57, 0.5],
    ),
    sheet(
      [
        [0.4, -31, -104],
        [0.4, -9, -104],
        [PAD.top + 0.1, -9, -62],
        [PAD.top + 0.1, -31, -62],
      ],
      [0.62, 0.6, 0.55],
    ),
    ...road(
      [
        [-20, -112],
        [112, -112],
        [112, 78],
        [40, 100],
        [-100, 100],
        [-112, 0],
        [-104, -100],
        [-34, -128],
      ],
      8,
      tar,
      0.44,
    ),
    // The lined pond that takes back the water.
    flat(
      [
        [-6, -238],
        [86, -238],
        [86, -178],
        [-6, -178],
      ],
      0.3,
      [0.5, 0.48, 0.42],
    ),
    flat(
      [
        [0, -232],
        [80, -232],
        [80, -184],
        [0, -184],
      ],
      0.5,
      [0.15, 0.27, 0.33],
    ),
  ];
  // Masts with lamps for the night.
  for (const [y, z] of [
    [-94, -84],
    [-94, 92],
    [44, -82],
    [44, 88],
    [110, -8],
  ]) {
    parts.push(
      strut([0, y, z], [34, y, z], 0.8, LIGHT),
      strut([33, y - 2.6, z], [33, y + 2.6, z], 0.5, STEEL),
      ...[-2, 0, 2].map((a) => box([1.1, 1.3, 0.8], [34.2, y + a, z], LAMP)),
    );
  }
  parts.push(strut([0, -44, -112], [27, -44, -112], 0.6, WHITE));
  // A few sheds and lorries, which are made up.
  for (let i = 0; i < 9; i++) {
    const [y, z] = [-108 + 7 * chanceAt(i, 41), -70 + 17 * i];
    const long = 6 + 8 * chanceAt(i, 42);
    parts.push(box([3.2, 3, long], [1.9, y, z], i % 3 ? WHITE : [0.5, 0.56, 0.62]));
  }
  return parts;
}

/** Lamps along the old fence around both pads, and small buildings, whose places are a sketch. */
function fence(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    const [y, z] = [445 * Math.cos(a), 445 * Math.sin(a)];
    parts.push(strut([0, y, z], [22, y, z], 0.8, STEEL), box([0.8, 2.4, 1], [22, y, z], LAMP));
  }
  for (let i = 0; i < 22; i++) {
    const a = 2 * Math.PI * chanceAt(i, 31);
    const out = 170 + 230 * chanceAt(i, 32);
    const [y, z] = [Math.cos(a) * out, Math.sin(a) * out];
    // Not on the ramp, the round tanks or the new pad.
    if ((Math.abs(y) < 90 && z < 0) || y > 150 || (y < -230 && z > 220)) continue;
    const size = 4 + 9 * chanceAt(i, 33);
    parts.push(box([4.6, size, 1.7 * size], [2.3, y, z], i % 3 ? WHITE : LIGHT));
  }
  return parts;
}

/** The older pad, with the tower of the Space Shuttle on its west side, and what is left around it. y east, z north. */
function falconPad(): BufferGeometry[] {
  const [y0, z0] = [-27, 12];
  const [top, mast] = [75.3, 105.8];
  const parts = [
    ...hardstand(),
    ...lattice([y0, z0], [0, top], {
      ...{ half: 6.1, levels: 12, legs: 1.3, bars: 0.6, color: [0.4, 0.42, 0.45], bar: STEEL },
    }),
    // Floors, a shaft for the lifts, and dark cladding on the side of the rocket.
    ...Array.from({ length: 12 }, (_, i) =>
      box([0.3, 12, 12], [((i + 1) * top) / 12, y0, z0], i % 2 ? STEEL : DARK),
    ),
    box([top, 4, 4], [top / 2, y0 - 2, z0 + 2], [0.24, 0.25, 0.28]),
    box([30, 0.3, 12.6], [56, y0 + 6.5, z0], [0.17, 0.18, 0.2]),
    tube('x', 24, 1.7, [mast - 12, y0, z0], WHITE),
    strut([top, y0, z0], [mast - 24, y0, z0], 1.2, STEEL),
    // The mount of Falcon 9 over the old trench, and the rails up to it.
    box([3.2, 21, 17], [1.6, 0, 1], [0.36, 0.38, 0.42]),
    ...both((side) => [box([0.6, 1, 46], [0.4, side * 4.4, -30], DARK)]),
  ];
  return parts.map((part) => part.translate(PAD_HEIGHT, 0, 0));
}

/** A ball on legs in which something very cold is kept. */
function roundTank(
  [y, z]: readonly [number, number],
  wide: number,
  color: Triple,
): BufferGeometry[] {
  const middle = wide / 2 + 3;
  return [
    paint(new SphereGeometry(wide / 2, 28, 18), color, [middle, y, z]),
    paint(
      new CylinderGeometry(wide / 2 + 0.15, wide / 2 + 0.15, 0.5, 28).rotateZ(Math.PI / 2),
      LIGHT,
      [middle, y, z],
    ),
    ...Array.from({ length: 10 }, (_, i) => {
      const [a, b] = [Math.cos(i * 0.628), Math.sin(i * 0.628)].map((v) => (v * wide) / 2.05);
      return strut([0, y + a, z + b], [middle, y + a, z + b], 0.8, WHITE);
    }),
    strut([middle, y - wide / 2 - 1.5, z], [0, y - wide / 2 - 9, z], 1, STEEL),
  ];
}

/** The hangar of Falcon at the foot of the old ramp, and stands on which boosters and ships are driven. */
function hangar(): BufferGeometry[] {
  const [high, wide, long] = [19, 52, 84];
  const roof = (side: number): BufferGeometry =>
    solid(
      [-long / 2, long / 2].flatMap((z) => [
        [high, 0, z] as const,
        [high + 4, 0, z] as const,
        [high, (side * wide) / 2, z] as const,
      ]),
      [0.72, 0.74, 0.77],
    );
  const stand = (y: number, z: number, tall: number) => [
    box([1.6, 11, 13], [1.6, y, z], [0.24, 0.26, 0.3]),
    paint(new CylinderGeometry(4.6, 4.6, 1, 20, 1, true).rotateZ(Math.PI / 2), YELLOW, [
      tall,
      y,
      z,
    ]),
    ...[0.8, 2.36, 3.93, 5.5].map((a) => {
      const [b, c] = [4.4 * Math.cos(a), 4.4 * Math.sin(a)];
      return strut([2, y + b, z + c], [tall, y + b, z + c], 0.6, YELLOW);
    }),
  ];
  const parts = [
    box([high, wide, long], [high / 2, 0, 0], [0.84, 0.85, 0.87]),
    roof(1),
    roof(-1),
    box([15, 38, 0.6], [7.5, 0, long / 2 + 0.2], [0.35, 0.38, 0.43]),
    box([15, 38, 0.6], [7.5, 0, -long / 2 - 0.2], [0.35, 0.38, 0.43]),
    ...both((side) => [
      box([2.4, 0.4, long], [15, side * (wide / 2 + 0.1), 0], [0.45, 0.48, 0.53]),
      box([5, 9, 34], [2.5, side * (wide / 2 + 4.6), 6], LIGHT),
    ]),
    ...stand(44, 38, 8),
    ...stand(60, 40, 8),
    ...stand(52, 58, 5),
  ];
  return parts.map((part) => part.translate(0, 0, -350));
}

/** The tower that held the water for the older pad: 290 feet high. */
function oldWaterTower(): BufferGeometry[] {
  const [y, z] = [128, 96];
  const top = 88;
  return [
    ...Array.from({ length: 6 }, (_, i) => {
      const [a, b] = [6.4 * Math.cos((i * Math.PI) / 3), 6.4 * Math.sin((i * Math.PI) / 3)];
      return strut([0, y + 1.4 * a, z + 1.4 * b], [top - 14, y + a, z + b], 1, WHITE);
    }),
    tube('x', top - 14, 2, [(top - 14) / 2, y, z], WHITE),
    lathe(
      [
        [top - 18, 1],
        [top - 13, 7.6],
        [top - 4, 7.6],
        [top, 0.6],
      ],
      WHITE,
    ).translate(0, y, z),
  ];
}

/** Pad 39B in the north, with three towers against lightning. */
function northernPad([y, z]: readonly [number, number]): BufferGeometry[] {
  return [
    ...otherPad([y, z]).map((part) => part.translate(PAD_HEIGHT, 0, 0)),
    ...lightningTowers.map(([a, b]) => strut([0, y + a, z + b], [181, y + a, z + b], 4, LIGHT)),
  ];
}

const placeOf = (id: Landmark['id']) => landmarksStarship.find((one) => one.id === id)!.place;

/** All that stands around, y east and z north. */
const around = (): BufferGeometry[] => [
  ...site(),
  ...tankFarm(),
  ...[
    ...falconPad(),
    ...fence(),
    ...hangar(),
    ...oldWaterTower(),
    ...roundTank([-290, 285], 21, WHITE),
  ].map((part) => part.translate(0, ...PAD_A)),
  ...roundTank(placeOf('methane'), 21, WHITE),
  ...assemblyBuilding(placeOf('assembly')).map((part) => part.translate(PAD_HEIGHT, 0, 0)),
  ...northernPad(placeOf('pad-b')),
];

/** Red lamps for aircraft, which go on and off. */
const beacons = (): LoosePart => ({
  geometry: build(
    aimed([
      ...both((side) => [
        box([0.9, 0.9, 0.9], [TOP - 3.4, side * 6.9, AWAY - 7], [6, 0.5, 0.3]),
        box([0.9, 0.9, 0.9], [TOP - 3.4, side * 6.9, AWAY + 7], [6, 0.5, 0.3]),
        box([0.8, 0.8, 0.8], [76, side * 7, AWAY + 7], [6, 0.5, 0.3]),
      ]),
      box([1, 1, 1], [TOP + 12, 0, AWAY + 2], [6, 0.5, 0.3]),
    ]),
  ).hull,
  move: (_, __, clock) => clock % 1.6 < 0.9,
});

/** A flag at the gate, which is made up. It sways in the wind. */
const flag = (): LoosePart => {
  const [long, high] = [9, 5];
  const stripes = Array.from({ length: 7 }, (_, i) =>
    box(
      [high / 7, 0.06, long],
      [high * (0.5 - (i + 0.5) / 7), 0, long / 2],
      i % 2 ? WHITE : [0.75, 0.1, 0.14],
    ),
  );
  return {
    geometry: build([
      ...stripes,
      box([(4 * high) / 7, 0.12, 0.4 * long], [(1.5 * high) / 7, 0, 0.2 * long], [0.1, 0.16, 0.42]),
    ]).hull,
    move: (mesh, _, clock) => {
      mesh.position.set(24.4, -44, -112);
      mesh.rotation.set(
        2.1 + 0.16 * Math.sin(1.7 * clock) + 0.07 * Math.sin(4.3 * clock),
        0.05 * Math.sin(2.9 * clock),
        0,
      );
      return true;
    },
  };
};

/** Fire that comes out of both ends of the trench. */
const trenchFires = (): Fire[] =>
  ([1, -1] as const).map((side) => ({
    ...{ at: 0, width: 13, length: 62, color: [1, 0.66, 0.5], spread: 1.5, light: 0.75, soot: 0.2 },
    aside: { from: [3.2, 0, side * 14], way: (side * Math.PI) / 2 },
    ...{ from: LAUNCH.countdown + LAUNCH.ignition, until: LAUNCH.countdown + 9, grows: 1.2 },
  }));

export const starshipTowerLooks = {
  'starship-tower': (): MissionModel => ({
    geometry: build([
      ...aimed([
        ...padGround(),
        ...flameBuckets(),
        ...launchMount(),
        ...serviceStructure(),
        ...waterFarm(),
        ...lattice([0, AWAY], [FEET, TOP - 5], {
          ...{ half: HALF, levels: 17, legs: 1.7, bars: 0.62, color: BLACK, bar: DARK },
        }),
        ...inside(),
        ...cladding(),
        ...hanging(),
        ...roof(),
        ...carriage(),
      ]),
      ...around(),
    ]),
    origin: 0,
    fires: trenchFires(),
    loose: [...catchArms(), armOfShip(), boosterPlug(1), boosterPlug(-1), beacons(), flag()],
  }),
} satisfies Record<string, () => MissionModel>;
