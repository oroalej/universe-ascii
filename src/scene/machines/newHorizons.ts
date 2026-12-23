import type { BufferGeometry } from 'three';
import {
  beam,
  both,
  box,
  build,
  crumpled,
  GOLD,
  lathe,
  sheet,
  SILVER,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import type { MachineGeometry } from '@/scene/machines/shapes.ts';

/**
 * New Horizons, in metres. The dish looks up along z, the instruments look ahead along x, and the power source sticks
 * out behind. Sizes: APL, C. Hersman, "New Horizons" (3.2 by 2.2 by 2.7 m); NASA Planetary Data System, "New Horizons
 * spacecraft overview" and G. Fountain and others, "The New Horizons Spacecraft" (a body 0.7 m thick, dishes of 2.1
 * and 0.3 m, the dust counter); Wikipedia, "GPHS-RTG" (114 by 42 cm). The rest is drawn after pictures of the craft.
 */

/** The power source is black. */
const BLACK: Triple = [0.2, 0.21, 0.24];
const EDGE: Triple = [0.42, 0.43, 0.48];
const DARK: Triple = [0.15, 0.15, 0.18];
const SHADE: Triple = [0.46, 0.48, 0.53];
const TITANIUM: Triple = [0.62, 0.63, 0.67];
/** The gold under the blankets, which shows between them. */
const SEAM: Triple = [0.5, 0.3, 0.09];
const FOIL: Triple = [0.98, 0.66, 0.22];
const AMBER: Triple = [0.86, 0.54, 0.16];
const RED: Triple = [0.8, 0.12, 0.14];
const NAVY: Triple = [0.14, 0.2, 0.55];

/** The lower and the upper side of the body. */
const [LOW, HIGH] = [-0.99, -0.312];
const MIDDLE = (LOW + HIGH) / 2;
/** Where the axis of the dish crosses the body. */
const AXIS = 0.54;

type Corner = readonly [x: number, y: number];

/** The left half of the body seen from above: a triangle with its corners cut off. */
const BACK: Corner = [-0.2, 0.25];
const WIDEST: Corner = [1, 1.325];
const CHEEK: Corner = [1.24, 1.325];
const FRONT: Corner = [1.36, 1.1];

/** Something round along x, stood up on the axis of the dish. */
const upright = (part: BufferGeometry): BufferGeometry =>
  part.rotateY(-Math.PI / 2).translate(AXIS, 0, 0);

/** Moves something from the origin, where y points outwards and x goes along, to a place on a wall of the body. */
function onWall(
  [from, to]: readonly [Corner, Corner],
  share: number,
  z: number,
  parts: BufferGeometry[],
): BufferGeometry[] {
  const [x, y] = [to[0] - from[0], to[1] - from[1]];
  return parts.map((part) =>
    part.rotateZ(Math.atan2(y, x)).translate(from[0] + x * share, from[1] + y * share, z),
  );
}

const flip = ([x, y]: Corner): Corner => [x, -y];

/** The slanted wall on one side. Its direction is chosen so that y points outwards. */
const flank = (side: 1 | -1): readonly [Corner, Corner] =>
  side > 0 ? [BACK, WIDEST] : [flip(WIDEST), flip(BACK)];

/** The short wall between the widest part and the front. */
const cheek = (side: 1 | -1): readonly [Corner, Corner] =>
  side > 0 ? [CHEEK, FRONT] : [flip(FRONT), flip(CHEEK)];

/** A blanket on a wall, whose corners lie unevenly so that its creases do too. */
function blanket(long: number, color: Triple): BufferGeometry {
  const [l, h] = [long / 2, 0.3];
  const outline = [
    [-0.2, -1],
    [-1, -1],
    [-1, 0.15],
    [-1, 1],
    [0.3, 1],
    [1, 1],
    [1, -0.35],
    [1, -1],
  ].map(([x, z]): Triple => [x * l, 0.02, z * h]);
  return sheet(outline, color);
}

/** Creases of gold foil. */
const crinkled = (part: BufferGeometry): BufferGeometry => crumpled(part, 0.15, 0.5, 0.26);

/** The box of the body, and blankets of crinkled gold on all its sides. */
function body(): BufferGeometry[] {
  const outline = [BACK, WIDEST, CHEEK, FRONT].flatMap((corner) => [corner, flip(corner)]);
  const walls = both((side) => [
    ...[0.17, 0.5, 0.83].flatMap((share, k) =>
      onWall(flank(side), side > 0 ? share : 1 - share, MIDDLE, [
        blanket(0.49, k === 1 ? FOIL : GOLD),
      ]),
    ),
    ...onWall(cheek(side), 0.5, MIDDLE, [blanket(0.2, FOIL)]),
    ...onWall(side > 0 ? [WIDEST, CHEEK] : [flip(CHEEK), flip(WIDEST)], 0.5, MIDDLE, [
      blanket(0.2, GOLD),
    ]),
    ...[0.123, 0.373].flatMap((share, k) =>
      onWall([FRONT, flip(FRONT)], side > 0 ? share : 1 - share, MIDDLE, [
        blanket(0.51, k ? FOIL : GOLD),
      ]),
    ),
  ]);
  // Above and below, with a seam along the middle and one across.
  const decks = both((side) =>
    [LOW - 0.012, HIGH + 0.012].flatMap((z) => {
      const deck = (corners: Corner[], color: Triple) =>
        sheet(
          corners.map(([x, y]): Triple => [x, y * side, z]),
          color,
        );
      return [
        deck(
          [
            [-0.17, 0.02],
            [-0.17, 0.23],
            [0.5, 0.82],
            [0.5, 0.02],
          ],
          AMBER,
        ),
        deck(
          [
            [0.54, 0.02],
            [0.54, 0.86],
            [1.01, 1.28],
            [1.23, 1.28],
            [1.33, 1.09],
            [1.33, 0.02],
          ],
          GOLD,
        ),
      ];
    }),
  );
  return [
    solid(
      outline.flatMap(([x, y]): Triple[] => [
        [x, y, LOW],
        [x, y, HIGH],
      ]),
      SEAM,
    ),
    ...[...walls, ...decks].map(crinkled),
  ];
}

/** The dish of 2.1 m, and above it a small one that carries the mirror of the large one on its back. */
function antennas(): BufferGeometry[] {
  const bowl = [0, 0.12, 0.3, 0.5, 0.7, 0.86, 1].map(
    (r) => [-0.17 + 0.35 * r * r, 1.05 * r] as const,
  );
  const inside = bowl.map(([z, r]) => [z + 0.016, r] as const).reverse();
  return [
    // A blanket closes the gap between the dish and the body.
    crumpled(
      lathe(
        [
          [HIGH, 0.72],
          [-0.17, 0.69],
          [-0.02, 0.72],
        ],
        FOIL,
        24,
      ),
      0.15,
    ),
    lathe(bowl, SHADE, 40),
    // A ring on its back that keeps it stiff.
    lathe(
      [
        [0.064, 0.86],
        [0.04, 0.905],
        [0.108, 0.94],
      ],
      SILVER,
      40,
    ),
    lathe(inside.slice(0, -2), WHITE, 40),
    // The part in the middle, which the small mirror hides, with the horn that sends and receives.
    lathe(inside.slice(-3), [0.76, 0.77, 0.8], 40),
    lathe(
      [
        [0.18, 1.05],
        [0.19, 1.062],
        [0.2, 1.045],
      ],
      SILVER,
      40,
    ),
    lathe(
      [
        [-0.17, 0.11],
        [-0.1, 0.07],
        [0.02, 0.055],
        [0.06, 0.075],
        [0.06, 0.05],
        [-0.02, 0.03],
      ],
      TITANIUM,
      16,
    ),
    // The mirror, which looks down, and the back of the small dish.
    lathe(
      [
        [0.58, 0],
        [0.6, 0.08],
        [0.64, 0.15],
        [0.67, 0.155],
        [0.69, 0.11],
        [0.75, 0.115],
        [0.83, 0.152],
      ],
      SILVER,
      24,
    ),
    lathe(
      [
        [0.83, 0.15],
        [0.79, 0.1],
        [0.77, 0.05],
        [0.765, 0],
      ],
      WHITE,
      24,
    ),
    // The smallest antenna, at the tip.
    lathe(
      [
        [0.765, 0.028],
        [0.9, 0.022],
        [0.92, 0.05],
        [0.97, 0.055],
        [1, 0.03],
        [1.08, 0.022],
        [1.1, 0],
      ],
      GOLD,
      14,
    ),
  ]
    .map(upright)
    .concat(
      [0, 2, 4].flatMap((k) => {
        const a = (k * Math.PI) / 3;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        const foot: Triple = [AXIS + 0.8 * x, 0.8 * y, 0.084];
        return [
          beam(foot, [AXIS + 0.13 * x, 0.13 * y, 0.68], 0.036, SILVER),
          box([0.08, 0.08, 0.03], foot, SHADE),
        ];
      }),
    );
}

/** The two ends of the power source. */
const [TAIL, NECK] = [-1.6, -0.46];

/** One of its eight fins. Each gets thinner towards its edge, which catches the light. */
const fin = (): BufferGeometry[] => [
  solid(
    [-1, 1].flatMap((side): Triple[] => [
      [TAIL + 0.09, side * 0.012, 0.1],
      [TAIL + 0.11, side * 0.006, 0.2],
      [NECK - 0.08, side * 0.006, 0.2],
      [NECK - 0.06, side * 0.012, 0.1],
    ]),
    BLACK,
  ),
  box([0.94, 0.02, 0.012], [(TAIL + NECK) / 2 + 0.015, 0, 0.204], EDGE),
  // A pipe that cooled it before the launch.
  beam([TAIL + 0.09, 0.045, 0.108], [NECK - 0.06, 0.045, 0.108], 0.014, SHADE),
];

/** The four corners of a square around the x axis. */
const square = (x: number, half: number): Triple[] =>
  [-half, half].flatMap((y) => [-half, half].map((z): Triple => [x, y, z]));

/** A plate with its corners cut off, which keeps the heat of the power source from the body. */
const heatShield = (at: number, half: number, color: Triple): BufferGeometry =>
  solid(
    [at, at + 0.012].flatMap((x) =>
      square(x, 1).flatMap(([, y, z]): Triple[] => [
        [x, y * (half - 0.05), z * (half - 0.1)],
        [x, y * (half - 0.15), z * half],
      ]),
    ),
    color,
  );

/** The power source: a black cylinder with fins, on a frame like a cut-off pyramid, far from the instruments. */
function powerSource(): BufferGeometry[] {
  const [small, wide] = [square(NECK + 0.02, 0.12), square(-0.25, 0.23)];
  return [
    lathe(
      [
        [TAIL + 0.01, 0],
        [TAIL + 0.015, 0.06],
        [TAIL + 0.04, 0.1],
        [TAIL + 0.05, 0.135],
        [TAIL + 0.075, 0.135],
        [TAIL + 0.08, 0.115],
        [NECK - 0.05, 0.115],
        [NECK - 0.045, 0.135],
        [NECK - 0.02, 0.135],
        [NECK - 0.015, 0.1],
        [NECK, 0.09],
      ],
      BLACK,
      24,
    ),
    ...[TAIL + 0.0625, NECK - 0.0325].map((x) => tube('x', 0.02, 0.284, [x, 0, 0], EDGE)),
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) =>
      fin().map((part) => part.rotateX(((k + 0.5) * Math.PI) / 4)),
    ),
    tube('x', 0.04, 0.07, [TAIL + 0.02, 0, 0], SILVER),
    solid([...small, ...wide], TITANIUM),
    ...small.map((corner, i) => beam(corner, wide[i], 0.03, SILVER)),
    heatShield(-0.245, 0.36, SILVER),
    heatShield(-0.27, 0.3, SHADE),
  ].map((part) => part.translate(0, 0, MIDDLE));
}

