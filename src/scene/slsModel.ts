import type { BufferGeometry } from 'three';
import { ORION } from '@/scene/orionModel.ts';
import {
  aroundHull,
  beam,
  bell,
  both,
  box,
  lathe,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';

/**
 * The Space Launch System of Artemis II, in m above the foot of its boosters, with the boosters at both sides along y.
 * Sizes: NASA, "SLS Reference Guide for Artemis II", 2025, and "Artemis I Reference Guide", 2022.
 */

const DARK: Triple = [0.2, 0.2, 0.23];
const GREY: Triple = [0.55, 0.57, 0.61];
const WHITE: Triple = [0.93, 0.93, 0.95];
const BLACK: Triple = [0.08, 0.08, 0.09];
/** Foam that keeps the tanks cold. It is light at first, and gets darker in the Sun. */
const FOAM: Triple = [0.9, 0.47, 0.17];
const FOLD: Triple = [0.74, 0.36, 0.12];
const RED: Triple = [0.88, 0.13, 0.1];
const BLUE: Triple = [0.12, 0.2, 0.55];

const CORE = 8.41;
const BOOSTER = 3.71;
/** From the middle of the core stage to that of a booster. */
export const BESIDE = CORE / 2 + BOOSTER / 2 + 0.35;
const STAGE = 5.09;

/** Heights of its parts. */
export const SLS = {
  engines: 1.6,
  core: 64.6,
  adapter: 73,
  /** The bell of the upper stage, and its top. */
  bell: 63.8,
  stage: 77.3,
  ring: 78.8,
  /** The heat shield of Orion. */
  capsule: 83.8,
  /** The covers of the capsule end here, and the tower begins. */
  cover: 90.6,
  top: 98.1,
} as const;

const hull = (from: number, to: number, wide: number, narrow: number, color: Triple, sides = 40) =>
  lathe(
    [
      [from, wide / 2],
      [to, narrow / 2],
    ],
    color,
    sides,
  );
/** A flat end of something that has come off. */
const disk = (x: number, wide: number, color: Triple) => tube('x', 0.08, wide, [x, 0, 0], color);
const ribs = (from: number, to: number, wide: number, count: number, color: Triple) =>
  Array.from({ length: count }, (_, k) =>
    aroundHull(
      box([to - from, 0.13, 0.13], [(from + to) / 2, 0, 0], color),
      wide / 2,
      ((k + 0.5) * 2 * Math.PI) / count,
    ),
  );
/** Black and white squares, by which cameras measure how it moves. */
const checker = (x: number, wide: number, angle: number, size: number, columns = 2, rows = 3) =>
  Array.from({ length: columns * rows }, (_, k) => {
    const [i, j] = [k % rows, Math.floor(k / rows)];
    return aroundHull(
      box([size, size, 0.05], [x + (i - (rows - 1) / 2) * size, 0, 0], (i + j) % 2 ? WHITE : BLACK),
      wide / 2 + 0.01,
      angle + ((j - (columns - 1) / 2) * size * 2) / wide,
    );
  });

export function coreStage(): BufferGeometry[] {
  const [low, high] = [SLS.engines + 1.6, SLS.core];
  return [
    hull(low, 9, CORE, CORE, FOAM),
    hull(9, 41.5, CORE, CORE, [0.93, 0.5, 0.19]),
    hull(41.5, 48.3, CORE + 0.06, CORE + 0.06, [0.8, 0.4, 0.14]),
    hull(48.3, 61.2, CORE, CORE, [0.93, 0.5, 0.19]),
    hull(61.2, high, CORE, CORE, FOAM),
    // The part between its tanks is folded, and carries the boosters. Rings mark where pieces were welded.
    ...ribs(41.7, 48.1, CORE + 0.06, 56, FOLD),
    ...ribs(61.4, high - 0.2, CORE, 40, FOLD),
    ...[9, 15.6, 22.2, 28.8, 35.4, 54.6].map((x) =>
      hull(x, x + 0.12, CORE + 0.08, CORE + 0.08, FOLD),
    ),
    // A tunnel for cables, and the pipes that bring oxygen past the lower tank.
    aroundHull(box([55, 0.8, 0.4], [33, 0, 0], FOLD), CORE / 2, 0.35),
    ...[-0.32, 0.32].map((angle) =>
      aroundHull(tube('x', 41, 0.5, [24.5, 0, 0.3], [0.86, 0.44, 0.16]), CORE / 2, Math.PI + angle),
    ),
    // The flag, the letters below it, and the marks for the cameras.
    ...[0, Math.PI].flatMap((angle) => [
      aroundHull(box([2.6, 4.2, 0.05], [57.5, 0, 0], WHITE), CORE / 2 - 0.2, angle),
      ...[-1, -0.5, 0, 0.5, 1].map((x) =>
        aroundHull(box([0.28, 4.2, 0.06], [57.5 + x * 1.1, 0, 0], RED), CORE / 2 - 0.2, angle),
      ),
      aroundHull(box([1.3, 1.8, 0.07], [58.1, 1.15, 0], BLUE), CORE / 2 - 0.2, angle),
    ]),
    ...[0.9, 2.2, 4.1, 5.4].flatMap((angle) => [
      ...checker(12, CORE, angle, 0.9),
      ...checker(51.5, CORE, angle, 0.9),
    ]),
    // The plate behind the four engines, which have flown on Space Shuttles.
    disk(low + 0.02, CORE - 0.1, GREY),
    ...[
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ].flatMap(([y, z]) => [
      bell(low + 1.7, SLS.engines - 1, 2.4, DARK, 24).translate(0, 1.9 * y, 1.9 * z),
      ...[0.35, 0.7].map((s) =>
        hull(
          SLS.engines - 1 + s * 1.6,
          SLS.engines - 0.9 + s * 1.6,
          2.42 - 0.34 * s,
          2.4 - 0.34 * s,
          GREY,
          20,
        ).translate(0, 1.9 * y, 1.9 * z),
      ),
    ]),
    disk(high, CORE - 0.2, GREY),
  ];
}

/** The strokes of the letters N, A, S and A, each on a square from 0 to 1. */
const LETTERS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [
    [0, 0, 0, 1],
    [0, 1, 1, 0],
    [1, 0, 1, 1],
  ],
  [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
  ],
  [
    [0, 0, 1, 0],
    [1, 0, 1, 0.5],
    [1, 0.5, 0, 0.5],
    [0, 0.5, 0, 1],
    [0, 1, 1, 1],
  ],
  [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
  ],
];

