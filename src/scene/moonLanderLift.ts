import { type BufferGeometry, CylinderGeometry, type Mesh } from 'three';
import { DEG } from '@/core/constants.ts';
import { LEGS } from '@/core/missions/starship.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { course, follow } from '@/scene/moonLanderCourse.ts';
import { door, DOOR, LANDER, RAIL } from '@/scene/moonLanderHull.ts';
import {
  beam,
  both,
  box,
  build,
  crumpled,
  GOLD,
  paint,
  sheet,
  SILVER,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';

/**
 * The lift of the lunar Starship, and what goes up and down with it.
 *
 * "A simple pulley system will lower two crew members to the surface in an elevator basket": NASA, "Human Landing
 * System" paper at the International Astronautical Congress, October 2026. It starts about 115 feet above the ground,
 * in the garage below the cabin: NASA Office of Inspector General, IG-26-004, March 2026. The basket is drawn after the
 * picture with two people in it that NASA and SpaceX published in November 2024: an open frame of grey steel with braces
 * and plates full of holes, a platform in front of it with bright hand rails, and one rope. Its sizes, the arm that
 * carries it, how the door opens, and all times are made up. Nothing says how fast it is: here a ride takes seven seconds
 * of the film.
 */

/**
 * Seconds after the landing. The first two people go down, the lift fetches a cart with tools, and brings them up again.
 * Later they go out twice more.
 */
const DOOR_OPEN = course(
  [62, 0],
  [84, 1],
  [472, 1],
  [488, 0],
  [492, 0],
  [508, 1],
  [1212, 1],
  [1236, 0],
  [1290, 0],
  [1312, 1],
  [1952, 1],
  [1974, 0],
  [2000, 0],
  [2020, 1],
);
const OUT = course(
  [84, 0],
  [112, 1],
  [455, 1],
  [472, 0],
  [508, 0],
  [526, 1],
  [1190, 1],
  [1212, 0],
  [1312, 0],
  [1338, 1],
  [1928, 1],
  [1952, 0],
  [2020, 0],
  [2044, 1],
);
const HIGH = course(
  [112, 1],
  [250, 0],
  [332, 0],
  [455, 1],
  [526, 1],
  [650, 0],
  [1052, 0],
  [1190, 1],
  [1338, 1],
  [1476, 0],
  [1790, 0],
  [1928, 1],
  [2044, 1],
  [2182, 0],
);
/** The front of the basket folds down and becomes a ramp. */
const RAMP = course(
  [250, 0],
  [259, 1],
  [321, 1],
  [331, 0],
  [650, 0],
  [659, 1],
  [1041, 1],
  [1051, 0],
  [1476, 0],
  [1485, 1],
  [1779, 1],
  [1789, 0],
  [2182, 0],
  [2191, 1],
);
/** The cart comes into the basket while the door is closed, and leaves it at the ground. */
export const CART = { loaded: 490, rolls: 660 } as const;

/** The basket: its width along y, its depth along z and its height, m. */
const BASKET = { wide: 2.8, deep: 2, high: 2.55 };
/** The middle of the basket in the garage, and at its rails outside, m from the axis of the ship. */
const AWAY = { in: 3.2, out: RAIL.away + 0.4 + BASKET.deep / 2 };
/** Its floor at both ends of the way, as x of the ship. */
const FLOOR = { high: LANDER.door[0] + 0.06, low: 0.2 - LEGS.moon };
/** Under the ceiling of the garage. */
const ARM = LANDER.door[1] - 0.28;

/** Where the floor of the basket is: x, and z of its middle. */
export const basketAt = (seconds: number): { x: number; z: number } => ({
  x: FLOOR.low + (FLOOR.high - FLOOR.low) * follow(HIGH, seconds),
  z: AWAY.in + (AWAY.out - AWAY.in) * follow(OUT, seconds),
});

const WHITE: Triple = [0.9, 0.9, 0.92];
const GREY: Triple = [0.42, 0.43, 0.47];
const DARK: Triple = [0.1, 0.1, 0.12];
const LAMP: Triple = [5, 4.9, 4.4];
const FRAME: Triple = [0.56, 0.57, 0.62];
const BRIGHT: Triple = [0.97, 0.97, 1];

/** A plate with rows of holes, between two corners across from each other. The third of its sizes is how thick it is. */
function holed(size: Triple, at: Triple, rows: number, columns: number): BufferGeometry[] {
  const flat = size[1] < size[2] ? 1 : 2;
  const along = 3 - flat;
  const holes = Array.from({ length: rows * columns }, (_, k) => {
    const spot = [(Math.floor(k / columns) + 0.5) / rows - 0.5, (k % columns) + 0.5] as const;
    const across = size[along] * (spot[1] / columns - 0.5);
    const wide = (0.5 * size[along]) / columns;
    return box(
      [
        (0.45 * size[0]) / rows,
        flat === 1 ? size[1] * 1.3 : wide,
        flat === 2 ? size[2] * 1.3 : wide,
      ],
      [
        at[0] + size[0] * spot[0],
        at[1] + (along === 1 ? across : 0),
        at[2] + (along === 2 ? across : 0),
      ],
      DARK,
    );
  });
  return [box(size, at, FRAME), ...holes];
}

/** Its origin is in the middle of its floor. */
function basket(): BufferGeometry[] {
  const [y, z, x] = [BASKET.wide / 2, BASKET.deep / 2, BASKET.high];
  const post = (from: Triple, to: Triple, width = 0.08) => beam(from, to, width, FRAME);
  const sides = both((side) => [
    // Posts, rails for the hands, and braces that cross.
    ...[-z, z].map((at) => post([0, side * y, at], [x, side * y, at], 0.13)),
    ...[0.04, 1.2].map((up) => post([up, side * y, -z], [up, side * y, z])),
    post([x, side * y, -z], [x, side * y, z], 0.13),
    post([0.04, side * y, -z], [1.2, side * y, z], 0.06),
    post([1.2, side * y, -z], [0.04, side * y, z], 0.06),
    ...holed([0.4, 0.025, 1.86], [0.26, side * y, 0], 3, 8),
    ...holed([1.2, 0.025, 0.36], [1.85, side * y, -z + 0.26], 7, 2),
    // Lamps at the upper corners.
    box([0.08, 0.34, 0.1], [x - 0.11, side * (y - 0.3), z], LAMP),
    // The shoes that run on the rails.
    box([0.36, 0.26, 0.1], [x - 0.2, side * RAIL.side, -z - 0.27], GREY),
    beam([x - 0.2, side * RAIL.side, -z], [x - 0.2, side * RAIL.side, -z - 0.27], 0.09, GREY),
    box([0.36, 0.26, 0.1], [0.3, side * RAIL.side, -z - 0.27], GREY),
    beam([0.3, side * RAIL.side, -z], [0.3, side * RAIL.side, -z - 0.27], 0.09, GREY),
  ]);
  return [
    ...sides,
    box([0.07, BASKET.wide, BASKET.deep], [0, 0, 0], GREY),
    // Its floor is a grid.
    ...Array.from({ length: 9 }, (_, k) =>
      box([0.02, 0.03, BASKET.deep], [0.045, -1.12 + k * 0.28, 0], DARK),
    ),
    ...[0.04, 1.2, x].map((up) => post([up, -y, -z], [up, y, -z])),
    post([x, -y, z], [x, y, z], 0.13),
    post([0.04, -y, -z], [1.2, 0, -z], 0.06),
    post([1.2, 0, -z], [0.04, y, -z], 0.06),
    // Two beams across its top carry the pulley on which it hangs.
    ...[-0.16, 0.16].map((at) => post([x, -y, at], [x, y, at], 0.09)),
    box([0.1, 0.5, 0.46], [x + 0.03, 0, 0], GREY),
  ];
}

/** The platform in front of the basket, with its hinge at the origin, and with a hand rail on both sides. */
function ramp(): BufferGeometry[] {
  const rail = (from: Triple, to: Triple) => beam(from, to, 0.05, BRIGHT);
  return [
    box([1.05, 2.44, 0.05], [0.55, 0, 0], GREY),
    ...[0.15, 0.35, 0.55, 0.75, 0.95].map((x) => box([0.05, 2.3, 0.08], [x, 0, 0], DARK)),
    box([0.05, 2.46, 0.09], [1.06, 0, 0], FRAME),
    // They stand across it while it is down, and point into the basket while it is up.
    ...both((side) => {
      const y = side * 1.16;
      return [
        rail([0.12, y, 0], [0.12, y, -0.86]),
        rail([0.12, y, -0.86], [0.26, y, -1.02]),
        rail([0.26, y, -1.02], [0.82, y, -0.86]),
        rail([0.82, y, -0.86], [0.94, y, -0.72]),
        rail([0.94, y, -0.72], [0.94, y, 0]),
      ];
    }),
  ];
}

/** Two beams that slide out of the garage with the pulleys at their ends. It is built where it is when it is out. */
function arm(): BufferGeometry[] {
  const [from, to] = [AWAY.out - 3.9, AWAY.out + 0.35];
  return [
    ...both((side) => [
      box([0.22, 0.14, to - from], [ARM, side * 0.92, (from + to) / 2], WHITE),
      tube('y', 0.1, 0.3, [ARM - 0.02, side * 0.14, AWAY.out], DARK),
    ]),
    box([0.16, 1.9, 0.16], [ARM, 0, to - 0.1], WHITE),
    box([0.2, 1.9, 0.12], [ARM, 0, AWAY.out], GREY),
    // The winch, and a lamp that shines down on the basket.
    tube('y', 0.7, 0.36, [ARM - 0.02, 0, AWAY.out - 0.55], GREY),
    box([0.06, 0.5, 0.16], [ARM - 0.12, 0, to - 0.1], LAMP),
  ];
}

/** The rope, of the length 1, with its upper end at x = 0. It runs down, around the pulley, and up again. */
const ropes = (): BufferGeometry[] =>
  both((side) => [
    paint(
      new CylinderGeometry(0.028, 0.028, 1, 6).rotateZ(Math.PI / 2),
      [0.95, 0.95, 1],
      [-0.5, side * 0.1, 0],
    ),
  ]);

/** The room behind the door, with two airlocks at its back. */
export function garage(): BufferGeometry[] {
  const [low, high] = LANDER.door;
  const [back, front] = [1.15, 4.24];
  const [wide, deep] = [4.5 * Math.sin(DOOR * DEG), front];
  // Lamps light it up from its ceiling.
  const wall: Triple = [1.7, 1.7, 1.65];
  const hatch = (side: number): BufferGeometry[] => {
    const y = side * 0.78;
    const shape = (grow: number, z: number, color: Triple) =>
      sheet(
        (
          [
            [-0.8, -0.46],
            [-0.98, -0.3],
            [-0.98, 0.3],
            [-0.8, 0.46],
            [0.8, 0.46],
            [0.98, 0.3],
            [0.98, -0.3],
            [0.8, -0.46],
          ] as const
        ).map(([up, across]): Triple => [low + 1.25 + up * grow, y + across * grow, z]),
        color,
      );
    return [
      shape(1.22, back + 0.03, [0.3, 0.3, 0.34]),
      shape(1, back + 0.05, [1.2, 1.2, 1.22]),
      // A round window with the light of the airlock behind it, and the wheel that opens the hatch.
      paint(
        new CylinderGeometry(0.15, 0.15, 0.04, 12).rotateX(Math.PI / 2),
        [4.6, 4, 2.9],
        [low + 1.75, y, back + 0.07],
      ),
      paint(new CylinderGeometry(0.2, 0.2, 0.05, 12).rotateX(Math.PI / 2), GREY, [
        low + 1.15,
        y,
        back + 0.08,
      ]),
      // A lamp says whether there is air inside.
      box([0.1, 0.24, 0.05], [low + 2.62, y, back + 0.05], side > 0 ? [0.4, 5, 1] : [5, 0.6, 0.3]),
    ];
  };
  return [
    sheet(
      [
        [low, -wide, back],
        [low, wide, back],
        [high, wide, back],
        [high, -wide, back],
      ],
      wall,
    ),
    ...both((side) => [
      sheet(
        [
          [low, side * wide, back],
          [low, side * wide, deep],
          [high, side * wide, deep],
          [high, side * wide, back],
        ],
        [1.35, 1.35, 1.32],
      ),
      box([0.08, 0.16, 2.4], [high - 0.08, side * 1.2, 2.7], LAMP),
      // Bags with tools on the walls.
      crumpled(box([0.7, 0.2, 0.6], [low + 1.5, side * 1.4, 2.4], [1.1, 1.08, 1]), 0.25, 0.3, 0.15),
    ]),
    sheet(
      [
        [low, -wide, back],
        [low, -wide, deep],
        [low, wide, deep],
        [low, wide, back],
      ],
      GREY,
    ),
    sheet(
      [
        [high, -wide, back],
        [high, wide, back],
        [high, wide, deep],
        [high, -wide, deep],
      ],
      GREY,
    ),
    ...both(hatch),
    crumpled(box([0.5, 0.5, 0.3], [low + 2.7, 0, back + 0.2], GOLD), 0.2, 0.4, 0.2),
    // The frame around the hole in the hull.
    ...both((side) => [
      box([high - low, 0.1, 0.2], [(low + high) / 2, side * wide, front + 0.02], SILVER),
    ]),
    box([0.1, 2 * wide, 0.3], [low - 0.02, 0, 4.36], SILVER),
    box([0.08, 2 * wide, 0.24], [high + 0.02, 0, 4.36], SILVER),
  ];
}

const part = (
  pieces: BufferGeometry[],
  place: (mesh: Mesh, seconds: number) => void,
  casts = true,
): LoosePart => ({
  geometry: build(pieces).hull,
  casts,
  move: (mesh, seconds) => {
    place(mesh, seconds);
    return true;
  },
});

/** The door, the arm, and the basket on its ropes. */
export const lift = (): LoosePart[] => [
  part([door()], (mesh, seconds) => {
    // It comes out a little, and slides around the hull.
    const open = follow(DOOR_OPEN, seconds);
    const [off, aside] = [Math.min(1, open / 0.15), Math.max(0, (open - 0.15) / 0.85)];
    mesh.scale.set(1, 1 + 0.028 * off, 1 + 0.028 * off);
    mesh.rotation.x = (2 * DOOR + 2.5) * aside * DEG;
  }),
  part(arm(), (mesh, seconds) => {
    mesh.position.z = basketAt(seconds).z - AWAY.out;
  }),
  part(
    ropes(),
    (mesh, seconds) => {
      const { x, z } = basketAt(seconds);
      const top = ARM - 0.2;
      mesh.position.set(top, 0, z);
      mesh.scale.x = Math.max(0.01, top - x - BASKET.high);
    },
    false,
  ),
  part(basket(), (mesh, seconds) => {
    const { x, z } = basketAt(seconds);
    mesh.position.set(x, 0, z);
  }),
  part(ramp(), (mesh, seconds) => {
    const { x, z } = basketAt(seconds);
    mesh.position.set(x, 0, z + BASKET.deep / 2);
    mesh.rotation.y = -103 * DEG * follow(RAMP, seconds);
  }),
];
