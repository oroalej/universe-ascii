import type { BufferGeometry } from 'three';
import {
  beams,
  BLACK,
  cells,
  COLD,
  DARK,
  dish,
  FOIL,
  GREY,
  lamp,
  lattice,
  moved,
  NAVY,
  PALE,
  pipe,
  RED,
  SOIL,
  WARM,
  wheel,
  YELLOW,
  bar,
} from '@/scene/moonBaseParts.ts';
import { shell } from '@/scene/moonBaseShips.ts';
import { both, box, crumpled, lathe, solid, type Triple } from '@/scene/parts/craft.ts';

/**
 * Everything that drives in the Moon base, in m: x up from the ground, y to the right, and z ahead.
 *
 * - The open rover has the size of the ones that NASA ordered in 2026: about 4 m long, 2.3 m wide and 2.6 m high with
 *   its antennas, for two people, and it also drives without them (newspaceeconomy.ca, "NASA Details Testing and
 *   Development of CLV-1 and Pegasus Lunar Rovers"). Its look is made up from several drafts.
 * - The rover with a cabin is JAXA's and Toyota's Lunar Cruiser: 6 m long, 5.2 m wide and 3.8 m high, for two people and
 *   30 days (toyotatimes.jp, "Lunar Cruiser").
 * - The digger is NASA's IPEx, with drums at both ends that turn against each other (ntrs.nasa.gov/citations/20240008162,
 *   "IPEx TRL 5 Design Overview"). It is bigger here than the one that NASA tests, so that it can be seen.
 * - The crane is NASA's Lightweight Surface Manipulation System, which reaches 7.6 m and lifts 1 t (nasa.gov,
 *   "Lightweight Crane Technology Could Find a Home on the Moon").
 * - A robot that levels, presses and bakes the ground is what Redwire builds for NASA (rdw.com, "Redwire's Innovative
 *   Construction Technology Could Pave the Way for NASA's Moon Missions").
 * - The sizes of the carriers, trucks, the drill and the gantries are made up.
 */

const RUBBER: Triple = [0.2, 0.2, 0.22];

/** Four or six wheels in two rows. */
const wheels = (
  wide: number,
  tread: number,
  gauge: number,
  places: readonly number[],
  plain = true,
): BufferGeometry[] =>
  both((side) => places.flatMap((z) => wheel(wide, tread, [(side * gauge) / 2, z], plain)));

/** Two bright headlights and their light on the ground. */
const headlights = (up: number, apart: number, ahead: number, long: number): BufferGeometry[] => [
  ...both((side) => [box([0.16, 0.26, 0.08], [up, (side * apart) / 2, ahead], WARM)]),
  beams(ahead + 0.8, long, 0.32 * long),
];