/** One of the two boosters, around the axis x: five segments, and its own engine. */
export function booster(): BufferGeometry[] {
  const joints = [9.2, 17.4, 25.6, 33.8, 42];
  const letters = [0, Math.PI].flatMap((angle) =>
    LETTERS.flatMap((strokes, i) =>
      strokes.map(([x0, y0, x1, y1]) => {
        const place = (x: number, y: number): Triple => [
          38.6 - 3.3 * i + 2.3 * y,
          (0.5 - x) * 2.2,
          Math.sqrt((BOOSTER / 2) ** 2 - ((0.5 - x) * 2.2) ** 2) + 0.02,
        ];
        return beam(place(x0, y0), place(x1, y1), 0.38, RED).rotateX(angle);
      }),
    ),
  );
  return [
    // The skirt on which the whole rocket stands.
    hull(0, 2.3, 5.3, BOOSTER + 0.1, WHITE, 28),
    bell(1.8, -0.7, 3.6, DARK, 24),
    hull(2.3, 49.2, BOOSTER, BOOSTER, WHITE, 28),
    ...joints.map((x) => hull(x, x + 0.35, BOOSTER + 0.1, BOOSTER + 0.1, [0.78, 0.79, 0.82], 28)),
    hull(3.2, 3.9, BOOSTER + 0.05, BOOSTER + 0.05, BLACK, 28),
    hull(46.6, 47.4, BOOSTER + 0.05, BOOSTER + 0.05, BLACK, 28),
    // Its nose.
    lathe(
      [
        [49.2, BOOSTER / 2],
        [51.2, 1.42],
        [53, 0.62],
        [53.9, 0],
      ],
      WHITE,
      28,
    ),
    aroundHull(box([42, 0.5, 0.25], [25, 0, 0], [0.8, 0.81, 0.84]), BOOSTER / 2, 1.2),
    ...[0.8, 2.4, 3.9, 5.5].flatMap((angle) => checker(12.5, BOOSTER, angle, 0.62, 2, 5)),
    ...letters,
  ];
}