/** Where the blankets of the front end. */
const FACE = 1.385;

/** An eye that looks ahead: a ring around a dark hole. */
const eye = (x: number, y: number, z: number, wide: number, color: Triple): BufferGeometry[] => [
  lathe(
    [
      [-0.05, wide * 0.62],
      [0.02, wide * 0.62],
      [0.02, wide * 0.5],
      [-0.03, wide * 0.42],
    ],
    color,
    20,
  ).translate(x, y, z),
  tube('x', 0.01, wide * 0.9, [x, y, z], DARK),
];

/** The cameras and the instruments that look ahead. */
const instruments = (): BufferGeometry[] => [
  // Ralph, which takes the pictures in colour, on thin legs that keep the warmth away, with two plates for its cold.
  crumpled(box([0.16, 0.42, 0.34], [FACE + 0.1, 0.12, MIDDLE - 0.02], SILVER), 0.13, 0.35, 0.2),
  ...[-1, 1].flatMap((y) =>
    [-1, 1].map((z) =>
      beam(
        [FACE - 0.02, 0.12 + y * 0.24, MIDDLE - 0.02 + z * 0.2],
        [FACE + 0.06, 0.12 + y * 0.17, MIDDLE - 0.02 + z * 0.13],
        0.03,
        WHITE,
      ),
    ),
  ),
  ...eye(FACE + 0.195, 0.02, MIDDLE - 0.07, 0.13, WHITE),
  box([0.02, 0.15, 0.2], [FACE + 0.2, 0.23, MIDDLE + 0.02], WHITE),
  box([0.02, 0.1, 0.07], [FACE + 0.2, 0.02, MIDDLE + 0.08], SHADE),
  // Alice, which sees ultraviolet light, with its door ahead and a second hole at its upper side.
  box([0.14, 0.42, 0.15], [FACE + 0.09, 0.68, MIDDLE + 0.1], [0.8, 0.81, 0.85]),
  box([0.03, 0.09, 0.09], [FACE + 0.17, 0.56, MIDDLE + 0.1], DARK),
  box([0.02, 0.2, 0.08], [FACE + 0.165, 0.76, MIDDLE + 0.1], SHADE),
  tube('z', 0.04, 0.07, [FACE + 0.09, 0.82, MIDDLE + 0.19], DARK),
  // LORRI, the telescope inside the body, and its door, which swung open to the side.
  ...eye(FACE + 0.03, -0.42, MIDDLE - 0.02, 0.208, WHITE),
  tube('x', 0.02, 0.29, [FACE + 0.05, -0.76, MIDDLE - 0.02], SILVER),
  tube('x', 0.02, 0.2, [FACE + 0.065, -0.76, MIDDLE - 0.02], SHADE),
  box([0.08, 0.06, 0.12], [FACE + 0.02, -0.59, MIDDLE - 0.02], SHADE),
  // Two cameras that look for stars.
  ...onWall(cheek(-1), 0.35, MIDDLE, [
    ...[-0.15, 0.15].flatMap((z) => [
      box([0.17, 0.06, 0.2], [0, 0.04, z], SHADE),
      lathe(
        [
          [0.06, 0.045],
          [0.12, 0.045],
          [0.19, 0.06],
          [0.195, 0.05],
          [0.12, 0.03],
          [0.115, 0],
        ],
        WHITE,
        14,
      )
        .rotateZ(Math.PI / 2)
        .translate(0, 0, z),
    ]),
  ]),
];