/** m between the middle of the left and the right wheels. */
export const OPEN_GAUGE = 1.88;
/** The open rover for two people in suits, with a rack behind the seats and an arm at the front. */
export function terrainVehicle(): BufferGeometry[] {
  const seat = (side: number): BufferGeometry[] => [
    box([0.1, 0.56, 0.62], [1.12, side * 0.42, -0.1], [0.68, 0.69, 0.73]),
    box([0.8, 0.56, 0.1], [1.5, side * 0.42, -0.46], [0.68, 0.69, 0.73]),
    box([0.42, 0.57, 0.06], [1.45, side * 0.42, -0.53], RED),
    bar([1.2, side * 0.74, 0.2], [1.2, side * 0.74, -0.4], 0.06, GREY),
  ];
  return [
    ...wheels(1.06, 0.42, OPEN_GAUGE, [-1.4, 1.4], false),
    // The frame between the wheels, and what holds them.
    box([0.24, 1.1, 3.9], [0.86, 0, 0], [0.6, 0.62, 0.67]),
    crumpled(box([0.3, 1, 1], [1, 0, 1.45], FOIL), 0.8, 0.24, 0.14),
    ...both((side) => [
      ...[-1.4, 1.4].flatMap((z) => [
        bar([0.9, side * 0.5, z], [0.55, side * 0.8, z], 0.14, GREY),
        bar([1.1, side * 0.5, z * 0.75], [0.62, side * 0.8, z], 0.09, GREY),
        // Mudguards, as dust sticks to everything.
        box([0.05, 0.48, 1], [1.18, side * 0.94, z], [0.72, 0.73, 0.77]),
      ]),
      ...seat(side),
      // The frame that holds them if it rolls over.
      bar([0.98, side * 0.8, -0.75], [2.2, side * 0.75, -0.75], 0.09, PALE),
      bar([0.98, side * 0.8, 0.95], [2.1, side * 0.75, 0.55], 0.09, PALE),
      bar([2.2, side * 0.75, -0.75], [2.1, side * 0.75, 0.55], 0.09, PALE),
    ]),
    bar([2.2, 0.75, -0.75], [2.2, -0.75, -0.75], 0.09, PALE),
    bar([2.1, 0.75, 0.55], [2.1, -0.75, 0.55], 0.09, PALE),
    // The controls.
    box([0.5, 0.9, 0.2], [1.35, 0, 0.75], DARK),
    box([0.26, 0.6, 0.03], [1.48, 0, 0.64], lamp(0.25, 0.75, 1)),
    // The rack with boxes and tools.
    box([0.08, 1.6, 1.3], [1.08, 0, -1.45], GREY),
    box([0.42, 0.7, 0.55], [1.34, 0.5, -1.3], [0.78, 0.79, 0.82]),
    crumpled(box([0.36, 0.6, 0.8], [1.3, -0.45, -1.45], FOIL), 0.6, 0.22, 0.14),
    // An arm that can work when nobody is there.
    bar([1.05, 0.5, 1.75], [1.75, 0.5, 2.1], 0.1, PALE),
    bar([1.75, 0.5, 2.1], [1.15, 0.4, 2.8], 0.08, PALE),
    pipe('x', 0.2, 0.18, [1.1, 0.4, 2.8], DARK, 6),
    // Cameras on a mast, and an antenna towards the Earth.
    bar([1, -0.5, 1.7], [2.2, -0.5, 1.7], 0.07, GREY),
    box([0.18, 0.4, 0.16], [2.26, -0.5, 1.72], BLACK),
    bar([2.2, 0.3, -0.75], [2.45, 0.3, -0.75], 0.05, GREY),
    dish(0.68, PALE).rotateZ(0.9).translate(2.45, 0.3, -0.75),
    ...headlights(1, 0.9, 2, 11),
    box([0.1, 0.7, 0.05], [2.1, 0, 0.6], COLD),
    ...both((side) => [box([0.1, 0.16, 0.05], [0.95, side * 0.6, -1.98], lamp(1.1, 0.12, 0.08))]),
  ];
}

