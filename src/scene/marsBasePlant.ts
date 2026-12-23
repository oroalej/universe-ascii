import type { BufferGeometry } from 'three';
import {
  bar,
  BLACK,
  drum,
  GREY,
  LAMP,
  ORANGE,
  truss,
  WARM,
  WHITE,
} from '@/scene/marsBaseMachines.ts';
import { chance, DUST, dusty } from '@/scene/marsBasePieces.ts';
import { both, box, sheet, SILVER, type Triple } from '@/scene/parts/craft.ts';

/**
 * Power and fuel of the Mars base, in m: x up, z along the longest side.
 *
 * Water from ice and carbon dioxide from the air become methane and oxygen in the Sabatier process, with power from a
 * large field of solar cells: E. Musk, "Making Humans a Multi-Planetary Species", New Space 2017, and "Making Life
 * Multi-Planetary", New Space 2018. A ship needs 933 t of oxygen and 267 t of methane for the way back: J. Heldmann et
 * al., "Mission Architecture Using the SpaceX Starship Vehicle to Enable a Sustained Human Presence on Mars", New Space
 * 2022. The machines of the plant and their sizes are made up from what such a plant needs: air intakes with
 * compressors, reactors, electrolysis, a cold box that makes liquids, tanks and radiators.
 */

const CELLS: Triple = [0.035, 0.075, 0.34];
const CELLS_TOO: Triple = [0.05, 0.1, 0.42];
const FROST: Triple = [0.86, 0.93, 1.05];
const COLD: Triple = [0.62, 0.72, 0.84];

/** One roll of solar cells, laid out along z from 0, on low frames. Width and length in m. */
export function cellRow(wide: number, long: number, section: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const count = Math.round(long / section);
  const [low, high] = [0.62, 1.25];
  /** The side away from the Sun, which is on the left, stands a little higher. */
  const at = (y: number, z: number, up = 0): Triple => [
    (low + high) / 2 + ((high - low) * y) / wide + up,
    y,
    z,
  ];
  const strip = (
    from: readonly [number, number],
    to: readonly [number, number],
    color: Triple,
    up = 0,
  ) =>
    sheet(
      [
        at(from[0], from[1], up),
        at(to[0], from[1], up),
        at(to[0], to[1], up),
        at(from[0], to[1], up),
      ],
      color,
    );
  const h = wide / 2;
  // The sheet itself is light, and the cells lie on top of it.
  parts.push(strip([-h, 0], [h, long], [0.6, 0.6, 0.64]));
  for (let i = 0; i < count; i++) {
    const [z, next] = [i * section + 0.22, (i + 1) * section - 0.22];
    const color = (i + 1) % 2 ? CELLS : CELLS_TOO;
    parts.push(strip([-h + 0.2, z], [-0.1, next], color, 0.05));
    parts.push(strip([0.1, z], [h - 0.2, next], color, 0.05));
    if (i % 5 === 0) {
      parts.push(
        ...both((side) => [bar([-0.6, side * h * 0.9, z], at(side * h * 0.9, z), 0.16, GREY, 3)]),
      );
    }
  }
  return parts;
}

/** A row far away: the same, with larger fields. */
export const farRow = (wide: number, long: number): BufferGeometry[] => {
  const count = Math.round(long / 16);
  const h = wide / 2;
  const across = (z: number, next: number, up: number, color: Triple, edge: number) =>
    sheet(
      [
        [0.7 + up, -h + edge, z],
        [1.3 + up, h - edge, z],
        [1.3 + up, h - edge, next],
        [0.7 + up, -h + edge, next],
      ],
      color,
    );
  return [
    across(0, long, 0, [0.5, 0.48, 0.5], 0),
    ...Array.from({ length: count }, (_, i) =>
      across(
        (i * long) / count + 0.5,
        ((i + 1) * long) / count - 0.5,
        0.06,
        i % 2 ? CELLS : CELLS_TOO,
        0.3,
      ),
    ),
  ];
};

/** The frame of a part of the plant, 8.4 m long in the end, which drives to its place by itself. */
const skid = (): BufferGeometry[] => [
  box([0.5, 3, 12], [1, 0, 0], GREY),
  ...both((side) =>
    [-4.6, -3, 3, 4.6].map((z) =>
      drum([0.6, side * 1.7 - 0.3, z], [0.6, side * 1.7 + 0.3, z], 1.2, BLACK, 8),
    ),
  ),
  // Feet that carry it later, down into the ground.
  ...both((side) =>
    both((end) => [bar([1, side * 1.9, end * 5.7], [-0.6, side * 1.9, end * 5.7], 0.3, SILVER)]),
  ),
];

