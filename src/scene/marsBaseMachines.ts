import { type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { dusty } from '@/scene/marsBasePieces.ts';
import {
  along,
  bell,
  both,
  box,
  lathe,
  paint,
  sheet,
  SILVER,
  solid,
  type Triple,
} from '@/scene/parts/craft.ts';

/**
 * Machines of the Mars base, in m: x up from the ground, z ahead. Their kinds are published, and how they look is made
 * up after such machines:
 * - a drill on a rover for ice, and the well that melts it: Honeybee Robotics, "RedWater: Extraction of Water from Mars'
 *   Ice Deposits" (25 m deep, with a tube from a reel), named by Heldmann et al. 2022
 * - an excavator with bucket drums at both ends: NASA, RASSOR
 * - rovers with a cabin full of air: SpaceX's pictures of its Mars base, 2017 to 2025
 */

export const WHITE: Triple = [0.84, 0.84, 0.86];
export const GREY: Triple = [0.42, 0.43, 0.46];
export const BLACK: Triple = [0.06, 0.06, 0.07];
export const GLASS: Triple = [0.05, 0.08, 0.12];
export const ORANGE: Triple = [0.95, 0.38, 0.06];
/** Lamps, and windows with light behind them. */
export const LAMP: Triple = [5, 4.7, 3.9];
export const WARM: Triple = [4.2, 2.9, 1.4];

/** A bar with four sides and open ends, for frames that are made of many. */
export function bar(from: Triple, to: Triple, width: number, color: Triple, sides = 4) {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const plain = new CylinderGeometry(width / 2, width / 2, long, sides, 1, true);
  return paint(along(plain.rotateZ(-Math.PI / 2), from, to), color, [0, 0, 0]);
}

/** A cylinder between two places, by its radius at each end. */
export function drum(
  from: Triple,
  to: Triple,
  wide: number | readonly [number, number],
  color: Triple,
  sides = 12,
): BufferGeometry {
  const [a, b] = typeof wide === 'number' ? [wide, wide] : wide;
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const plain = new CylinderGeometry(b / 2, a / 2, long, sides).rotateZ(-Math.PI / 2);
  return paint(along(plain, from, to), color, [0, 0, 0]);
}

export const ball = (size: number, at: Triple, color: Triple, fine = 8) =>
  paint(new SphereGeometry(size / 2, fine, Math.ceil(fine * 0.6)), color, at);

/** Wheels of thin metal, with a hub. */
function wheels(places: readonly number[], apart: number, size: number, wide: number) {
  return both((side) =>
    places.flatMap((z) => {
      const y = side * apart;
      return [
        drum([size / 2, y - wide / 2, z], [size / 2, y + wide / 2, z], size, BLACK, 10),
        // The hub.
        sheet(
          [0, 1, 2, 3, 4].map((i): Triple => {
            const a = (i * 2 * Math.PI) / 5;
            const r = size * 0.27;
            return [size / 2 + r * Math.cos(a), y + side * wide * 0.54, z + r * Math.sin(a)];
          }),
          GREY,
        ),
      ];
    }),
  );
}

/** A flat rover without anybody on it, which carries things. Its deck is 1.3 m above the ground. */
export const carrier = (long = 6): BufferGeometry[] =>
  dusty(
    [
      ...wheels([-long * 0.38, 0, long * 0.38], 1.35, 1, 0.5),
      box([0.3, 2, long], [1.05, 0, 0], GREY),
      box([0.12, 2.7, long * 0.98], [1.25, 0, 0], WHITE),
      ...both((side) => [
        bar([0.8, side * 1.1, -long * 0.4], [0.8, side * 1.1, long * 0.4], 0.16, SILVER),
      ]),
      // Its eyes on a short mast, and its lamps.
      box([0.7, 1.6, 0.5], [1.5, 0, long * 0.5], WHITE),
      bar([1.8, 0.9, long * 0.5], [2.9, 0.9, long * 0.5], 0.1, SILVER),
      box([0.22, 0.5, 0.2], [2.95, 0.9, long * 0.5], WHITE),
      box([0.12, 0.34, 0.04], [2.95, 0.9, long * 0.5 + 0.11], GLASS),
      ...both((side) => [box([0.16, 0.3, 0.06], [1.5, side * 0.55, long * 0.5 + 0.27], LAMP)]),
    ],
    1.6,
  );

/** Trussed mast: x up, square, with crossed bars. */
export function truss(high: number, wide: number, steps: number, color: Triple, thick = 0.12) {
  const parts: BufferGeometry[] = [];
  const h = wide / 2;
  const corners = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
  corners.forEach(([y, z], i) => {
    const [y2, z2] = corners[(i + 1) % 4];
    parts.push(bar([0, y, z], [high, y, z], thick, color));
    for (let k = 0; k < steps; k++) {
      const [x, next] = [(high * k) / steps, (high * (k + 1)) / steps];
      parts.push(
        k % 2
          ? bar([x, y, z], [next, y2, z2], thick * 0.6, color, 3)
          : bar([x, y2, z2], [next, y, z], thick * 0.6, color, 3),
      );
    }
  });
  return parts;
}

/** The mast of the drill, 9 m high. It is folded down on to its rover on the way: its foot is at the origin. */
export const drillMast = (): BufferGeometry[] => [
  ...truss(8.6, 1.1, 7, ORANGE, 0.18),
  box([0.7, 1.5, 1.5], [8.8, 0, 0], WHITE),
  box([0.3, 0.3, 0.3], [9.3, 0, 0], LAMP),
  // The reel of the tube that goes down, and its motor.
  drum([3.8, -0.7, -1.15], [3.8, 0.7, -1.15], 2, SILVER, 14),
  drum([3.8, -0.75, -1.15], [3.8, -0.7, -1.15], 2.5, WHITE, 14),
  drum([3.8, 0.7, -1.15], [3.8, 0.75, -1.15], 2.5, WHITE, 14),
];

/** The head that pushes and turns the drill goes up and down in the mast. */
export const drillHead = (): BufferGeometry[] => [
  box([0.9, 0.8, 0.8], [0, 0, 0], WHITE),
  box([0.2, 1.3, 0.3], [0.2, 0, 0], ORANGE),
  drum([-5.6, 0, 0], [0, 0, 0], 0.24, SILVER, 6),
];

/** What stands on the well later: water from melted ice comes up here. */
export const wellHouse = (): BufferGeometry[] =>
  dusty(
    [
      box([2.8, 4, 6], [1.2, 0, 0], WHITE),
      box([0.16, 4.2, 6.2], [2.66, 0, 0], GREY),
      ...[-1.8, 0, 1.8].map((z) => box([1.5, 0.08, 0.9], [1.4, 2.02, z], GREY)),
      ...both((side) => [box([0.3, 0.06, 1.2], [2.2, side * 2.03, 0], LAMP)]),
      drum([2.7, 0, -1.6], [3.9, 0, -1.6], 1.2, SILVER, 10),
      bar([2.7, 1.2, 2], [6, 1.2, 2], 0.12, SILVER),
      box([0.24, 0.24, 0.24], [6, 1.2, 2], LAMP),
    ],
    2.2,
  );

/** The drum from which solar cells are rolled out, behind its rover. */
export const cellDrum = (wide: number): BufferGeometry[] => [
  drum([1.25, -wide / 2, 0], [1.25, wide / 2, 0], 1.7, [0.08, 0.11, 0.3], 12),
  ...both((side) => [
    drum([1.25, side * (wide / 2), 0], [1.25, side * (wide / 2 + 0.12), 0], 2, SILVER, 12),
    bar([1.25, side * (wide / 2 + 0.1), 0], [1.1, side * 1.1, 3], 0.2, GREY),
  ]),
];

/** A rover with a cabin full of air for four, 7 m long, on six wheels. */
export function cabinRover(): BufferGeometry[] {
  const hull = lathe(
    [
      [-3.5, 0],
      [-3.45, 0.8],
      [-3.1, 1.35],
      [-2.5, 1.55],
      [2.2, 1.55],
      [2.9, 1.3],
      [3.3, 0.8],
      [3.4, 0],
    ],
    WHITE,
    14,
  );
  // From lying along x to lying along z.
  hull
    .rotateY(-Math.PI / 2)
    .scale(1.02, 1, 1)
    .translate(2.5, 0, 0);
  return dusty(
    [
      hull,
      ...wheels([-2.5, 0, 2.5], 1.55, 1.3, 0.6),
      box([0.4, 2.2, 6], [1.05, 0, 0], GREY),
      box([0.14, 3.2, 5.6], [1.6, 0, 0], BLACK),
      // The window goes around its front.
      solid(
        [
          [2.55, -1.2, 2.78],
          [2.55, 1.2, 2.78],
          [2.6, -0.7, 3.32],
          [2.6, 0.7, 3.32],
          [3.45, -1.05, 2.45],
          [3.45, 1.05, 2.45],
          [3.35, -0.6, 2.95],
          [3.35, 0.6, 2.95],
        ],
        GLASS,
      ),
      ...both((side) => [
        box([0.5, 0.06, 0.8], [3.05, side * 1.5, 1], WARM),
        box([0.5, 0.06, 0.8], [3.05, side * 1.5, -0.6], WARM),
        box([0.24, 0.4, 0.1], [1.75, side * 0.9, 3.25], LAMP),
        // Two suits hang on the back, and people get into them from inside.
        box([1.4, 0.6, 0.35], [2.5, side * 0.55, -3.55], [0.8, 0.8, 0.82]),
        bar([4, side * 0.9, -2], [4, side * 0.9, 2], 0.14, SILVER),
      ]),
      box([0.3, 1.8, 3.2], [4.15, 0, -0.2], [0.1, 0.13, 0.32]),
      bar([4, 0, -2.4], [5.6, 0, -2.4], 0.08, SILVER),
      box([0.14, 0.14, 0.14], [5.6, 0, -2.4], ORANGE),
    ],
    2,
  );
}

/** One of the drums of the excavator, around y. Its scoops cut into the ground as it turns. */
export const bucketDrum = (): BufferGeometry[] => [
  drum([0, -1.3, 0], [0, 1.3, 0], 1.3, GREY, 12),
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const y = i % 2 ? 0.65 : -0.65;
    return box([0.34, 1.2, 0.14], [0, 0, 0], SILVER)
      .rotateY(-a)
      .translate(0.78 * x, y, 0.78 * z);
  }),
];