/** JAXA's and Toyota's rover: a cabin with air for two people who live in it for weeks. */
export function pressurisedRover(): BufferGeometry[] {
  const body = (x: number, half: number, back: number, front: number): Triple[] => [
    [x, half, back + 0.4],
    [x, half - 0.45, back],
    [x, 0.45 - half, back],
    [x, -half, back + 0.4],
    [x, half, front - 0.7],
    [x, half - 0.65, front],
    [x, 0.65 - half, front],
    [x, -half, front - 0.7],
  ];
  const glass: Triple = [0.04, 0.05, 0.08];
  return [
    ...wheels(1.42, 0.62, 4.45, [-2.05, 0, 2.05], false),
    // The chassis with batteries and fuel cells.
    solid([...body(0.95, 1.5, -2.7, 2.7), ...body(1.45, 1.7, -2.9, 2.85)], DARK),
    ...both((side) =>
      [-2.05, 0, 2.05].flatMap((z) => [
        bar([1.2, side * 1.4, z], [0.74, side * 1.95, z], 0.26, GREY),
      ]),
    ),
    // The cabin: wide and round below, narrower at the top.
    crumpled(
      solid(
        [...body(1.4, 1.75, -2.85, 2.6), ...body(2.2, 1.95, -3, 3), ...body(3.3, 1.45, -2.7, 1.9)],
        PALE,
      ),
      1.6,
      0.05,
      0.05,
    ),
    // The window goes around the front.
    solid(
      [
        [2.28, 1.36, 3.02],
        [2.28, -1.36, 3.02],
        [2.28, 1.9, 2.4],
        [2.28, -1.9, 2.4],
        [2.98, 0.98, 2.4],
        [2.98, -0.98, 2.4],
        [2.98, 1.64, 1.7],
        [2.98, -1.64, 1.7],
      ],
      glass,
    ),
    box([0.1, 1.7, 0.05], [2.5, 0, 2.86], lamp(0.9, 0.75, 0.42)),
    ...both((side) => [
      // Side windows, lit from inside, and a line of colour along the side.
      box([0.42, 0.04, 0.62], [2.62, side * 1.84, 0.7], WARM),
      box([0.42, 0.04, 0.62], [2.62, side * 1.84, -0.3], WARM),
      box([0.14, 0.05, 4.6], [2.06, side * 1.95, -0.2], RED),
      // Radiators along the roof.
      box([0.06, 0.9, 3.8], [3.42, side * 0.82, -0.6], [0.95, 0.95, 0.97]),
      box([0.05, 0.5, 1.5], [1.52, side * 2.24, -2.05], [0.75, 0.76, 0.8]),
      box([0.05, 0.5, 1.5], [1.52, side * 2.24, 2.05], [0.75, 0.76, 0.8]),
    ]),
    // The hatch at the back, with a step.
    box([1.5, 1, 0.12], [2.2, 0, -2.98], [0.6, 0.62, 0.66]),
    pipe('z', 0.05, 0.3, [2.5, 0, -3.06], WARM, 10),
    box([0.08, 1.2, 0.7], [0.9, 0, -3.25], GREY),
    // The red disc of Japan.
    ...both((side) => [pipe('y', 0.05, 0.5, [1.75, side * 1.88, -1.5], RED, 14)]),
    // Solar cells that can fold out, on top.
    ...cells(3.4, 1.4, 5, 2).map((part) => part.rotateY(Math.PI / 2).translate(3.5, 0, -0.6)),
    bar([3.4, 0.9, -2.3], [4.5, 0.9, -2.3], 0.06, GREY),
    bar([3.4, -0.9, 1.4], [3.75, -0.9, 1.4], 0.08, GREY),
    box([0.2, 0.34, 0.2], [3.8, -0.9, 1.4], BLACK),
    ...both((side) => [box([0.12, 0.5, 0.1], [3.42, side * 0.7, 1.95], COLD)]),
    ...headlights(1.75, 2.6, 2.9, 17),
    ...both((side) => [box([0.16, 0.22, 0.05], [1.9, side * 1.5, -3.02], lamp(1.1, 0.12, 0.08))]),
  ];
}

/** A small carrier with four wheels, for what has to get to its place without a crew. */
export function carrier(long = 2.6, wide = 2): BufferGeometry[] {
  return [
    ...wheels(0.7, 0.3, wide, [-long * 0.4, long * 0.4]),
    box([0.32, wide - 0.5, long], [0.66, 0, 0], [0.56, 0.58, 0.63]),
    crumpled(box([0.34, wide - 0.8, long * 0.5], [0.95, 0, long * 0.16], FOIL), 0.9, 0.2, 0.12),
    box([0.1, 0.5, 0.05], [0.72, 0, long / 2 + 0.02], WARM),
  ];
}