/** The counters of particles on the two corners, which the dish leaves free. */
function counters(): BufferGeometry[] {
  // SWAP, for the solar wind: round, with a slit that looks almost everywhere.
  const swap = [
    lathe(
      [
        [0, 0.1],
        [0.06, 0.1],
        [0.08, 0.075],
        [0.13, 0.075],
      ],
      SILVER,
      18,
    ),
    lathe(
      [
        [0.13, 0.07],
        [0.17, 0.07],
      ],
      DARK,
      18,
    ),
    lathe(
      [
        [0.165, 0.06],
        [0.17, 0.115],
        [0.2, 0.115],
        [0.24, 0.07],
        [0.25, 0],
      ],
      WHITE,
      18,
    ),
  ].map((part) => part.rotateY(-Math.PI / 2).translate(1.13, -1.12, HIGH + 0.02));
  // PEPSSI, for faster ones: a box with a fan that looks through a slit.
  const [x, y, z] = [1.14, 1.12, HIGH + 0.1];
  return [
    ...swap,
    crumpled(box([0.22, 0.2, 0.16], [x, y, z], SILVER), 0.12, 0.3, 0.2),
    tube('z', 0.03, 0.22, [x + 0.09, y, z + 0.11], WHITE),
    tube('z', 0.04, 0.18, [x + 0.09, y, z + 0.14], DARK),
    tube('z', 0.03, 0.22, [x + 0.09, y, z + 0.17], WHITE),
  ];
}

