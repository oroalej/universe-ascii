import type { BufferGeometry } from 'three';
import {
  bar,
  BLACK,
  blueCells,
  cells,
  chance,
  COLD,
  copperBack,
  DARK,
  dish,
  FOIL,
  GREY,
  lamp,
  lattice,
  moved,
  PALE,
  panes,
  pipe,
  RED,
  WARM,
  YELLOW,
} from '@/scene/moonBaseParts.ts';
import { carrier } from '@/scene/moonBaseVehicles.ts';
import { both, box, crumpled, solid, type Triple } from '@/scene/parts/craft.ts';

/**
 * Solar masts, the tower for radio, lamps and the reactor of the Moon base, in m: x up from the ground.
 *
 * - The first solar masts follow NASA's own design for its Vertical Solar Array Technology: three legs, 16 m high, and
 *   from 10 m up 36 m2 of cells for 10 kW ("Government Reference Design of the Vertical Solar Array Technology
 *   Demonstrator", ntrs.nasa.gov/citations/20240004914).
 * - The tall ones are Astrobotic's VSAT-XL for 50 kW: over 30 m high, with panels 20 m long that begin more than 10 m
 *   above the ground (astrobotic.com, "Astrobotic Developing XL Solar Array Tech for Lunar Power Infrastructure"). How
 *   wide they are is made up.
 * - The radio tower stands for the "Mini-Communications and Solar Tower" that NASA ordered from Redwire in 2026
 *   (techtimes.com, "Redwire ... Wins $40M NASA Moon Base Contract"). Its height and its look are made up.
 * - The reactor is NASA's idea of a power station for 40 kW: it lies in a frame of 4.6 x 1.6 m, and a radiator of 133 m2
 *   opens upwards like an accordion to about 16 m ("A Deployable 40 kWe Lunar Fission Surface Power Concept",
 *   ntrs.nasa.gov/citations/20220004670). NASA's pictures show a second, smaller radiator. It stays on its lander here.
 * - The lamp tower is Honeybee Robotics' LUNARSABER, 100 m high, with a floodlight, solar cells and radio (space.com,
 *   "Massive 'Lighthouses' on the Moon Could Light the Way for Future Lunar Astronauts"). That the cells cover all of it,
 *   and how it goes up, is made up.
 */

/** Where the mast of a solar mast begins above the ground, m, and its sizes: how high, from where on, and how wide. */
export const MAST_LOW = 1.5;
interface MastSize {
  high: number;
  clear: number;
  wide: number;
}
export const FIRST_MAST: MastSize = { high: 16, clear: 10, wide: 6 };
export const TALL_MAST: MastSize = { high: 32, clear: 11.5, wide: 7.4 };

/** The foot of a solar mast: a carrier that drives it to its place, and then stands on three legs. */
export function mastFoot(): BufferGeometry[] {
  return [
    ...carrier(2.8, 2.1),
    ...[0, 120, 240].flatMap((angle) =>
      moved(
        [
          bar([1.7, 0, 0.3], [0.1, 0, 2.5], 0.17, PALE),
          bar([0.7, 0, 0.6], [0.2, 0, 2.3], 0.12, GREY),
          pipe('x', 0.1, 0.8, [0.05, 0, 2.5], GREY, 6),
        ],
        [0, 0, 0],
        angle,
      ),
    ),
    box([1.1, 0.7, 0.7], [1.5, 0, 0], PALE),
  ];
}
/**
 * The mast and its sheets with solar cells, opened. While it goes up it is scaled along x.
 * @param rows of cells, and columns of them on each side
 */