/** The body of the excavator, without its drums. */
export const excavator = (): BufferGeometry[] =>
  dusty(
    [
      ...wheels([-0.95, 0.95], 1.35, 1.1, 0.5),
      box([0.9, 2, 3], [1.2, 0, 0], ORANGE),
      box([0.3, 1.6, 2.2], [1.8, 0, 0], WHITE),
      ...both((end) =>
        both((side) => [
          bar([1.4, side * 0.9, end * 1.2], [0.75, side * 1.4, end * 2.9], 0.28, GREY),
        ]),
      ),
      bar([1.9, 0.6, 0], [3, 0.6, 0], 0.1, SILVER),
      box([0.24, 0.5, 0.2], [3, 0.6, 0], LAMP),
    ],
    1.8,
  );

/** Pushes the ground level, and presses it hard with its roller. */
export const grader = (): BufferGeometry[] =>
  dusty(
    [
      drum([1, -1.7, -1.8], [1, 1.7, -1.8], 2, GREY, 14),
      ...wheels([1.3], 1.3, 1.5, 0.6),
      box([1.1, 2, 3.4], [1.8, 0, 0.2], ORANGE),
      box([0.7, 1.7, 1.6], [2.6, 0, -0.4], WHITE),
      ...both((side) => [bar([1.6, side * 1.1, -0.4], [1, side * 1.75, -1.8], 0.24, GREY)]),
      sheet(
        [
          [0.15, -2.1, 3.1],
          [0.15, 2.1, 3.1],
          [1.5, 2.1, 2.8],
          [1.5, -2.1, 2.8],
        ],
        SILVER,
      ),
      ...both((side) => [bar([1, side * 0.9, 1.4], [0.7, side * 1.2, 2.95], 0.2, GREY)]),
      bar([2.9, 0, -0.4], [4.2, 0, -0.4], 0.1, SILVER),
      box([0.24, 0.5, 0.24], [4.2, 0, -0.4], LAMP),
    ],
    1.8,
  );

