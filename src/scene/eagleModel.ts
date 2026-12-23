import type { BufferGeometry } from 'three';
import {
  antenna,
  beam,
  bell,
  both,
  box,
  copyOf,
  crumpled,
  faceted,
  lathe,
  sheet,
  SILVER,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/**
 * The lunar module Eagle, in metres: x up from its feet, y to its right and z to the front, where the ladder is.
 *
 * Sizes: NASA, Apollo News Reference, "Lunar Module" (cabin 92 in wide and 42 in deep, middle 54 in deep, room for the
 * equipment 33 in behind it, tunnel 32 in, beams of the lower half 65 in apart and 81 in long from the centre, feet
 * 37 in, nine rungs 9 in apart); NASA TN D-6850 (feet 167.57 in from the axis, probes of 5.6 ft on three of them);
 * Wikipedia, "Apollo Lunar Module". The rest is drawn after pictures of the mission, and so are the colours of the foil.
 */

const BLACK: Triple = [0.07, 0.07, 0.08];
const DARK: Triple = [0.2, 0.2, 0.23];
const SKIN: Triple = [0.66, 0.68, 0.73];
const PALE: Triple = [0.84, 0.86, 0.9];
const AMBER: Triple = [0.95, 0.58, 0.16];
const YELLOW: Triple = [1, 0.76, 0.34];
const RUST: Triple = [0.66, 0.34, 0.12];

/** Heights of the lower half: its floor, its roof, and where the upper half begins. */
const BODY = { floor: 1.58, roof: 3.2 };
/** Where the cabin of Eagle begins, m above the ground. */
export const CABIN = 3.35;

/** Corners of the eight-sided body, by the ends of its beams. */
const [END, HALF] = [2.06, 0.83];
const CORNERS = [
  [HALF, END],
  [-HALF, END],
  [-END, HALF],
  [-END, -HALF],
  [-HALF, -END],
  [HALF, -END],
  [END, -HALF],
  [END, HALF],
] as const;

/** Blankets on the sides: from which height to which, and of which foil. Those near the engines above are black. */
const BLANKETS: readonly (readonly (readonly [from: number, to: number, color: Triple])[])[] = [
  [
    [0, 0.62, AMBER],
    [0.62, 1, BLACK],
  ],
  [
    [0, 0.3, RUST],
    [0.3, 0.78, YELLOW],
    [0.78, 1, BLACK],
  ],
  [
    [0, 0.5, AMBER],
    [0.5, 1, YELLOW],
  ],
  [
    [0, 0.72, YELLOW],
    [0.72, 1, BLACK],
  ],
];

const turnedAbout = (parts: BufferGeometry[], quarter: number) =>
  parts.map((part) => part.rotateX((quarter * Math.PI) / 2));

/** The leg at the front. The others are the same, turned around. */
function leg(folded: boolean, probe: boolean, landed: boolean): BufferGeometry[] {
  // Until the ship is out of its rocket the legs are folded against the body.
  const foot: Triple = folded ? [0.12, 0, 2.55] : [0.12, 0, 4.256];
  const top: Triple = [2.98, 0, 2.82];
  const on = (share: number): Triple =>
    top.map((value, i) => value + (foot[i] - value) * share) as unknown as Triple;
  const [knee, shin] = [on(0.42), on(0.62)];
  const parts = [
    // The upper half of the strut is wide and wrapped in foil. The lower half slides into it.
    crumpled(beam(top, shin, 0.24, YELLOW), 0.2, 0.5, 0.25),
    beam(shin, foot, 0.15, SILVER),
    beam(on(0.6), on(0.66), 0.3, BLACK),
    // The truss that holds it.
    ...both((side) => [
      beam([BODY.roof - 0.04, side * HALF, END], top, 0.1, AMBER),
      beam([2.05, side * HALF, END], top, 0.1, BLACK),
      beam([1.72, side * HALF, END], knee, 0.12, AMBER),
      beam([1.72, side * HALF, END], [2.05, side * 0.3, folded ? 2.4 : 3], 0.06, SILVER),
    ]),
    // A shallow bowl, with foil around it.
    crumpled(
      lathe(
        [
          [0, 0],
          [0.005, 0.3],
          [0.07, 0.43],
          [0.17, 0.47],
          [0.18, 0.44],
          [0.09, 0.36],
          [0.075, 0],
        ],
        [0.86, 0.68, 0.42],
        18,
      ).translate(0, foot[1], foot[2]),
      0.18,
      0.35,
      0.2,
    ),
  ];
  // The probe under it feels the ground first, and bends away when the foot comes down.
  if (probe && !folded) {
    const end: Triple = landed ? [0.05, 0.55, foot[2] + 1.35] : [-1.58, 0, foot[2]];
    parts.push(beam([0.05, 0, foot[2] + 0.42 * Number(landed)], end, 0.05, SILVER));
    if (!landed) parts.push(tube('x', 0.06, 0.16, end, SILVER));
  }
  return parts;
}

/** The porch in front of the hatch, and the ladder down the front leg. */
function ladder(): BufferGeometry[] {
  const [floor, near, far] = [3.2, 2.06, 3.2];
  const place = (k: number): readonly [number, number] => [
    floor - 0.12 - k * 0.229,
    3.12 + k * 0.105,
  ];
  const [low, high] = [place(8.6), place(-0.4)];
  return [
    ...Array.from({ length: 9 }, (_, k) =>
      box([0.03, 0.8, 0.07], [floor, 0, near + (k + 0.5) * ((far - near) / 9)], SILVER),
    ),
    ...both((side) => [
      beam([floor, side * 0.4, near], [floor, side * 0.4, far], 0.05, SILVER),
      // Rails to hold on to.
      beam([floor, side * 0.42, far], [floor + 0.62, side * 0.46, far - 0.3], 0.045, PALE),
      beam([floor + 0.62, side * 0.46, far - 0.3], [floor + 0.7, side * 0.46, near], 0.045, PALE),
      beam([low[0], side * 0.25, low[1]], [high[0], side * 0.25, high[1]], 0.055, PALE),
    ]),
    ...Array.from({ length: 9 }, (_, k) => {
      const [x, z] = place(k);
      return beam([x, -0.25, z], [x, 0.25, z], 0.045, PALE);
    }),
  ];
}

/** The table with tools and the camera that saw the first step, which Armstrong let down from the porch. */
const table = (): BufferGeometry[] => {
  const turned = (geometry: BufferGeometry) =>
    geometry.rotateX(-Math.PI / 4).translate(1.75, 1.75, 1.75);
  return [
    turned(crumpled(box([0.12, 1.2, 0.72], [0, 0, 0.22], YELLOW))),
    turned(box([0.34, 0.5, 0.34], [0.24, -0.3, 0.1], PALE)),
    turned(box([0.22, 0.34, 0.3], [0.18, 0.28, 0.12], SILVER)),
    beam([2.75, 1.5, 1.5], [1.78, 2.35, 1.5], 0.03, PALE),
    beam([2.75, 1.5, 1.5], [1.78, 1.5, 2.35], 0.03, PALE),
  ];
};

type BaseState = 'folded' | 'flying' | 'landed';

/** What a lander has below its cabin: tanks in an eight-sided frame, on four legs with round feet. */
function makeBase(state: BaseState): BufferGeometry[] {
  const [folded, landed] = [state === 'folded', state === 'landed'];
  const ring = (x: number, wide = 1) => CORNERS.map(([y, z]): Triple => [x, y * wide, z * wide]);
  const sides = CORNERS.flatMap((from, i) => {
    const to = CORNERS[(i + 1) % CORNERS.length];
    // Two blankets next to each other on the sides without a leg.
    const parts = i % 2 ? [0, 0.52, 1] : [0, 1];
    return parts.slice(1).flatMap((end, k) => {
      const at = (share: number, x: number): Triple => [
        BODY.floor + (BODY.roof - BODY.floor) * x,
        1.012 * (from[0] + (to[0] - from[0]) * share),
        1.012 * (from[1] + (to[1] - from[1]) * share),
      ];
      return BLANKETS[(i + 2 * k) % BLANKETS.length].map(([low, high, color]) =>
        crumpled(
          sheet([at(parts[k], low), at(end, low), at(end, high), at(parts[k], high)], color),
          0.2,
        ),
      );
    });
  });
  return [
    solid([...ring(BODY.floor), ...ring(BODY.roof)], BLACK),
    ...sides,
    crumpled(solid([...ring(BODY.roof, 0.99), ...ring(BODY.roof + 0.05, 0.93)], DARK), 0.4, 0.3),
    // The heat shield around the engine, and its bell.
    crumpled(solid([...ring(BODY.floor, 0.98), ...ring(BODY.floor - 0.12, 0.6)], SKIN), 0.3),
    bell(1.6, 0.46, 1.5, [0.36, 0.33, 0.32], 24),
    ...[0, 1, 2, 3].flatMap((i) => turnedAbout(leg(folded, i > 0, landed), i)),
    ...ladder(),
    // Sheets that turn the fire of the small engines away from the foil.
    ...[0, 1, 2, 3].flatMap((i) =>
      turnedAbout(
        [
          crumpled(
            sheet(
              [
                [3.42, 1.42, 1.98],
                [3.42, 1.98, 1.42],
                [2.7, 2.08, 1.62],
                [2.7, 1.62, 2.08],
              ],
              [0.13, 0.13, 0.15],
            ),
            0.3,
            0.4,
          ),
          beam([3.15, 1.4, 1.4], [3.2, 1.75, 1.75], 0.05, SILVER),
        ],
        i,
      ),
    ),
    ...(landed ? table() : []),
  ];
}

/** Four small engines that point up, down, back or ahead, and out. */
function thrusters(at: Triple): BufferGeometry[] {
  const [x, y, z] = at;
  const [out, ahead] = [Math.sign(y), Math.sign(z)];
  const small = () => bell(0.08, 0.36, 0.17, PALE, 10);
  return [
    box([0.3, 0.26, 0.26], at, DARK),
    beam([x, y, z], [x, 0.62 * y, 0.5 * z], 0.12, SKIN),
    beam([x - 0.3, 0.62 * y, 0.5 * z], [x, y, z], 0.07, SKIN),
    small().translate(x, y, z),
    small().rotateZ(Math.PI).translate(x, y, z),
    small()
      .rotateZ((out * Math.PI) / 2)
      .translate(x, y, z),
    small()
      .rotateY((-ahead * Math.PI) / 2)
      .translate(x, y, z),
  ];
}

/** The front of the cabin: a wedge between two slanted windows, over the hatch. */
function face(): BufferGeometry[] {
  const mirrored = (side: number, corners: readonly Triple[]) =>
    corners.map(([x, y, z]): Triple => [x, side * y, z]);
  const front: Triple[] = [
    [0.12, 0.52, 1.72],
    [0.95, 0.5, 1.8],
    [1.2, 0.2, 1.88],
    [2.12, 0.2, 1.72],
    [0.3, 0.95, 1.45],
    [1.2, 1.14, 1.45],
    [2.05, 0.86, 1.45],
    [2.42, 0.3, 1.42],
  ];
  return [
    crumpled(solid([...front, ...mirrored(-1, front)], SKIN), 0.4, 0.14, 0.1),
    crumpled(
      sheet(
        [
          [0.14, -0.41, 1.745],
          [0.14, 0.41, 1.745],
          [0.94, 0.41, 1.815],
          [0.94, -0.41, 1.815],
        ],
        PALE,
      ),
      0.4,
      0.1,
      0.08,
    ),
    box([0.1, 0.1, 0.05], [0.55, -0.28, 1.8], BLACK),
    ...both((side) => [
      // A frame, and the glass in it.
      sheet(
        mirrored(side, [
          [2.04, 0.26, 1.775],
          [1.98, 0.88, 1.5],
          [1.24, 0.42, 1.815],
        ]),
        PALE,
      ),
      sheet(
        mirrored(side, [
          [1.97, 0.32, 1.785],
          [1.92, 0.8, 1.575],
          [1.36, 0.44, 1.815],
        ]),
        BLACK,
      ),
    ]),
  ];
}

/** Tanks stand out on both sides, under sheets of metal and foil with flat sides. */
const cheek = (side: number): BufferGeometry => {
  const shape = lathe(
    [
      [1, 0],
      [1.02, 0.98],
      [1.45, 0.94],
      [1.85, 0.66],
      [2.02, 0.3],
      [2.03, 0],
    ],
    SKIN,
    8,
  );
  const geometry = faceted(shape.rotateZ((side * Math.PI) / 2).translate(0.98, 0, -0.12));
  // Black sheets between the bright ones.
  const color = geometry.getAttribute('color');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < color.count; i++) {
    const a = Math.atan2(normal.getZ(i), normal.getX(i));
    const dark = Math.floor((a / Math.PI + 1) * 4 + 0.5) % 4 === 1;
    if (dark) color.setXYZ(i, ...BLACK);
  }
  return crumpled(geometry, 0.35, 0.16, 0.12);
};