export function mastSail(
  { high, clear, wide }: MastSize,
  [rows, columns]: readonly [number, number] = [8, 3],
): BufferGeometry[] {
  const [low, top, half] = [clear - MAST_LOW, high - MAST_LOW, wide / 2];
  const plain = columns < 3;
  return [
    ...(plain
      ? [bar([0, 0, -0.3], [top, 0, -0.3], 0.4, PALE)]
      : lattice(top, 0.6, Math.round(high / 2.4), PALE).map((part) => part.translate(0, 0, -0.35))),
    panes([low, top - 0.2], [0.12, half], [rows, columns], blueCells, copperBack),
    panes([low, top - 0.2], [-half, -0.12], [rows, columns], blueCells, copperBack),
    // The sheets hang between two bars.
    ...[low - 0.15, top].map((x) => bar([x, -half, 0], [x, half, 0], 0.36, PALE)),
    box([0.4, 0.4, 0.4], [top + 0.5, 0, -0.3], lamp(1.2, 0.25, 0.15)),
  ];
}

const TOWER_HIGH = 24;
export function radioFoot(): BufferGeometry[] {
  return [
    ...carrier(3.2, 2.4),
    ...[30, 150, 270].flatMap((angle) =>
      moved(
        [
          bar([1.9, 0, 0.6], [0.1, 0, 2.7], 0.18, GREY),
          pipe('x', 0.1, 0.9, [0.05, 0, 2.7], GREY, 6),
        ],
        [0, 0, 0],
        angle,
      ),
    ),
    box([1.4, 1.2, 1.2], [1.6, 0, 0], PALE),
  ];
}
export function radioTower(): BufferGeometry[] {
  const top = TOWER_HIGH;
  const third = (2 * Math.PI) / 3;
  return [
    ...lattice(top - 2, 1.2, 10, PALE),
    // Solar cells on three sides, as the Sun goes around once a month.
    ...[20, 140, 260].flatMap((angle) =>
      moved(
        [
          panes([4.5, 12.5], [-1.3, 1.3], [6, 2], blueCells, copperBack).translate(0, 0, 0.95),
          bar([4.4, -1.4, 0.95], [4.4, 1.4, 0.95], 0.16, PALE),
          bar([12.6, -1.4, 0.95], [12.6, 1.4, 0.95], 0.16, PALE),
        ],
        [0, 0, 0],
        angle,
      ),
    ),
    // Two dishes towards the Earth, which is low above the ground in the south-east.
    ...[15.4, 18.6].flatMap((x, i) =>
      moved(
        [
          dish(i ? 1.6 : 2.4, PALE)
            .rotateY(-Math.PI / 2)
            .translate(x, 0, 0.6),
        ],
        [0, 0, 0],
        110,
      ),
    ),
    // Flat antennas for the radio of rovers and suits.
    ...[0, 1, 2].map((i) =>
      box(
        [2, 0.4, 0.18],
        [top - 1.2, 0.75 * Math.sin(i * third), 0.75 * Math.cos(i * third)],
        [0.95, 0.95, 0.97],
      ),
    ),
    bar([top - 2.2, 0, 0], [top + 1.4, 0, 0], 0.14, GREY),
    box([0.45, 0.45, 0.45], [top + 1.5, 0, 0], lamp(1.3, 0.2, 0.12)),
    ...[7, 13.6, 20].map((x) => box([0.35, 1.5, 0.2], [x, 0, 0.62], COLD)),
  ];
}

/** Lamps on a pole, along the roads. */
const LAMP_HIGH = 9;
export function lampPost(heads = 1): BufferGeometry[] {
  return [
    pipe('x', 1.2, 0.6, [-0.3, 0, 0], GREY, 8),
    pipe('x', LAMP_HIGH, 0.2, [LAMP_HIGH / 2, 0, 0], PALE, 6),
    // Strips of light all the way up, as of a lamp that is its own mast.
    box([LAMP_HIGH * 0.5, 0.09, 0.09], [LAMP_HIGH * 0.66, 0, 0.13], lamp(0.75, 0.62, 0.4)),
    ...(heads > 1 ? ([1, -1] as const) : ([1] as const)).flatMap((side) => [
      bar([LAMP_HIGH - 0.1, 0, 0], [LAMP_HIGH + 0.25, 0, side * 1.7], 0.14, PALE),
      box([0.22, 0.75, 1.1], [LAMP_HIGH + 0.2, 0, side * 1.9], lamp(1.35, 1.12, 0.75)),
    ]),
  ];
}