/** A robot that flattens the ground: a blade in front, a heavy roller behind it, and lamps on a mast. */
export function leveller(): BufferGeometry[] {
  const blade = both((side) => [
    bar([0.7, side * 0.8, 1.2], [0.4, side * 0.95, 2.35], 0.14, YELLOW),
  ]);
  return [
    ...both((side) => [
      // Tracks instead of wheels.
      solid(
        [-1.35, 1.35].flatMap((z): Triple[] => [
          [0.02, side * 0.75, z * 0.78],
          [0.02, side * 1.25, z * 0.78],
          [0.42, side * 0.75, z * 1.08],
          [0.42, side * 1.25, z * 1.08],
          [0.82, side * 0.75, z * 0.86],
          [0.82, side * 1.25, z * 0.86],
        ]),
        RUBBER,
      ),
      box([0.1, 0.56, 2.2], [0.88, side, 0], [0.5, 0.5, 0.52]),
    ]),
    ...blade,
    // The blade is hollow in front, and pushes a little heap.
    shell([-1.5, 1.5], [0.75, 0.75], [0.9, 2.1], 4, [0.7, 0.71, 0.74])
      .rotateZ(Math.PI / 2)
      .rotateY(-Math.PI / 2)
      .translate(0.42, 0, 3),
    crumpled(
      solid(
        [
          [0.02, 1.5, 2.6],
          [0.02, -1.5, 2.6],
          [0.02, 1.35, 3.4],
          [0.02, -1.35, 3.4],
          [0.42, 1.2, 2.72],
          [0.42, -1.2, 2.72],
        ],
        SOIL,
      ),
      0.5,
      0.35,
      0.2,
    ),
    box([0.62, 1.4, 2.1], [0.95, 0, -0.1], YELLOW),
    crumpled(box([0.4, 1.1, 0.9], [1.42, 0, -0.55], [0.7, 0.71, 0.75]), 0.4, 0.1, 0.08),
    pipe('y', 2.1, 0.75, [0.38, 0, -1.95], [0.55, 0.56, 0.6], 14),
    ...both((side) => [bar([0.9, side * 0.9, -1], [0.38, side * 1.1, -1.95], 0.13, GREY)]),
    bar([1.2, 0, 0.6], [2.7, 0, 0.6], 0.1, GREY),
    box([0.18, 0.95, 0.16], [2.75, 0, 0.66], COLD),
    beams(3.6, 8, 3.4),
  ];
}

/** NASA's digger has drums with scoops at both ends, which turn against each other, so that it is not pushed away. */
export function digger(): BufferGeometry[] {
  const drum = (z: number): BufferGeometry[] => [
    pipe('y', 1.7, 0.95, [0.6, 0, z], [0.62, 0.63, 0.67], 14),
    ...[0, 1, 2, 3, 4, 5].flatMap((k) => {
      const a = (k * Math.PI) / 3;
      return [-0.5, 0, 0.5].map((y, i) =>
        box([0.2, 0.36, 0.1], [0.5, 0, 0], YELLOW)
          .rotateY(a + i * 0.35)
          .translate(0.6, y, z),
      );
    }),
    ...both((side) => [
      bar([0.9, side * 0.75, z * 0.4], [0.6, side * 1, z], 0.13, [0.75, 0.76, 0.8]),
    ]),
  ];
  return [
    ...wheels(0.72, 0.3, 1.9, [-0.62, 0.62]),
    box([0.4, 1.3, 1.5], [0.85, 0, 0], [0.75, 0.76, 0.8]),
    box([0.06, 1.1, 1.3], [1.09, 0, 0], NAVY),
    ...drum(1.75),
    ...drum(-1.75),
    bar([1.05, 0.4, 0], [1.7, 0.4, 0], 0.07, GREY),
    box([0.14, 0.3, 0.12], [1.72, 0.4, 0.05], COLD),
  ];
}