/** Sixteen small thrusters, in pairs. */
const thrusters = (): BufferGeometry[] => {
  const nozzle = (x: number, z: number) =>
    lathe(
      [
        [0, 0.012],
        [0.04, 0.024],
        [0.09, 0.032],
      ],
      WHITE,
      10,
    )
      .rotateZ(Math.PI / 2)
      .translate(x, 0.06, z);
  const couple = () => [
    box([0.15, 0.07, 0.08], [0, 0.045, 0], SHADE),
    nozzle(-0.04, 0),
    nozzle(0.04, 0),
  ];
  return both((side) =>
    [MIDDLE - 0.24, MIDDLE + 0.24].flatMap((z) => [
      ...onWall(flank(side), side > 0 ? 0.1 : 0.9, z, couple()),
      ...onWall(flank(side), side > 0 ? 0.86 : 0.14, z, couple()),
    ]),
  );
};

/** The flag of the United States on one flank, and a white plate that shines off heat on the other. */
const markings = (): BufferGeometry[] => [
  ...onWall(flank(1), 0.5, MIDDLE + 0.02, [
    // The blue corner is towards the front.
    ...Array.from({ length: 7 }, (_, k) =>
      box([0.42, 0.012, 0.032], [0, 0.036, (k - 3) * 0.032], k % 2 ? WHITE : RED),
    ),
    box([0.17, 0.012, 0.128], [0.125, 0.048, 0.048], NAVY),
    ...[0.17, 0.125, 0.08].flatMap((x) =>
      [0.02, 0.075].map((z) => box([0.016, 0.01, 0.016], [x, 0.057, z], WHITE)),
    ),
  ]),
  ...onWall(flank(-1), 0.5, MIDDLE, [
    box([0.4, 0.02, 0.4], [0, 0.036, 0], WHITE),
    ...[-0.12, 0, 0.12].map((z) => box([0.4, 0.012, 0.014], [0, 0.05, z], SHADE)),
  ]),
];