/** A tower of 100 m whose skin is made of solar cells, with floodlights at the top. */
const LAMP_TOWER = 100;
export function lampTower(): BufferGeometry[] {
  const top = LAMP_TOWER;
  const parts: BufferGeometry[] = [];
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const [x, next] = [(i * top) / steps, ((i + 1) * top) / steps];
    const wide = 1.9 - 0.7 * (i / steps);
    const tone = 0.8 + 0.4 * chance(i + 40);
    parts.push(
      pipe(
        'x',
        next - x - 0.5,
        wide,
        [(x + next) / 2, 0, 0],
        [0.13 * tone, 0.2 * tone, 0.6 * tone],
        6,
      ),
      pipe('x', 0.5, wide + 0.3, [next - 0.25, 0, 0], i % 4 === 3 ? COLD : PALE, 6),
    );
  }
  return [
    ...parts,
    ...[0, 90, 180, 270].flatMap((angle) =>
      moved(
        [
          bar([top - 1, 0, 0], [top + 0.6, 0, 3], 0.3, PALE),
          box([1.5, 2.6, 0.6], [top + 0.8, 0, 3.2], lamp(1.5, 1.4, 1.15)),
          bar([2.4, 0, 0.6], [-0.8, 0, 6], 0.5, GREY),
        ],
        [0, 0, 0],
        angle + 20,
      ),
    ),
    dish(4, PALE)
      .rotateY(-0.2)
      .translate(top + 1.2, 0, 0),
    box([0.8, 0.8, 0.8], [top + 4, 0, 0], lamp(1.4, 0.2, 0.12)),
    box([3, 4.4, 4.4], [0.6, 0, 0], [0.6, 0.61, 0.65]),
  ];
}