/** A container with ribs on its long sides. */
const ribbed = (color: Triple): BufferGeometry[] => [
  box([3, 3, 12], [2.8, 0, 0], color),
  ...both((side) =>
    Array.from({ length: 9 }, (_, i) => {
      const [y, z] = [side * 1.53, -5.4 + i * 1.3];
      const [low, high] = [1.45, 4.15];
      return sheet(
        [
          [low, y, z],
          [high, y, z],
          [high, y, z + 0.4],
          [low, y, z + 0.4],
        ],
        [color[0] * 0.68, color[1] * 0.68, color[2] * 0.7],
      );
    }),
  ),
];

export type Unit = 'air' | 'reactors' | 'split' | 'cold' | 'power';

const UNITS: Readonly<Record<Unit, () => BufferGeometry[]>> = {
  // Takes in the thin air, which is carbon dioxide, through filters and large fans.
  air: () => [
    ...ribbed(WHITE),
    ...[-4, 0, 4].flatMap((z) => [
      drum([4.3, 0, z], [5.1, 0, z], 2.9, GREY, 14),
      drum([5.1, 0, z], [5.14, 0, z], 2.5, BLACK, 14),
      box([0.08, 2.5, 0.3], [5.2, 0, z], SILVER),
      box([0.08, 0.3, 2.5], [5.2, 0, z], SILVER),
    ]),
    ...both((side) => [box([1.9, 0.12, 5], [2.9, side * 1.58, -1.5], ORANGE)]),
  ],
  // Hydrogen and carbon dioxide become methane and water.
  reactors: () => [
    ...[-4.2, -1.4, 1.4].flatMap((z, i) => [
      drum([1.3, 0, z], [7.4 - i * 0.7, 0, z], 2, i % 2 ? SILVER : WHITE, 12),
      drum([7.4 - i * 0.7, 0, z], [8.1 - i * 0.7, 0, z], [2, 0.7], GREY, 12),
      bar([8 - i * 0.7, 0, z], [8 - i * 0.7, 0, z + 2.4], 0.3, ORANGE, 5),
      ...[2.6, 4.6].map((x) => drum([x, 0, z], [x + 0.18, 0, z], 2.2, ORANGE, 12)),
    ]),
    box([2.6, 2.8, 2.6], [2.5, 0, 4.4], WHITE),
    ...both((side) =>
      [-5.6, 2.8].map((z) => bar([1.2, side * 1.4, z], [6, side * 1.4, z], 0.2, ORANGE)),
    ),
    bar([6, 1.4, -5.6], [6, 1.4, 2.8], 0.2, ORANGE),
    bar([6, -1.4, -5.6], [6, -1.4, 2.8], 0.2, ORANGE),
  ],
  // Water becomes hydrogen and oxygen.
  split: () => [
    ...ribbed([0.62, 0.7, 0.8]),
    ...[-3.6, 0, 3.6].map((z) => box([0.9, 2, 2.4], [4.7, 0, z], SILVER)),
    bar([4.6, 1.2, -5.4], [4.6, 1.2, 5.4], 0.3, [0.2, 0.45, 0.9], 5),
    bar([4.6, -1.2, -5.4], [4.6, -1.2, 5.4], 0.3, WHITE, 5),
  ],
  // Makes both of them so cold that they are liquid.
  cold: () => [
    box([8.6, 3, 4.4], [5.6, 0, -3], WHITE),
    box([1.6, 3.06, 4.46], [2.1, 0, -3], FROST),
    ...both((side) => [box([4, 0.1, 0.5], [6, side * 1.55, -3], ORANGE)]),
    drum([2.6, 0, 0.4], [2.6, 0, 5.6], 2.2, COLD, 12),
    drum([4.3, 0, 0.4], [4.3, 0, 5], 1.1, SILVER, 10),
    ...truss(11.4, 1, 6, GREY, 0.12).map((part) => part.translate(1, 0, 3)),
    box([0.3, 0.3, 0.3], [12.5, 0, 3], LAMP),
  ],
  // Batteries, for the nights.
  power: () => [
    ...ribbed([0.78, 0.78, 0.8]),
    ...both((side) =>
      [-4, -1.3, 1.3, 4].map((z) => box([0.5, 0.08, 0.7], [3.4, side * 1.6, z], [0.4, 2.6, 1.1])),
    ),
    ...[-4, -1.3, 1.3, 4].map((z) => box([0.5, 2, 1.6], [4.5, 0, z], GREY)),
  ],
};

/** They fit into a hold that is 9 m wide. */
const SHORT = 0.7;
export const unit = (kind: Unit): BufferGeometry[] =>
  dusty([...skid(), ...UNITS[kind]()], 3.4, 0.6).map((part) => part.scale(1, 1, SHORT));