/** The lower side: the ring that held it on its rocket, slats that let heat out, and the counter of dust. */
const lowerSide = (): BufferGeometry[] =>
  [
    lathe(
      [
        [-1.1, 0.44],
        [-1.1, 0.49],
        [-1.075, 0.49],
        [-1.065, 0.465],
        [LOW - 0.02, 0.465],
      ],
      WHITE,
      32,
    ),
    lathe(
      [
        [LOW - 0.02, 0.44],
        [-1.1, 0.44],
      ],
      SHADE,
      32,
    ),
    // The end of the round tank, and the antenna for the first days.
    lathe(
      [
        [-1.05, 0],
        [-1.045, 0.12],
        [-1.02, 0.22],
        [LOW - 0.02, 0.27],
      ],
      TITANIUM,
      20,
    ),
    lathe(
      [
        [-1.095, 0],
        [-1.09, 0.05],
        [-1.07, 0.055],
        [-1.04, 0.03],
      ],
      WHITE,
      12,
    ),
  ]
    .map(upright)
    .concat(
      both((side) => [
        box([0.34, 0.3, 0.02], [0.93, side * 0.8, LOW - 0.04], SHADE),
        ...[-0.13, -0.065, 0, 0.065, 0.13].map((x) =>
          box([0.04, 0.27, 0.02], [0.93 + x, side * 0.8, LOW - 0.055], x ? SILVER : WHITE),
        ),
      ]),
      // The dust counter of the students: twelve films that feel each grain.
      box([0.24, 0.6, 0.025], [1.2, 0, LOW - 0.045], SILVER),
      [-1, 1].flatMap((x) =>
        [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((y) =>
          box([0.1, 0.075, 0.012], [1.2 + x * 0.055, y * 0.095, LOW - 0.06], [0.45, 0.32, 0.6]),
        ),
      ),
    );

export const newHorizons = (): MachineGeometry =>
  build([
    ...body(),
    ...antennas(),
    ...powerSource(),
    ...instruments(),
    ...counters(),
    ...thrusters(),
    ...markings(),
    ...lowerSide(),
  ]);