/** The frame with the reactor lies on its lander. It is longer than wide, along y. */
const FRAME = { low: 2.3, high: 3.9, half: 2.3, wide: 0.8 } as const;
export function reactorBody(): BufferGeometry[] {
  const { low, high, half, wide } = FRAME;
  const corner = (x: number, z: number, y: number): Triple => [x, y, z * wide];
  return [
    ...[45, 135, 225, 315].flatMap((angle) =>
      moved(
        [
          bar([2, 0, 1.6], [0.2, 0, 3.9], 0.3, PALE),
          bar([1, 0, 1.6], [0.5, 0, 3.6], 0.18, GREY),
          pipe('x', 0.18, 1.4, [0.09, 0, 3.95], GREY, 8),
        ],
        [0, 0, 0],
        angle,
      ),
    ),
    // The lander below it, in gold foil.
    crumpled(pipe('x', 1.2, 3.6, [1.45, 0, 0], FOIL, 12), 1.6, 0.25, 0.14),
    pipe('x', 0.2, 4.6, [2.15, 0, 0], GREY, 12),
    // The bars of the frame.
    ...[low, high].flatMap((x) =>
      [-1, 1].map((z) => bar(corner(x, z, -half), corner(x, z, half), 0.14, YELLOW)),
    ),
    ...[-1, -0.33, 0.33, 1].flatMap((s) => [
      ...[-1, 1].map((z) => bar(corner(low, z, s * half), corner(high, z, s * half), 0.1, YELLOW)),
      bar(corner(high, -1, s * half), corner(high, 1, s * half), 0.1, YELLOW),
    ]),
    // The core with its thick shield on one side, and the machines that make electricity on the other one.
    pipe('y', 1.1, 1.1, [3.05, -1.6, 0], [0.42, 0.44, 0.48], 12),
    pipe('y', 0.55, 1.45, [3.05, -0.75, 0], DARK, 12),
    ...[-0.36, 0.36].flatMap((z) => [
      pipe('y', 1.5, 0.5, [3.35, 0.7, z], [0.75, 0.5, 0.3], 8),
      pipe('y', 1.3, 0.5, [2.75, 0.7, z], PALE, 8),
    ]),
    box([1, 0.8, 1.2], [3, 1.85, 0], PALE),
    box([0.2, 0.5, 0.1], [3.2, 1.85, 0.64], WARM),
    // The smaller radiator stands beside the frame.
    box([2.6, 2.6, 0.1], [4.9, -3.7, 0], [0.95, 0.94, 0.94]),
    bar([2.4, -2.3, 0], [4.2, -3.7, 0], 0.16, GREY),
    ...[-0.6, 0.6].map((y) => bar([3.6, y - 3.7, 0.07], [6.2, y - 3.7, 0.07], 0.09, RED, 3)),
    ...both((side) => [box([0.3, 0.3, 0.3], [4.1, side * 2.2, 0], lamp(1.4, 0.25, 0.12))]),
  ];
}
/** Where the tall radiator begins above the ground, m, and how high and wide it is. */
export const RADIATOR = { low: 4, high: 16, wide: 4.15 } as const;
/** It opens upwards in a zigzag, and is scaled along x while it does. */
export function reactorRadiator(): BufferGeometry[] {
  const { high, wide } = RADIATOR;
  const folds = 12;
  const each = high / folds;
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < folds; i++) {
    const [z, next] = i % 2 ? [0.32, -0.32] : [-0.32, 0.32];
    const hot = 1 - i / folds;
    const corners = [-0.04, 0.04].flatMap((d): Triple[] =>
      [-wide / 2, wide / 2].flatMap((y): Triple[] => [
        [i * each, y, z + d],
        [(i + 1) * each, y, next + d],
      ]),
    );
    parts.push(
      solid(corners, [0.88 + 0.22 * hot, 0.86, 0.88 - 0.1 * hot]),
      ...[-1.2, 0, 1.2].map((y) =>
        bar([i * each, y, z + 0.08], [(i + 1) * each, y, next + 0.08], 0.1, RED, 3),
      ),
    );
  }
  return [
    ...parts,
    // The poles that push it up.
    ...both((side) => [
      bar([0, (side * wide) / 2 + side * 0.2, 0], [high, side * (wide / 2 + 0.2), 0], 0.24, GREY),
    ]),
    bar([high, -wide / 2 - 0.2, 0], [high, wide / 2 + 0.2, 0], 0.3, GREY),
    box([0.4, 0.4, 0.4], [high + 0.3, 0, 0], lamp(1.4, 0.25, 0.12)),
  ];
}

/**
 * Instruments that listen for moonquakes, look for ice and test how plants grow here, in a row on a plate: the first
 * three that NASA chose for people to set up (nasa.gov, "NASA Selects First Lunar Instruments for Artemis Astronaut
 * Deployment", 2024). How they look together is made up.
 */
export function instruments(): BufferGeometry[] {
  return [
    box([0.08, 2.6, 1], [0.1, 0, 0], [0.7, 0.71, 0.75]),
    ...[-0.85, 0, 0.85].map((y, i) => box([0.55, 0.62, 0.62], [0.42, y, 0], i === 1 ? PALE : FOIL)),
    // The one with plants has a clear lid, and lamps in it.
    box([0.16, 0.5, 0.5], [0.78, 0, 0], lamp(0.9, 0.35, 0.9)),
    ...cells(0.7, 0.6, 2, 2).map((part) => part.rotateY(-0.5).translate(1, -0.85, 0)),
    bar([0.6, 0.85, 0], [2.1, 0.85, 0], 0.06, GREY),
    dish(0.64, PALE).rotateZ(1).translate(2.1, 0.85, 0),
    box([0.16, 0.16, 0.16], [0.8, 0.85, 0.34], BLACK),
    ...both((side) => [bar([0.1, side * 1.2, 0], [0.02, side * 1.7, 0.3], 0.06, DARK)]),
  ];
}