/** Both of them in their places, with what holds them. */
export const boosters = (): BufferGeometry[] =>
  both((side) => [
    ...booster().map((part) => part.translate(0, side * BESIDE, 0)),
    beam([45, side * (CORE / 2), 0], [45, side * (BESIDE - 1.6), 0], 1, GREY),
    ...[-1, 1].map((z) =>
      beam([5, side * 3.6, 2.2 * z], [5, side * (BESIDE - 0.4), 1.7 * z], 0.45, GREY),
    ),
  ]);

/** The cone between the core stage and the upper stage, which stays on the core stage. */
export const stageAdapter = (): BufferGeometry[] => [
  hull(SLS.core, SLS.adapter, CORE, STAGE + 0.1, [0.92, 0.5, 0.2]),
  ...ribs(SLS.core + 0.2, SLS.core + 0.9, CORE, 32, FOLD),
  hull(SLS.adapter - 0.35, SLS.adapter, STAGE + 0.22, STAGE + 0.16, GREY),
];

/** The upper stage, called ICPS, with the ring on which Orion stands. */
export function upperStage(): BufferGeometry[] {
  const tank: Triple = [0.94, 0.66, 0.38];
  return [
    bell(66.2, SLS.bell, 2.2, [0.36, 0.36, 0.4], 24),
    ...[0.3, 0.6].map((s) =>
      hull(SLS.bell + 2 * s, SLS.bell + 2 * s + 0.06, 2.1 - 0.6 * s, 2.1 - 0.6 * s, GREY, 20),
    ),
    // Oxygen below, in a tank of 3.2 m, and hydrogen above.
    lathe(
      [
        [66.2, 0.3],
        [66.7, 1.2],
        [67.4, 1.6],
        [69, 1.6],
        [69.7, 1.1],
      ],
      [0.82, 0.8, 0.77],
      28,
    ),
    // Struts, and tanks with gas for its small thrusters.
    ...Array.from({ length: 12 }, (_, k) => {
      const [a, b] = [(k * Math.PI) / 6, ((k + (k % 2 ? 0.7 : -0.7)) * Math.PI) / 6];
      return beam(
        [68.9, 1.6 * Math.cos(a), 1.6 * Math.sin(a)],
        [71.2, 2.45 * Math.cos(b), 2.45 * Math.sin(b)],
        0.14,
        WHITE,
      );
    }),
    ...[0.6, 2.1, 3.7, 5.2].map((a) =>
      lathe(
        [
          [69.3, 0],
          [69.5, 0.33],
          [70.1, 0.33],
          [70.3, 0],
        ],
        [0.9, 0.7, 0.3],
        14,
      ).translate(0, 1.75 * Math.cos(a), 1.75 * Math.sin(a)),
    ),
    lathe(
      [
        [70.2, 0],
        [70.6, 1.5],
        [71.2, 2.4],
        [71.6, STAGE / 2],
        [SLS.stage, STAGE / 2],
      ],
      tank,
      40,
    ),
    ...[72.4, 74.2, 76].map((x) =>
      hull(x, x + 0.08, STAGE + 0.06, STAGE + 0.06, [0.8, 0.52, 0.28]),
    ),
    // Its flag and the target at its side.
    aroundHull(box([1.5, 2.5, 0.06], [75.1, 0, 0], WHITE), STAGE / 2 - 0.1, 0),
    ...[-0.5, 0, 0.5].map((x) =>
      aroundHull(box([0.25, 2.5, 0.07], [75.1 + x, 0, 0], RED), STAGE / 2 - 0.1, 0),
    ),
    aroundHull(tube('z', 0.12, 0.61, [73.2, 0, 0], WHITE), STAGE / 2, 0),
    aroundHull(tube('z', 0.16, 0.2, [73.2, 0, 0], BLACK), STAGE / 2, 0),
    hull(SLS.stage, SLS.ring, STAGE + 0.2, 5.5, WHITE),
    // Inside of the ring: the way to the target at its top, and four boxes with small satellites.
    lathe(
      [
        [SLS.ring, 2.75],
        [SLS.ring, 2.45],
        [SLS.stage + 0.3, 2.3],
        [SLS.stage + 0.3, 0],
      ],
      [0.42, 0.42, 0.45],
      36,
    ),
    ...[0.4, 1.1, 2.4, 3.3, 4.5, 5.6].map((a) =>
      aroundHull(box([0.7, 0.42, 0.34], [SLS.ring - 0.7, 0, 0], GREY), 1.95, a),
    ),
    tube('x', 0.1, 0.61, [SLS.stage + 0.45, 0, 0], WHITE),
    tube('x', 0.14, 0.2, [SLS.stage + 0.47, 0, 0], BLACK),
  ];
}