/** A truck with a crane. The arm is a part of its own, which turns around y at the origin. */
export const craneTruck = (): BufferGeometry[] =>
  dusty(
    [
      ...wheels([-3.4, -1.2, 1.2, 3.4], 1.5, 1.3, 0.6),
      box([0.5, 2.6, 9], [1.3, 0, 0], GREY),
      box([1.6, 2.4, 2], [2.3, 0, 3.4], WHITE),
      box([0.7, 2.44, 0.6], [2.7, 0, 4.12], GLASS),
      drum([1.5, 0, -0.8], [2.1, 0, -0.8], 2.4, SILVER, 10),
      box([1.4, 1.6, 2.4], [2.8, 0, -1.4], ORANGE),
      ...both((side) =>
        both((end) => [bar([1.2, side * 1.2, end * 4], [0, side * 3, end * 4.4], 0.24, SILVER)]),
      ),
    ],
    2,
  );

/** Its arm, along z. */
export const craneArm = (long: number): BufferGeometry[] => [
  ...truss(long, 1.3, Math.round(long / 3.4), ORANGE, 0.26).map((part) =>
    part.rotateY(-Math.PI / 2),
  ),
  bar([-0.4, 0, long], [-long * 0.32, 0, long], 0.12, BLACK),
  box([0.8, 0.5, 0.5], [-long * 0.32, 0, long], ORANGE),
];