/** A drill on a carrier: the mast stands upright, and the auger goes down in the middle of it. */
export function drillRig(): BufferGeometry[] {
  return [
    ...carrier(3, 2.2),
    ...both((side) => [
      bar([0.6, side * 0.45, -1.2], [6, side * 0.45, -1.2], 0.13, PALE),
      bar([0.7, side * 0.45, 0.6], [4.4, side * 0.45, -1.2], 0.09, GREY),
    ]),
    ...[1.6, 2.8, 4, 5.2].map((x) => bar([x, 0.45, -1.2], [x, -0.45, -1.2], 0.08, GREY)),
    box([0.24, 1.2, 0.4], [6, 0, -1.2], YELLOW),
    box([0.1, 0.4, 0.1], [5.7, 0, -1.02], COLD),
    // A heap of what came up.
    crumpled(
      lathe(
        [
          [0, 1.15],
          [0.18, 0.75],
          [0.42, 0.2],
          [0.45, 0],
        ],
        [0.55, 0.55, 0.56],
        12,
      ).translate(0, 0, -2.4),
      0.4,
      0.3,
      0.2,
    ),
  ];
}

/** The auger with the motor that pushes it, from the ground up. It is moved up and down. */
export function auger(): BufferGeometry[] {
  return [
    pipe('x', 4.4, 0.14, [2.2, 0, 0], GREY, 8),
    ...Array.from({ length: 16 }, (_, i) =>
      box([0.05, 0.42, 0.14], [0, 0, 0], [0.75, 0.76, 0.8])
        .rotateX(i * 0.8)
        .translate(0.25 + i * 0.26, 0, 0),
    ),
    box([0.6, 0.62, 0.5], [4.4, 0, 0], RED),
  ];
}

/** A flat truck with boxes and tanks on it. */
export function hauler(load: 'boxes' | 'tank' | 'soil'): BufferGeometry[] {
  const cargo: Record<typeof load, () => BufferGeometry[]> = {
    boxes: () => [
      box([1.3, 2, 1.7], [2, 0, -1.8], [0.8, 0.81, 0.85]),
      crumpled(box([1, 1.9, 1.3], [1.85, 0, 0], FOIL), 0.5, 0.2, 0.12),
      ...both((side) => [box([0.2, 0.03, 1.5], [2.1, side * 1.01, -1.8], RED)]),
    ],
    tank: () => [
      crumpled(
        lathe(
          [
            [-2, 0],
            [-1.9, 0.6],
            [-1.5, 0.95],
            [1.5, 0.95],
            [1.9, 0.6],
            [2, 0],
          ],
          [0.88, 0.89, 0.92],
          16,
        )
          .rotateY(-Math.PI / 2)
          .translate(2.35, 0, -0.9),
        0.8,
        0.06,
        0.05,
      ),
      ...[-2, 0.2].map((z) => box([0.4, 1.8, 0.24], [1.6, 0, z], GREY)),
      box([0.3, 1.94, 0.3], [2.35, 0, -0.9], lamp(0.3, 0.55, 0.9)),
    ],
    soil: () => [
      ...both((side) => [box([0.9, 0.1, 3.6], [1.75, side * 1.1, -0.9], [0.62, 0.63, 0.66])]),
      box([0.9, 2.2, 0.1], [1.75, 0, 0.9], [0.62, 0.63, 0.66]),
      crumpled(
        solid(
          [
            [1.5, 1.05, -2.7],
            [1.5, -1.05, -2.7],
            [1.5, 1.05, 0.85],
            [1.5, -1.05, 0.85],
            [2.6, 0.3, -1.8],
            [2.6, -0.3, -1.8],
            [2.5, 0, 0],
          ],
          SOIL,
        ),
        0.6,
        0.35,
        0.2,
      ),
    ],
  };
  return [
    ...wheels(1.05, 0.42, 2.6, [-2.2, 0, 2.2]),
    box([0.34, 2.2, 6], [1.15, 0, -0.1], [0.5, 0.51, 0.55]),
    // No cab: a box with sensors drives it.
    solid(
      [
        [1.3, 0.9, 1.6],
        [1.3, -0.9, 1.6],
        [1.3, 0.9, 2.9],
        [1.3, -0.9, 2.9],
        [2.1, 0.8, 1.6],
        [2.1, -0.8, 1.6],
        [1.7, 0.8, 2.8],
        [1.7, -0.8, 2.8],
      ],
      PALE,
    ),
    box([0.12, 1.3, 0.05], [1.75, 0, 2.86], lamp(0.3, 0.8, 1.2)),
    ...cargo[load](),
    ...headlights(1.4, 1.5, 3, 13),
    ...both((side) => [box([0.14, 0.2, 0.05], [1.2, side * 0.8, -3.1], lamp(1.1, 0.12, 0.08))]),
  ];
}