/** The cone that holds the service module on the upper stage. It stays with that. */
export const holder = (): BufferGeometry[] => [
  hull(SLS.ring, SLS.capsule + ORION.back - 0.05, 5.4, 4.4, [0.82, 0.83, 0.86]),
];

/** One of the three covers around the service module. */
export const cover = (which: 0 | 1 | 2): BufferGeometry[] => {
  const [from, to] = [SLS.ring + 0.1, SLS.capsule - 0.2];
  const steps = 10;
  return Array.from({ length: steps }, (_, k) => {
    const angle = ((which + (k + 0.5) / steps) * 2 * Math.PI) / 3;
    return aroundHull(
      box(
        [to - from, 5.5 * Math.sin(Math.PI / (3 * steps)) * 1.02, 0.08],
        [(from + to) / 2, 0, 0],
        k === 0 || k === steps - 1 ? GREY : WHITE,
      ),
      2.7,
      angle,
    );
  });
};

/** The tower whose engine would have pulled the capsule away, with the cover over the capsule. */
export function escapeSystem(): BufferGeometry[] {
  const { capsule, cover: end, top } = SLS;
  return [
    lathe(
      [
        [capsule - 0.2, 2.66],
        [capsule + 0.9, 2.6],
        [capsule + 2.4, 2.25],
        [capsule + 4, 1.65],
        [capsule + 5.6, 0.95],
        [end, 0.5],
      ],
      WHITE,
      40,
    ),
    ...[0, 1, 2, 3].map((i) =>
      aroundHull(
        box([2.2, 0.06, 0.05], [capsule + 0.9, 0, 0], GREY),
        2.6,
        ((i + 0.5) * Math.PI) / 2,
      ),
    ),
    // The window over the hatch.
    aroundHull(box([0.4, 0.4, 0.06], [capsule + 1.4, 0, 0], BLACK), 2.52, 0),
    tube('x', top - end - 1.2, 0.92, [(top + end - 1.2) / 2, 0, 0], WHITE),
    // Four bells of the engine that pulls, which point down and out.
    ...[0, 1, 2, 3].map((i) =>
      aroundHull(
        bell(0.5, -0.45, 0.62, GREY, 14).rotateY(-0.45).translate(94.4, 0, 0.25),
        0.4,
        ((i + 0.5) * Math.PI) / 2,
      ),
    ),
    hull(95.2, 95.9, 0.98, 0.98, GREY, 20),
    lathe(
      [
        [top - 1.3, 0.46],
        [top - 0.6, 0.36],
        [top, 0],
      ],
      WHITE,
      20,
    ),
  ];
}