/** A dish that talks with the Earth, 6 m wide. It opens along +z, and turns around y at the origin. */
export function dish(wide: number): BufferGeometry[] {
  const radius = wide / 2;
  const deep = wide * 0.19;
  const curve = Array.from({ length: 7 }, (_, i) => {
    const s = i / 6;
    return [deep * s * s, Math.max(0.001, radius * s)] as const;
  });
  // Lathes go around x: this one is turned so that it opens along z.
  const bowl = lathe([...curve].reverse(), WHITE, 20).rotateY(-Math.PI / 2);
  const back = lathe(
    [[-0.16, 0.001], ...curve.map(([x, r]) => [x - 0.16, r] as const)],
    GREY,
    20,
  ).rotateY(-Math.PI / 2);
  const focus: Triple = [0, 0, wide * 0.42];
  return [
    bowl,
    back,
    ...[0, 1, 2].map((i) => {
      const a = (i * 2 * Math.PI) / 3 + 0.5;
      return bar(
        [radius * 0.9 * Math.cos(a), radius * 0.9 * Math.sin(a), deep * 0.81],
        focus,
        0.12,
        GREY,
      );
    }),
    bell(0, 0.5, 0.7, SILVER, 8)
      .rotateY(-Math.PI / 2)
      .translate(...focus),
    box([1, 1.6, 1], [0, 0, -0.6], GREY),
  ];
}

/** What the dish stands on, on its little trailer. */
export const dishFoot = (high: number): BufferGeometry[] =>
  dusty(
    [
      ...wheels([-1, 1], 1.5, 0.9, 0.4),
      box([0.5, 2.6, 3.4], [0.9, 0, 0], WHITE),
      ...both((side) =>
        both((end) => [bar([0.9, side, end * 1.4], [0, side * 2.6, end * 2.6], 0.2, SILVER)]),
      ),
      drum([1.1, 0, 0], [high, 0, 0], [0.9, 0.6], SILVER, 8),
      box([1.3, 1, 1.5], [1.7, 0, -1.2], GREY),
      // A flat aerial for the satellites around Mars.
      box([0.1, 1.5, 1], [2.6, 1.6, 1.1], WHITE).rotateX(0.1),
      bar([1.1, 1.6, 1.1], [2.6, 1.6, 1.1], 0.12, SILVER),
    ],
    1.8,
  );