/** NASA's crane for the Moon: a post and a jib that thin rods hold, on wheels here. The jib points along +z. */
export function craneFoot(): BufferGeometry[] {
  return [
    ...wheels(0.95, 0.4, 3.2, [-1.7, 1.7]),
    box([0.36, 2.2, 4.4], [0.95, 0, 0], [0.56, 0.58, 0.63]),
    ...both((side) =>
      [-1, 1].flatMap((end) => [
        bar([0.9, side * 1, end * 2], [0.15, side * 2.9, end * 3], 0.16, GREY),
        pipe('x', 0.1, 0.8, [0.05, side * 2.9, end * 3], GREY, 8),
      ]),
    ),
    pipe('x', 1.2, 0.9, [1.6, 0, 0], DARK, 12),
  ];
}
export function craneJib(): BufferGeometry[] {
  const [post, tip] = [7.4, 7.6];
  return [
    ...moved(lattice(post - 2, 0.9, 5, PALE, 3), [2.1, 0, 0]),
    ...both((side) => [
      bar([4.2, side * 0.25, 0.3], [6.2, side * 0.12, tip], 0.17, PALE),
      bar([post + 1.4, side * 0.15, -1.2], [6.2, side * 0.1, tip], 0.06, GREY),
      bar([post, 0, 0], [post + 1.4, side * 0.15, -1.2], 0.12, PALE),
      bar([post + 1.4, side * 0.15, -1.2], [2.4, side * 0.3, -1.5], 0.06, GREY),
    ]),
    ...[0.25, 0.5, 0.75].map((s) =>
      bar(
        [4.2 + 2 * s, 0.2, 0.3 + (tip - 0.3) * s],
        [4.2 + 2 * s, -0.2, 0.3 + (tip - 0.3) * s],
        0.08,
        GREY,
      ),
    ),
    bar([6.2, 0, tip], [3.4, 0, tip], 0.05, GREY),
    box([0.4, 0.4, 0.3], [3.2, 0, tip], YELLOW),
    box([0.14, 0.4, 0.2], [6, 0, tip + 0.15], lamp(1.2, 0.3, 0.15)),
    box([0.14, 0.5, 0.2], [post + 1.5, 0, -1.2], COLD),
  ];
}