/** The cabin of a lander, with its own engine underneath, which stands at 0. */
function makeCabin(): BufferGeometry[] {
  const plate = (corners: Triple[], color: Triple) =>
    crumpled(solid(corners, color), 0.4, 0.16, 0.1);
  const middle = [-0.86, 0.62].flatMap((z): Triple[] => [
    [0, 1.12, z],
    [0, -1.12, z],
    [1.9, 1.14, z],
    [1.9, -1.14, z],
    [2.42, 0.62, z],
    [2.42, -0.62, z],
  ]);
  return [
    bell(0.25, -0.35, 0.8, [0.4, 0.36, 0.34]),
    // The cabin lies across, like a barrel, with bands around it.
    crumpled(
      lathe(
        [
          [0.55, 1.17],
          [1.46, 1.17],
        ],
        SKIN,
        22,
      )
        .rotateY(-Math.PI / 2)
        .translate(1.26, 0, 0),
      0.4,
      0.14,
      0.1,
    ),
    ...[0.66, 1.06, 1.45].map((z) =>
      lathe(
        [
          [z - 0.03, 1.185],
          [z + 0.03, 1.185],
        ],
        PALE,
        22,
      )
        .rotateY(-Math.PI / 2)
        .translate(1.26, 0, 0),
    ),
    ...face(),
    plate(middle, SKIN),
    ...both((side) => [cheek(side)]),
    // Batteries and electronics in a box at the back, behind sheets of their own.
    plate(
      [-1.72, -0.86].flatMap((z): Triple[] => [
        [0.3, 1.05, z],
        [0.3, -1.05, z],
        [2.05, 1.05, z],
        [2.05, -1.05, z],
        [2.25, 0.8, z + 0.05],
        [2.25, -0.8, z + 0.05],
      ]),
      DARK,
    ),
    ...both((side) => [
      crumpled(box([1.5, 0.92, 0.03], [1.16, side * 0.5, -1.74], PALE), 0.35, 0.2, 0.14),
      crumpled(box([0.8, 0.03, 0.7], [0.8, side * 1.07, -1.3], AMBER), 0.25),
      lathe(
        [
          [-0.24, 0],
          [-0.2, 0.14],
          [0, 0.24],
          [0.2, 0.14],
          [0.24, 0],
        ],
        PALE,
        14,
      ).translate(0.42, side * 0.95, -1.1),
    ]),
    // A skirt of foil where the two halves meet.
    crumpled(
      solid(
        [0, 0.16].flatMap((x) =>
          CORNERS.map(([y, z]): Triple => [x, y * (0.72 - x), z * (0.8 - x)]),
        ),
        AMBER,
      ),
      0.25,
    ),
    ...[1, -1].flatMap((y) => [1, -1].flatMap((z) => thrusters([1.42, y * 1.95, z * 1.62]))),
    // The tunnel on top, with the ring that Columbia docks to.
    tube('x', 0.46, 0.84, [2.6, 0, -0.1], SKIN),
    lathe(
      [
        [2.76, 0.42],
        [2.8, 0.47],
        [2.86, 0.45],
      ],
      PALE,
    ).translate(0, 0, -0.1),
    tube('x', 0.02, 0.76, [2.86, 0, -0.1], BLACK),
    // Radar that finds Columbia.
    beam([2.35, 0, 1.3], [2.72, 0, 1.36], 0.2, DARK),
    antenna(0.62, [0, 0, 0], PALE)
      .rotateY(Math.PI - 0.35)
      .translate(2.78, 0, 1.5),
    beam([2.78, 0, 1.45], [2.68, 0, 1.76], 0.04, SILVER),
    // The dish for the Earth on its arm.
    beam([2.2, 0.9, 0.4], [2.75, 1.42, 0.5], 0.09, SILVER),
    antenna(0.66, [0, 0, 0], WHITE).rotateY(-0.9).translate(2.86, 1.46, 0.44),
    // Whips for the radio to Columbia and to those who walk outside.
    beam([2.3, 0.85, -0.5], [2.95, 1.2, -0.6], 0.035, PALE),
    beam([2.3, -0.85, -0.7], [2.95, -1.2, -0.8], 0.035, PALE),
    beam([2.4, -0.5, 0.5], [3.1, -0.55, 0.55], 0.03, PALE),
    antenna(0.24, [0, 0, 0], PALE)
      .rotateY(Math.PI / 2)
      .translate(3.1, -0.55, 0.55),
  ];
}

export const landerBase = (state: BaseState = 'flying'): BufferGeometry[] =>
  // Several looks show Eagle.
  [copyOf(`eagle ${state}`, () => makeBase(state))];

/** @param at where it stands on the base */
export const landerCabin = (at: number): BufferGeometry[] => [
  copyOf('eagle cabin', makeCabin).translate(at, 0, 0),
];
