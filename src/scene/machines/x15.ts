import { BufferAttribute, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import {
  beam,
  both,
  box,
  build,
  lathe,
  sheet,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import {
  type MachineGeometry,
  type Paint,
  pair,
  painted,
  type Rib,
  wing,
} from '@/scene/machines/shapes.ts';

/**
 * The X-15A-2 as on its record flight of 3 October 1967, in metres: white all over, its two outer tanks dropped, and
 * a dummy ramjet below the tail. Sizes: NASA Dryden Flight Research Center, fact sheet FS-052 about the X-15, and
 * Wikipedia, "North American X-15" (15.2 m long and 0.71 m more for this one, span 6.7 to 6.8 m, height 3.96 m, wings
 * swept by 25 degrees). The rest is drawn after pictures of the aircraft, also the size of the ramjet and the signs.
 */

/** The white sealant over the pink layer that burns away, and what shows at its joints. */
const COAT: Triple = [0.8, 0.8, 0.82];
const COAT_SHADE: Triple = [0.7, 0.69, 0.71];
const JOINT: Triple = [0.47, 0.42, 0.44];
/** Bare metal, a nickel alloy that is nearly black. */
const INCONEL: Triple = [0.34, 0.34, 0.38];
const DARK: Triple = [0.17, 0.18, 0.21];
const STEEL: Triple = [0.55, 0.56, 0.6];
const GLASS: Triple = [0.13, 0.2, 0.32];
const BLACK: Triple = [0.12, 0.12, 0.14];
const YELLOW: Triple = [0.98, 0.78, 0.12];
const RED: Triple = [0.85, 0.15, 0.13];
const BLUE: Triple = [0.14, 0.24, 0.62];

const NOSE = 8;
/** Where the body ends, with the engine behind it. */
const TAIL = -7.42;
const NOZZLE = -8;

/** The outline of a round part at a place along x: how far around, in degrees from the left side over the top. */
type Surface = (x: number) => (turn: number) => Triple;

interface Shape {
  wide: (x: number) => number;
  high: (x: number) => number;
  middle: (x: number) => number;
  /** 2 for an ellipse, and more for a box with round corners. */
  square: number;
}

const surfaceOf =
  ({ wide, high, middle, square }: Shape): Surface =>
  (x) => {
    const [y, z, up] = [wide(x) / 2, high(x) / 2, middle(x)];
    const part = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square);
    return (turn) => {
      const a = (turn * Math.PI) / 180;
      return [x, part(Math.cos(a)) * y, up + part(Math.sin(a)) * z];
    };
  };

/**
 * A skin over a surface, from front to back, with one colour for each piece between two rows and two columns. It
 * writes its own lists, because these are the largest parts and they have to be quick.
 */
function shell(
  surface: Surface,
  rows: readonly number[],
  turns: readonly number[],
  paint: (x: number) => (turn: number) => Triple,
): BufferGeometry {
  const grid = rows.map((x) => turns.map(surface(x)));
  const [end, last] = [rows.length - 1, turns.length - 1];
  const round = turns[last] - turns[0] === 360;
  /** Away from the surface, from the places around this one. */
  const outwards = (i: number, j: number): Triple => {
    const [ahead, astern] = [grid[Math.max(0, i - 1)][j], grid[Math.min(end, i + 1)][j]];
    const from = grid[i][j > 0 ? j - 1 : round ? last - 1 : 0];
    const to = grid[i][j < last ? j + 1 : round ? 1 : last];
    const [ax, ay, az] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const [bx, by, bz] = [ahead[0] - astern[0], ahead[1] - astern[1], ahead[2] - astern[2]];
    const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const long = Math.sqrt(x * x + y * y + z * z);
    return [x / long, y / long, z / long];
  };
  const normals = grid.map((row, i) => row.map((_, j) => outwards(i, j)));
  const [position, normal, color] = [0, 1, 2].map(() => new Float32Array(18 * end * last));
  let count = 0;
  for (let i = 0; i < end; i++) {
    const colorAt = paint((rows[i] + rows[i + 1]) / 2);
    for (let j = 0; j < last; j++) {
      const here = colorAt((turns[j] + turns[j + 1]) / 2);
      for (const corner of [0, 2, 1, 1, 2, 3]) {
        const [row, column] = [i + (corner >> 1), j + (corner & 1)];
        const [place, away] = [grid[row][column], normals[row][column]];
        for (let k = 0; k < 3; k++, count++) {
          position[count] = place[k];
          normal[count] = away[k];
          color[count] = here[k];
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  return geometry;
}

/** Numbers in order, with a narrow piece around each joint. */
const withJoints = (plain: readonly number[], joints: readonly number[], width: number) => [
  ...plain,
  ...joints.flatMap((joint) => [joint - width / 2, joint + width / 2]),
];
const near = (value: number, joints: readonly number[], width: number) =>
  joints.some((joint) => Math.abs(value - joint) < width / 2);

/** How far a place is behind the tip of the nose. */
const behind = (x: number) => NOSE - x;
const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

const bodyRadius = wayThrough([
  [0.1, 0.085],
  [0.16, 0.1],
  [0.5, 0.178],
  [1, 0.278],
  [1.6, 0.383],
  [2.3, 0.485],
  [3.2, 0.585],
  [4.2, 0.66],
  [5.2, 0.7],
  [6, 0.71],
  [14.6, 0.71],
  [15.42, 0.68],
]);
/** The nose hangs a little. */
const bodyMiddle = wayThrough([
  [0, -0.09],
  [1.5, -0.075],
  [5.5, 0],
  [15.42, 0],
]);
const body = surfaceOf({
  wide: (x) => 2 * bodyRadius(behind(x)),
  high: (x) => 2 * bodyRadius(behind(x)),
  middle: (x) => bodyMiddle(behind(x)),
  square: 2,
});

/** Joints of the body, behind the nose: its tip, the cabin, the tanks, the piece that makes it longer, the engine. */
const RINGS = [0.62, 1.42, 2.42, 4.86, 5.9, 7.25, 7.96, 9.5, 11.2, 12.5, 13.7, 14.7];
const RING = 0.035;
/** Joints along the body. */
const LINES = [62, 118, 242, 298];
const LINE = 2.6;

const rising = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b);

/** Rows of a skin at some places behind the nose, with narrow ones at the joints. */
const rowsOf = (plain: readonly number[], joints: readonly number[]) =>
  rising(withJoints(plain, joints, RING)).map((d) => NOSE - d);

const fuselage = (): BufferGeometry[] => [
  shell(
    body,
    rowsOf(
      [
        ...[0.1, 0.16, 0.3, 0.45, 0.85, 1.1, 1.75, 2.1, 2.8, 3.2, 3.7, 4.2, 5.4, 6.5, 8.7, 10.4],
        ...[14.2, 15.1, NOSE - TAIL],
      ],
      RINGS,
    ),
    rising(withJoints(steps(0, 360, 24), LINES, LINE)),
    (x) => {
      const d = behind(x);
      if (d < 0.16 || d > 15.1) return () => INCONEL;
      if (near(d, RINGS, RING)) return () => JOINT;
      return (turn) => (d > 1.42 && near(turn, LINES, LINE) ? JOINT : COAT);
    },
  ),
  // The ball at the tip turns into the wind and feels where it comes from.
  lathe(
    [
      [NOSE - 0.14, 0.09],
      [NOSE - 0.1, 0.086],
      [NOSE - 0.05, 0.075],
      [NOSE - 0.02, 0.05],
      [NOSE, 0],
    ],
    STEEL,
    16,
  ).translate(0, 0, bodyMiddle(0)),
  // The flat end of the body, with the ends of a few pipes.
  tube('x', 0.02, 1.35, [TAIL - 0.005, 0, 0], DARK),
  ...[20, 65, 115, 160, 205, 335].map((turn) => {
    const a = (turn * Math.PI) / 180;
    return tube('x', 0.16, 0.09, [TAIL - 0.05, 0.6 * Math.cos(a), 0.6 * Math.sin(a)], STEEL);
  }),
];

/** Fairings along both sides, with the pipes and cables that find no room beside the tanks. */
const fairingWide = wayThrough([
  [3.9, 0.5],
  [4.15, 0.72],
  [4.6, 0.87],
  [5.4, 1],
  [6.6, 1.085],
  [7.6, 1.12],
  [15.3, 1.12],
]);
const fairingHigh = wayThrough([
  [3.9, 0.08],
  [4.15, 0.19],
  [4.8, 0.26],
  [6, 0.29],
  [9, 0.31],
  [12.4, 0.33],
  [13.4, 0.38],
  [15.3, 0.38],
]);
const fairing = surfaceOf({
  wide: (x) => 2 * fairingWide(behind(x)),
  high: (x) => 2 * fairingHigh(behind(x)),
  middle: () => -0.02,
  square: 3.6,
});
const FAIRING_END = NOSE - 15.3;
const FAIRING_RINGS = [5.9, 7.25, 8.6, 10.1, 11.6, 12.9, 14.1];
const FAIRING_TURNS = [-76, -66, -55, -45, -35, -24, -12, -3, 3, 12, 24, 35, 45, 55, 66, 76];

const fairings = (): BufferGeometry[] =>
  both((side) => {
    const turns = side > 0 ? FAIRING_TURNS : FAIRING_TURNS.map((turn) => 180 + turn);
    return [
      shell(
        fairing,
        rowsOf([3.9, 4, 4.15, 4.35, 4.6, 5, 5.4, 6.5, 13.4, 15.3], FAIRING_RINGS),
        turns,
        (x) => {
          const color = near(behind(x), FAIRING_RINGS, RING) ? JOINT : COAT;
          return () => color;
        },
      ),
      sheet(turns.map(fairing(FAIRING_END)).reverse(), DARK),
    ];
  });

/** The hood over the pilot, with a sharp window that ends in a low back. */
const hoodTop = wayThrough([
  [2.45, 0.4],
  [2.6, 0.47],
  [3.25, 0.785],
  [3.7, 0.835],
  [4.4, 0.83],
  [5.2, 0.775],
  [6.4, 0.69],
]);
const hoodWide = wayThrough([
  [2.45, 0.1],
  [2.8, 0.3],
  [3.3, 0.4],
  [3.9, 0.44],
  [5, 0.38],
  [6.4, 0.2],
]);
const HOOD_MIDDLE = 0.33;
const hood = surfaceOf({
  wide: (x) => 2 * hoodWide(behind(x)),
  high: (x) => 2 * (hoodTop(behind(x)) - HOOD_MIDDLE),
  middle: () => HOOD_MIDDLE,
  square: 2.3,
});

const hoodPaint = (x: number) => {
  const d = behind(x);
  return (turn: number): Triple => {
    const aside = Math.abs(turn - 90);
    if (d > 2.74 && d < 3.22 && aside > 9 && aside < 60) return GLASS;
    if (d > 2.68 && d < 3.28 && aside > 5 && aside < 66) return DARK;
    // The hood opens here, and behind it is a lid over an instrument that looks at the stars.
    if (near(d, [4.52, 5.62], RING)) return JOINT;
    if (d < 4.52 && aside > 72 && aside < 75) return JOINT;
    return d > 4.52 && d < 5.62 && aside > 36 && aside < 40 ? JOINT : COAT;
  };
};

const cockpit = (): BufferGeometry[] => [
  shell(
    hood,
    rowsOf([2.45, 2.6, 2.68, 2.74, 2.98, 3.22, 3.28, 3.5, 3.9, 4.2, 5, 5.3, 6, 6.4], [4.52, 5.62]),
    [
      0, 15, 18, 24, 30, 40, 50, 54, 68, 81, 85, 95, 99, 112, 126, 130, 140, 150, 156, 162, 165,
      180,
    ],
    hoodPaint,
  ),
  // The lid of the left window, drawn open. It kept the glass clean while the coat burned.
  solid(
    [
      [NOSE - 3.27, 0.06, 0.8],
      [NOSE - 3.27, 0.3, 0.68],
      [NOSE - 3.42, 0.07, 0.84],
      [NOSE - 3.42, 0.33, 0.7],
      [NOSE - 3.27, 0.06, 0.835],
      [NOSE - 3.27, 0.3, 0.72],
      [NOSE - 3.42, 0.07, 0.855],
      [NOSE - 3.42, 0.33, 0.735],
    ],
    STEEL,
  ),
  // A tube in the wind ahead of the window.
  beam([NOSE - 2.05, 0, 0.36], [NOSE - 1.98, 0, 0.52], 0.035, STEEL),
  beam([NOSE - 2.03, 0, 0.52], [NOSE - 1.72, 0, 0.52], 0.03, STEEL),
];

/** Half a wing, or a tail: it is built flat, reaches out along y, and is then turned to where it belongs. */
interface Half {
  root: Rib;
  tip: Rib;
  /** Where it is thickest, and how thick its back edge is, as in `wing`. */
  thickest: number;
  back: number;
}

/** A place on a wing: how far out, and how far behind its front edge as a share. */
type OnHalf = readonly [y: number, share: number];

const between = (a: number, b: number, t: number) => a + (b - a) * t;

function onHalf({ root, tip, thickest, back }: Half, [y, share]: OnHalf, up: 1 | -1): Triple {
  const t = (y - root.at[1]) / (tip.at[1] - root.at[1]);
  const [chord, thick] = [between(root.chord, tip.chord, t), between(root.thick, tip.thick, t)];
  const swell =
    share <= thickest ? share / thickest : 1 - ((share - thickest) / (1 - thickest)) * (1 - back);
  return [
    between(root.at[0], tip.at[0], t) - share * chord,
    y,
    root.at[2] + up * ((thick / 2) * swell + 0.012),
  ];
}

type Stretch = readonly [from: OnHalf, to: OnHalf];

/** Two pieces for a joint that goes over the thickest place. */
const overCrest =
  (thickest: number) =>
  ([from, to]: Stretch): Stretch[] => {
    if (from[1] >= thickest || to[1] <= thickest) return [[from, to]];
    const crest: OnHalf = [
      between(from[0], to[0], (thickest - from[1]) / (to[1] - from[1])),
      thickest,
    ];
    return [
      [from, crest],
      [crest, to],
    ];
  };

/** A wing with joints painted on both sides of it. Between its ends it can have more ribs, for bands of colour. */
function half(
  shape: Half,
  bands: readonly number[],
  paint: Paint,
  joints: readonly Stretch[],
): BufferGeometry[] {
  const { root, tip, thickest, back } = shape;
  const ribs = [0, ...bands.map((y) => (y - root.at[1]) / (tip.at[1] - root.at[1])), 1].map(
    (t): Rib => ({
      at: [between(root.at[0], tip.at[0], t), between(root.at[1], tip.at[1], t), root.at[2]],
      chord: between(root.chord, tip.chord, t),
      thick: between(root.thick, tip.thick, t),
    }),
  );
  return [
    wing(ribs, paint, { thickest, back }),
    ...joints.flatMap(overCrest(thickest)).flatMap(([from, to]) =>
      ([1, -1] as const).map((up) => {
        const [a, b] = [onHalf(shape, from, up), onHalf(shape, to, up)];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const long = Math.hypot(dx, dy);
        const [sx, sy] = [(-dy / long) * 0.017, (dx / long) * 0.017];
        const corners: Triple[] = [
          [a[0] + sx, a[1] + sy, a[2]],
          [a[0] - sx, a[1] - sy, a[2]],
          [b[0] - sx, b[1] - sy, b[2]],
          [b[0] + sx, b[1] + sy, b[2]],
        ];
        return sheet(up === 1 ? corners : corners.reverse(), JOINT);
      }),
    ),
  ];
}

/** White, and a little darker along the front edge, where the coat is thicker. */
const coatOf =
  ({ root, tip }: Half): Paint =>
  (x, y) => {
    const t = (y - root.at[1]) / (tip.at[1] - root.at[1]);
    const back = between(root.at[0], tip.at[0], t) - x;
    return back < 0.08 * between(root.chord, tip.chord, t) ? COAT_SHADE : COAT;
  };

/** Swept by 25 degrees along a quarter of its depth: the front edge goes back, and the back edge forward. */
const WING: Half = {
  root: { at: [0.13, 1.06, 0], chord: 3.41, thick: 0.17 },
  tip: { at: [-1.6, 3.375, 0], chord: 0.94, thick: 0.05 },
  thickest: 0.4,
  back: 0.3,
};

const wings = (): BufferGeometry[] =>
  half(WING, [1.4, 2.25, 2.9], coatOf(WING), [
    // The flap, and joints of the skin.
    [
      [1.15, 0.78],
      [2.25, 0.78],
    ],
    [
      [2.25, 0.78],
      [2.25, 0.99],
    ],
    [
      [1.15, 0.2],
      [3.3, 0.2],
    ],
    [
      [2.9, 0.2],
      [2.9, 0.98],
    ],
    [
      [1.75, 0.2],
      [1.75, 0.78],
    ],
  ]).flatMap(pair);

/** Each half of the level tail turns as a whole, and droops by 15 degrees. */
const LEVEL_TAIL: Half = {
  root: { at: [-4.94, 1.12, 0], chord: 2.12, thick: 0.14 },
  tip: { at: [-7, 2.82, 0], chord: 0.64, thick: 0.045 },
  thickest: 0.4,
  back: 0.3,
};

const levelTail = (): BufferGeometry[] => [
  ...half(LEVEL_TAIL, [1.9, 2.4], coatOf(LEVEL_TAIL), [
    [
      [1.15, 0.2],
      [2.75, 0.2],
    ],
    [
      [1.7, 0.2],
      [1.7, 0.98],
    ],
    [
      [2.3, 0.2],
      [2.3, 0.98],
    ],
  ])
    .map((part) =>
      part
        .translate(0, -1.12, 0)
        .rotateX((-15 * Math.PI) / 180)
        .translate(0, 1.145, -0.03),
    )
    .flatMap(pair),
  ...both((side) => [tube('y', 0.1, 0.3, [-6.05, side * 1.1, -0.03], STEEL)]),
];

/** The upright tails are wedges of 10 degrees, which end in a wide flat back. */
const WEDGE = { thickest: 0.6, back: 1 / 0.6 };
const FIN_BACK = -7.35;
const finRib = (z: number): Rib => {
  const front = -4.24 - (Math.abs(z) - 0.71) * Math.tan(Math.PI / 6);
  const chord = front - FIN_BACK;
  return { at: [front, z, 0], chord, thick: 0.6 * 0.175 * chord };
};
const fin = (low: number, high: number): Half => ({
  root: finRib(low),
  tip: finRib(high),
  ...WEDGE,
});
/** The upper tail: a fixed foot with brakes, and above it a part that turns as the rudder. */
const FOOT = fin(0.6, 1.18);
const RUDDER = fin(1.21, 2.11);
const BAND = [1.5, 1.53, 1.83, 1.86] as const;

/** The dark flat back of a wedge. */
const finBack = (low: number, high: number): BufferGeometry => {
  const [a, b] = [low, high].map((z) => (0.175 / 2) * finRib(z).chord - 0.02);
  const x = FIN_BACK - 0.012;
  return sheet(
    [
      [x, a, low + 0.02],
      [x, b, high - 0.02],
      [x, -b, high - 0.02],
      [x, -a, low + 0.02],
    ],
    DARK,
  );
};

const upright = (parts: BufferGeometry[]) => parts.map((part) => part.rotateX(Math.PI / 2));

/** Doors that swing out into the wind to slow it down. */
const brakes = (low: number, high: number): Stretch[] => [
  [
    [low, 0.52],
    [high, 0.52],
  ],
  [
    [low, 0.52],
    [low, 0.99],
  ],
  [
    [high, 0.52],
    [high, 0.99],
  ],
];

const uprightTail = (): BufferGeometry[] => [
  ...upright([
    ...half(FOOT, [], COAT, brakes(0.8, 1.12)),
    ...half(
      RUDDER,
      BAND,
      (_, z) => {
        if (z < BAND[0] || z > BAND[3]) return COAT;
        return z > BAND[1] && z < BAND[2] ? YELLOW : BLACK;
      },
      [],
    ),
  ]),
  tube('z', 0.08, 0.22, [-6.3, 0, 1.195], STEEL),
  finBack(0.72, 1.18),
  finBack(1.21, 2.11),
];

const RAMJET = -1.545;
/** The short lower tail, and the dummy of a ramjet that hangs from it. */
const lowerTail = (): BufferGeometry[] => [
  ...upright(half(fin(0.6, 1.02), [], COAT, brakes(0.76, 0.97))).map((part) =>
    part.scale(1, -1, -1),
  ),
  finBack(0.72, 1.02).scale(1, -1, -1),
  // What holds it.
  solid(
    [-1, 1].flatMap((side): Triple[] => [
      [-4.9, 0, -1],
      [-5.25, side * 0.09, -1],
      [-6.8, side * 0.09, -1],
      [-5.2, 0, -1.3],
      [-5.5, side * 0.07, -1.3],
      [-6.6, side * 0.07, -1.3],
    ]),
    COAT_SHADE,
  ),
  ...[
    lathe(
      [
        [-6.95, 0.235],
        [-6.75, 0.27],
        [-6.3, 0.3],
        [-5.8, 0.305],
        [-5.5, 0.298],
        [-5.42, 0.282],
      ],
      COAT,
    ),
    lathe(
      [
        [-5.42, 0.282],
        [-5.6, 0.25],
      ],
      DARK,
    ),
    tube('x', 0.02, 0.52, [-5.6, 0, 0], DARK),
    // The cone in its mouth.
    lathe(
      [
        [-5.6, 0.205],
        [-5.42, 0.205],
        [-5.3, 0.185],
        [-4.72, 0],
      ],
      STEEL,
    ),
    ...[-5.95, -6.55].map((x) => tube('x', 0.03, 0.632, [x, 0, 0], JOINT)),
    tube('x', 0.02, 0.46, [-6.92, 0, 0], DARK),
    lathe(
      [
        [-7.12, 0],
        [-6.92, 0.13],
      ],
      STEEL,
    ),
  ].map((part) => part.translate(0, 0, RAMJET)),
];

/** The round nozzle of the one large engine. */
const engine = (): BufferGeometry[] => [
  lathe(
    [
      [NOZZLE, 0.5],
      [-7.85, 0.484],
      [-7.6, 0.44],
      [-7.4, 0.39],
    ],
    INCONEL,
    28,
  ),
  lathe(
    [
      [-7.2, 0],
      [-7.22, 0.13],
      [-7.4, 0.25],
      [-7.6, 0.35],
      [-7.8, 0.42],
      [NOZZLE + 0.01, 0.468],
      [NOZZLE, 0.5],
    ],
    [0.42, 0.33, 0.29],
    28,
  ),
  // Hoops around it.
  ...[
    [-7.92, 0.51],
    [-7.68, 0.473],
  ].map(([x, radius]) =>
    lathe(
      [
        [x - 0.02, radius - 0.03],
        [x - 0.016, radius],
        [x + 0.016, radius],
        [x + 0.02, radius - 0.03],
      ],
      STEEL,
      28,
    ),
  ),
];

/** The steel skids for the landing, which lie against the lower sides until then. */
const skids = (): BufferGeometry[] =>
  [
    beam([-6.7, 0.86, -0.4], [-5, 0.84, -0.38], 0.12, STEEL),
    solid(
      [0.75, 0.93].flatMap((y): Triple[] => [
        [-4.5, y, -0.33],
        [-4.72, y, -0.45],
        [-6.4, y, -0.48],
        [-6.5, y, -0.43],
      ]),
      INCONEL,
    ),
    box([0.14, 0.26, 0.12], [-6.72, 0.86, -0.4], INCONEL),
  ].flatMap(pair);

/** A place on a painted sign, in metres: to the right and up, for somebody who looks at it. */
type OnSign = readonly [right: number, up: number];
/** Where that is on the aircraft, some centimetres above its skin. */
type Wall = (place: OnSign, lift?: number) => Triple;

const LIFT = 0.02;

/** A sign on the round body, around a place behind the nose and some degrees up from the side. */
const onBody =
  (side: 1 | -1, middle: number, turn: number): Wall =>
  ([right, up], lift = LIFT) => {
    const d = middle + side * right;
    const radius = bodyRadius(d) + lift;
    const a = (turn * Math.PI) / 180 + up / radius;
    return [NOSE - d, side * radius * Math.cos(a), bodyMiddle(d) + radius * Math.sin(a)];
  };

const onFairing =
  (side: 1 | -1, middle: number): Wall =>
  ([right, up], lift = LIFT) => {
    const d = middle + side * right;
    const square = 3.6;
    const y = (1 - Math.abs(up / fairingHigh(d)) ** square) ** (1 / square) * fairingWide(d);
    return [NOSE - d, side * (y + lift), up - 0.02];
  };

const onFin =
  (side: 1 | -1, middle: number, height: number): Wall =>
  ([right, up], lift = LIFT) => {
    const [x, z] = [middle - side * right, height + up];
    return [x, side * ((finRib(z).at[0] - x) * 0.0875 + lift), z];
  };

/** A flat shape on a sign, from corners that go around it to the left. */
const patch = (wall: Wall, corners: readonly OnSign[], color: Triple, lift = LIFT) =>
  sheet(
    corners.map((corner) => wall(corner, lift)),
    color,
  );

const block = (wall: Wall, [x0, x1]: OnSign, [y0, y1]: OnSign, color: Triple, lift = LIFT) =>
  patch(
    wall,
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    color,
    lift,
  );

/** The corners of a line, a little longer than it has to be to fill the corner with the next one. */
function stroke(wall: Wall, from: OnSign, to: OnSign, width: number): Triple[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const share = width / 2 / Math.hypot(dx, dy);
  const [ax, ay] = [dx * share, dy * share];
  const corners: OnSign[] = [
    [from[0] - ax + ay, from[1] - ay - ax],
    [to[0] + ax + ay, to[1] + ay - ax],
    [to[0] + ax - ay, to[1] + ay + ax],
    [from[0] - ax - ay, from[1] - ay + ax],
  ];
  return corners.map((corner) => wall(corner));
}

/** Lines in one colour, as one mesh. */
const strokes = (lines: readonly Triple[][], color: Triple): BufferGeometry =>
  painted(
    lines.flat(),
    lines.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => 4 * i + corner)),
    color,
  );

const circle = (radius: number, corners: number): OnSign[] =>
  steps(0, 2 * Math.PI, corners).map((a) => [radius * Math.cos(a), radius * Math.sin(a)]);

/** Lines of the letters, on a grid of three places to the right and three up. */
const LETTERS: Record<string, readonly string[]> = {
  A: ['00 02 22 20', '01 21'],
  C: ['22 02 00 20'],
  E: ['22 02 00 20', '01 21'],
  F: ['00 02 22', '01 21'],
  I: ['10 12'],
  N: ['00 02 20 22'],
  O: ['00 02 22 20 00'],
  R: ['00 02 22 21 01', '11 20'],
  S: ['00 20 21 01 02 22'],
  U: ['02 00 20 22'],
  '1': ['10 12'],
  '6': ['22 02 00 20 21 01'],
  '7': ['02 22 10'],
};

/** Words in letters of some height, around the middle of a sign. */
function words(wall: Wall, text: string, high: number, color: Triple): BufferGeometry {
  const [wide, next] = [high * 0.55, high * 0.86];
  const start = -((text.length - 1) * next + wide) / 2;
  const lines = [...text].flatMap((letter, i) =>
    (LETTERS[letter] ?? []).flatMap((line) => {
      const places = line
        .split(' ')
        .map(([right, up]): OnSign => [
          start + i * next + (Number(right) / 2) * wide,
          (Number(up) / 2 - 0.5) * high,
        ]);
      return places.slice(1).map((to, k) => stroke(wall, places[k], to, high * 0.15));
    }),
  );
  return strokes(lines, color);
}

/** The star between two bars. */
function insignia(wall: Wall, radius: number): BufferGeometry[] {
  const star = steps(0, 10, 10).map((k): OnSign => {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    const r = radius * (k % 2 ? 0.36 : 0.94);
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const [edge, bar] = [radius * 0.13, radius * 0.27];
  return [
    patch(wall, circle(radius, 20), BLUE),
    patch(wall, [[0, 0], ...star], WHITE, LIFT + 0.015),
    ...[1, -1].flatMap((way) => {
      const ends = (from: number, to: number): OnSign => (way > 0 ? [from, to] : [-to, -from]);
      return [
        block(wall, ends(radius * 0.9, 2 * radius + edge), [-bar - edge, bar + edge], BLUE),
        block(wall, ends(radius * 1.02, 2 * radius), [-bar, bar], WHITE, LIFT + 0.015),
        block(wall, ends(radius * 1.02, 2 * radius), [-bar / 3, bar / 3], RED, LIFT + 0.03),
      ];
    }),
  ];
}

const NOSE_DOOR = onBody(1, 3.05, -90);

const markings = (): BufferGeometry[] => [
  ...both((side) => [
    words(onBody(side, 2.9, 2), 'US AIR FORCE', 0.19, BLACK),
    ...insignia(onFairing(side, 6.58), 0.17),
    words(onFin(side, -6.35, 1.68), 'NASA', 0.18, BLACK),
    words(onFin(side, -6.2, 1.35), '66671', 0.13, BLACK),
    // A warning about the seat, which has a rocket of its own.
    patch(
      onBody(side, 4.4, 38),
      [
        [0, -0.09],
        [0.1, 0.08],
        [-0.1, 0.08],
      ],
      RED,
    ),
  ]),
  // Small jets that turn the nose where there is hardly any air.
  ...both((side) =>
    [
      [0.98, 72],
      [0.98, -72],
      [1.2, 10],
      [1.2, -10],
    ].map(([d, turn]) => patch(onBody(side, d, turn), circle(0.035, 10), DARK)),
  ),
  // The door of the nose wheel.
  strokes(
    [
      stroke(NOSE_DOOR, [-0.55, -0.16], [0.55, -0.16], 0.03),
      stroke(NOSE_DOOR, [-0.55, 0.16], [0.55, 0.16], 0.03),
      // In two pieces, to follow the round belly.
      ...[-0.55, 0.55].flatMap((right) => [
        stroke(NOSE_DOOR, [right, -0.16], [right, 0], 0.03),
        stroke(NOSE_DOOR, [right, 0], [right, 0.16], 0.03),
      ]),
    ],
    JOINT,
  ),
];

/** Hot gas, round along x, with a light for each place on the way. */
function flame(
  profile: readonly (readonly [x: number, radius: number])[],
  light: (x: number) => Triple,
): BufferGeometry {
  const geometry = lathe(profile, WHITE, 10);
  const [place, color] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
  for (let i = 0; i < place.count; i++) color.setXYZ(i, ...light(place.getX(i)));
  return geometry;
}

/** From one bright place in the flame to the next. */
const DIAMOND = 1.25;

/** Slim, and it swells and narrows with the pressure, twice for each bright place. */
function plume(radius: number, count: number, color: Triple): BufferGeometry {
  const from = NOZZLE + 0.02;
  const long = (count * DIAMOND) / 2;
  return flame(
    steps(count, 0, count).map((k) => {
      const swell = 1 + (k % 2 ? 0.08 : -0.04);
      return [from - (k * DIAMOND) / 2, radius * swell * (1 - (k / count) ** 1.8) + 0.01] as const;
    }),
    (x) => {
      const left = Math.max(0, 1 - (from - x) / long);
      return [color[0] * left, color[1] * left ** 1.4, color[2] * left ** 1.8];
    },
  );
}

/** A bright place in the flame, pointed at both ends. */
function diamond(k: number, long: number, radius: number, light: number): BufferGeometry {
  const x = NOZZLE - 0.85 - k * DIAMOND;
  const strength = 1 - k / 9;
  return flame(
    [
      [x - long, 0.01],
      [x, radius * strength],
      [x + long, 0.01],
    ],
    (at) => {
      const bright = Math.abs(at - x) < 0.01 ? light * strength : 0;
      return [bright, bright * 0.8, bright * 0.55];
    },
  );
}

const glow = (): BufferGeometry[] => [
  plume(0.48, 18, [0.022, 0.007, 0.006]),
  plume(0.4, 16, [0.028, 0.009, 0.005]),
  plume(0.3, 14, [0.045, 0.018, 0.008]),
  plume(0.17, 10, [0.08, 0.045, 0.022]),
  ...steps(0, 7, 7).flatMap((k) => [diamond(k, 0.52, 0.3, 0.2), diamond(k, 0.3, 0.17, 0.5)]),
];

export const x15 = (): MachineGeometry => ({
  ...build([
    ...fuselage(),
    ...fairings(),
    ...cockpit(),
    ...wings(),
    ...levelTail(),
    ...uprightTail(),
    ...lowerTail(),
    ...engine(),
    ...skids(),
    ...markings(),
  ]),
  glow: mergeGeometries(glow()),
});