/** Shoulders and backpack bent a little forward, in white with the red stripes of a commander. */
export function walkersBody(count: number, apart: number): BufferGeometry[] {
  return Array.from({ length: count }, (_, i) => {
    const y = (i - (count - 1) / 2) * apart;
    const suit: Triple = i % 2 ? [0.9, 0.9, 0.92] : [0.96, 0.96, 0.97];
    return [
      crumpled(
        lathe(
          [
            [0.92, 0.12],
            [1, 0.21],
            [1.3, 0.23],
            [1.48, 0.2],
            [1.55, 0.1],
          ],
          suit,
          10,
        ),
        0.3,
        0.16,
        0.08,
      ).translate(0, y, 0.02),
      box([0.75, 0.52, 0.28], [1.3, y, -0.28], [0.75, 0.76, 0.8]),
      lathe(
        [
          [1.5, 0.12],
          [1.56, 0.17],
          [1.68, 0.19],
          [1.8, 0.14],
          [1.86, 0],
        ],
        suit,
        10,
      ).translate(0, y, 0.05),
      box([0.16, 0.24, 0.1], [1.7, y, 0.19], [1, 0.7, 0.2]),
      box([0.06, 0.1, 0.06], [1.86, y + 0.2, 0.05], COLD),
      // The stiff suit holds the arms half bent in front.
      ...both((side) => [
        bar([1.42, y + side * 0.27, 0], [1.12, y + side * 0.38, 0.1], 0.15, suit),
        bar([1.12, y + side * 0.38, 0.1], [1.08, y + side * 0.26, 0.38], 0.13, suit),
      ]),
      ...(i % 2 ? [] : [box([0.07, 0.54, 0.3], [1.52, y, -0.28], RED)]),
    ];
  }).flat();
}
/** One leg of each. The hips are at the origin, and every second person begins with the other leg. */
export function walkersLeg(count: number, apart: number, first: 1 | -1): BufferGeometry[] {
  return Array.from({ length: count }, (_, i) => {
    const y = (i - (count - 1) / 2) * apart;
    const side = first * (i % 2 ? -1 : 1);
    const suit: Triple = [0.88, 0.88, 0.91];
    return [
      bar([0, y + side * 0.12, 0], [-0.45, y + side * 0.13, 0.08], 0.21, suit),
      bar([-0.45, y + side * 0.13, 0.08], [-0.84, y + side * 0.13, 0], 0.18, suit),
      box([0.13, 0.17, 0.34], [-0.87, y + side * 0.13, 0.06], GREY),
      ...(i % 2 ? [] : [box([0.06, 0.17, 0.17], [-0.22, y + side * 0.12, 0.04], RED)]),
    ];
  }).flat();
}
/** The hips of a walker above the ground, m. */
export const HIPS = 0.95;

/** A carrier with a drum, which lays a cable behind it. */
export const cableLayer = (): BufferGeometry[] => [
  ...carrier(3.4, 2.4),
  pipe('y', 1.5, 1.7, [1.95, 0, -0.7], [0.2, 0.2, 0.24], 12),
  ...both((side) => [pipe('y', 0.12, 2.1, [1.95, side * 0.8, -0.7], YELLOW, 12)]),
];

/** The gantry that lays the rings of the long track: it runs on both sides of it. */
export function trackLayer(): BufferGeometry[] {
  const [half, high] = [6.4, 12];
  return [
    ...both((side) =>
      [-4, 4].flatMap((z) => [
        ...wheel(1.5, 0.7, [side * half, z], true),
        bar([1, side * half, z], [high, side * (half - 0.8), z * 0.8], 0.45, YELLOW),
        bar([1.4, side * half, z], [high * 0.62, side * (half - 0.5), -z * 0.8], 0.22, GREY),
      ]),
    ),
    ...both((side) => [
      box([0.7, 0.7, 9.4], [1.3, side * half, 0], YELLOW),
      box([0.7, 0.6, 7.6], [high, side * (half - 0.8), 0], YELLOW),
      box([0.4, 0.5, 0.3], [high + 0.5, side * (half - 0.8), 3.9], COLD),
      box([0.4, 0.5, 0.3], [high + 0.5, side * (half - 0.8), -3.9], COLD),
      box([0.4, 0.5, 0.3], [2, side * half, 4.8], WARM),
    ]),
    ...[-3.2, 0, 3.2].map((z) => box([0.6, 2 * half - 1.4, 0.6], [high, 0, z], [0.6, 0.62, 0.66])),
    bar([high, 0, 0], [high - 3, 0, 0], 0.25, GREY),
    box([1.2, 1.8, 1.8], [high + 0.8, 0, 0], DARK),
  ];
}