/** A tank, standing at its foot in the origin. Oxygen and methane in it are so cold that frost grows. */
export function tank(high: number, wide: number, seed: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const [x, next] = [0.8 + (i * high) / steps, 0.8 + ((i + 1) * high) / steps];
    // Frost up to the level of what is in it, with a ragged edge.
    const frosty = i < 4 + 2 * chance(seed);
    const shade = 0.88 + 0.2 * chance(seed + i);
    const color = (frosty ? FROST : SILVER).map((v) => v * shade) as unknown as Triple;
    parts.push(bar([x, 0, 0], [next, 0, 0], wide, color, 16));
  }
  parts.push(
    drum([0.8 + high, 0, 0], [0.8 + high + wide * 0.22, 0, 0], [wide, wide * 0.45], WHITE, 16),
    drum([-0.6, 0, 0], [0.8, 0, 0], wide * 0.8, GREY, 12),
    ...both((side) => [
      bar(
        [0, wide / 2 + 0.2, side * 0.35],
        [high + 0.6, wide / 2 + 0.2, side * 0.35],
        0.12,
        ORANGE,
        3,
      ),
    ]),
    bar([high + 1.2, 0, 0], [high + 3.4, 0, 0], 0.2, SILVER),
    box([0.24, 0.24, 0.24], [high + 3.5, 0, 0], ORANGE),
  );
  return dusty(parts, 2.6, 0.6);
}

/** A sheet that gives heat away to the sky, 9 m long, standing up from its hinge at the origin. */
export const radiator = (): BufferGeometry[] => [
  box([4.6, 0.14, 9], [2.6, 0, 0], [0.95, 0.95, 0.98]),
  ...Array.from({ length: 6 }, (_, i) =>
    box([4.5, 0.2, 0.12], [2.6, 0, -3.75 + i * 1.5], [0.6, 0.62, 0.68]),
  ),
  bar([0.3, 0, -4.6], [0.3, 0, 4.6], 0.36, GREY, 6),
];

/** Pipes next to each other, along z from 0, on low feet. */
export function pipes(long: number, colors: readonly Triple[]): BufferGeometry[] {
  const wide = (colors.length - 1) * 0.75;
  const parts = colors.map((color, i) =>
    bar([1.25, i * 0.75 - wide / 2, 0], [1.25, i * 0.75 - wide / 2, long], 0.5, color, 6),
  );
  for (let z = 3; z < long; z += 7) {
    parts.push(
      box([0.16, wide + 1.1, 0.3], [0.94, 0, z], GREY),
      ...both((side) => [
        bar([-0.6, side * (wide / 2 + 0.3), z], [1, side * (wide / 2 + 0.3), z], 0.2, GREY, 3),
      ]),
    );
  }
  return parts;
}

export const PIPE = {
  oxygen: FROST,
  methane: [0.95, 0.5, 0.12] as Triple,
  water: [0.25, 0.5, 0.95] as Triple,
};

/** Where ice lies open after the excavators took the ground off it: dirty ice with steps, in a rim of soil. */
export function icePit(radius: number): BufferGeometry[] {
  const ring = 18;
  const place = (r: number, i: number, x: number): Triple => {
    const a = (i * 2 * Math.PI) / ring;
    const out = r * (1 + 0.14 * Math.sin(3 * a + 1) + 0.08 * Math.sin(5 * a));
    return [x, out * Math.sin(a) * 1.25, out * Math.cos(a)];
  };
  const parts: BufferGeometry[] = [];
  // From the outside in: up the rim, down inside of it, and over the ice.
  const steps = [
    { r: 1.32, x: -0.4, color: DUST },
    { r: 1.14, x: 1.9, color: DUST },
    { r: 0.98, x: 0.62, color: [0.4, 0.17, 0.08] as Triple },
    { r: 0.8, x: 0.52, color: [0.62, 0.5, 0.46] as Triple },
    { r: 0.42, x: 0.46, color: [0.78, 0.84, 0.95] as Triple },
    { r: 0.001, x: 0.44, color: [0.7, 0.82, 1] as Triple },
  ];
  for (let k = 0; k + 1 < steps.length; k++) {
    for (let i = 0; i < ring; i++) {
      const shade = 0.8 + 0.36 * chance(31 * k + i);
      const color = steps[k + 1].color.map((v) => v * shade) as unknown as Triple;
      const [a, b] = [steps[k], steps[k + 1]];
      parts.push(
        sheet(
          [
            place(radius * a.r, i, a.x),
            place(radius * a.r, i + 1, a.x),
            place(radius * b.r, i + 1, b.x),
            place(radius * b.r, i, b.x),
          ],
          color,
        ),
      );
    }
  }
  return parts;
}

/** Where excavators tip the ice into the plant. */
export const hopper = (): BufferGeometry[] =>
  dusty(
    [
      drum([2.6, 0, 0], [5.4, 0, 0], [1.6, 5], ORANGE, 8),
      ...both((side) =>
        both((end) => [
          bar([-0.6, side * 1.8, end * 1.8], [4.2, side * 1.8, end * 1.8], 0.3, GREY),
        ]),
      ),
      // The melter below it, and the pipe out of that.
      box([2, 2.6, 2.6], [1.6, 0, 0], WHITE),
      box([0.4, 0.08, 1.2], [2, 1.34, 0], WARM),
      drum([1.4, 0, 1.3], [1.4, 0, 5], 0.5, PIPE.water, 6),
    ],
    2.6,
  );
