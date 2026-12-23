import { type BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import {
  type MachineGeometry,
  oval,
  pair,
  painted,
  type Paint,
  type Section,
  skin,
  wing,
} from '@/scene/machines/shapes.ts';
import { beam, both, box, build, lathe, sheet, tube, type Triple } from '@/scene/parts/craft.ts';

/**
 * ThrustSSC, the first car faster than sound, in metres. x is the way ahead. Sizes: ASME, booklet on the engineering
 * landmark "ThrustSSC"; University of Edinburgh, "ThrustSSC"; Transport Museum Coventry, "ThrustSSC"; Design News,
 * "Speed duel in the desert"; Motor Sport, July 1994, "Outrunning". They give 16.5 m of length, 3.7 m of width, 28 ft
 * between the axles, wheels of 34 inches, 9.75 ft between the front wheels and 1 ft between the rear ones, a body of
 * 26 inches behind the engines, and engine housings of a little over 20 ft. None of them tells how high it is: 2.15 m,
 * and all the rest, is drawn after pictures of the car.
 */

const LENGTH = 16.5;
const HEIGHT = 2.15;

/** The black paint, a little lighter than it is so that it does not vanish in the night. */
const BLACK: Triple = [0.17, 0.18, 0.21];
const SOOT: Triple = [0.1, 0.1, 0.12];
const SEAM: Triple = [0.4, 0.42, 0.48];
const EDGE: Triple = [0.52, 0.54, 0.6];
const WHITE: Triple = [0.92, 0.92, 0.95];
const ALUMINIUM: Triple = [0.78, 0.8, 0.85];
const TITANIUM: Triple = [0.6, 0.58, 0.57];
const GLASS: Triple = [0.42, 0.62, 0.8];

/** Middle of an engine: to the side, and above the ground. */
const ENGINE_Y = 1.15;
const ENGINE_Z = 1.02;
const LIP_X = 3.9;
const NOZZLE_X = -2.85;
const WHEEL = 0.86;
const FRONT_WHEEL: Triple = [1.93, 2.97 / 2, WHEEL / 2];
/** The two rear wheels stand one behind the other, and almost in line. */
const REAR_WHEELS: readonly Triple[] = [
  [-6.15, 0.15, WHEEL / 2],
  [-7.05, -0.15, WHEEL / 2],
];

/** Places along a hull at even steps, and close to both sides of each seam. */
function places(from: number, to: number, steps: number, seams: readonly number[]): number[] {
  const even = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  const clear = even.filter((x) => seams.every((seam) => Math.abs(x - seam) > 0.04));
  return [...clear, ...seams.flatMap((seam) => [seam - 0.016, seam + 0.016])];
}

const isSeam = (value: number, seams: readonly number[], half: number) =>
  seams.some((seam) => Math.abs(value - seam) < half);

/** Angles around a hull, from the left over the top, with a narrow strip at each seam. */
function angles(count: number, seams: readonly number[]): number[] {
  const even = Array.from({ length: count }, (_, i) => (2 * Math.PI * i) / count);
  const clear = even.filter((angle) => seams.every((seam) => Math.abs(angle - seam) > 0.05));
  return [...clear, ...seams.flatMap((seam) => [seam - 0.018, seam + 0.018])].sort((a, b) => a - b);
}

interface Frame {
  y: number;
  z: number;
  /** Half the width, and how far it goes up and down from its middle. */
  wide: number;
  up: number;
  down: number;
  /** 2 for round, more for flat sides with round corners: above and below the middle. */
  squareUp: number;
  squareDown: number;
}

const outline = (frame: Frame, around: readonly number[]): Section['outline'] =>
  around.map((angle) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const power = 2 / (sin > 0 ? frame.squareUp : frame.squareDown);
    return [
      frame.y + Math.sign(cos) * Math.abs(cos) ** power * frame.wide,
      frame.z + Math.sign(sin) * Math.abs(sin) ** power * (sin > 0 ? frame.up : frame.down),
    ];
  });

/** The angle of the outline at a place on it, folded into the quarter from the side, at 0, to the top or bottom. */
function angleOn(frame: Frame, y: number, z: number): number {
  const above = z > frame.z;
  const half = (above ? frame.squareUp : frame.squareDown) / 2;
  const high = Math.abs(z - frame.z) / (above ? frame.up : frame.down);
  return Math.atan2(high ** half, (Math.abs(y - frame.y) / frame.wide) ** half);
}

/** How far a hull reaches to the side of its middle at a height. */
function sideOf(frame: Frame, z: number): number {
  const above = z > frame.z;
  const square = above ? frame.squareUp : frame.squareDown;
  const high = Math.abs(z - frame.z) / (above ? frame.up : frame.down);
  return frame.wide * (1 - high ** square) ** (1 / square);
}

const BODY_SEAMS = [6.9, 5.6, 4.45, 0.9, -1.2, -2.9, -4.1, -5.3, -7.6];
const bodyWide = wayThrough([
  [-8.1, 0.2],
  [-7.4, 0.3],
  [-6.4, 0.33],
  [-2.9, 0.33],
  [-1, 0.42],
  [2, 0.5],
  [4, 0.46],
  [5.4, 0.35],
  [6.8, 0.2],
  [7.8, 0.075],
  [8.05, 0.03],
]);
const bodyTop = wayThrough([
  [-8.1, 1.02],
  [-7, 1.16],
  [-5, 1.24],
  [-2.5, 1.32],
  [1, 1.44],
  [3, 1.3],
  [4, 1.18],
  [5.4, 1.02],
  [6.8, 0.84],
  [7.8, 0.695],
  [8.05, 0.65],
]);
const bodyBottom = wayThrough([
  [-8.1, 0.46],
  [-7.5, 0.24],
  [-6.6, 0.15],
  [3, 0.15],
  [4.6, 0.19],
  [6, 0.32],
  [7.2, 0.48],
  [8.05, 0.59],
]);
/** Flat sides behind the engines, and round towards the nose. */
const bodySquare = wayThrough([
  [-8.1, 3.4],
  [-3, 4.2],
  [2, 3.2],
  [5, 2.4],
  [7.5, 2],
]);

/** Half the height of the bare metal on the sides, as an angle. */
const FLANK = 0.62;

function bodyFrame(x: number): Frame {
  const [top, bottom, square] = [bodyTop(x), bodyBottom(x), bodySquare(x)];
  const half = (top - bottom) / 2;
  return {
    y: 0,
    z: bottom + half,
    wide: bodyWide(x),
    up: half,
    down: half,
    squareUp: square,
    squareDown: square,
  };
}

/** The long body from the needle nose to the tail, with bare titanium where the jets pass. */
function body(): BufferGeometry {
  const around = angles(24, [FLANK, Math.PI - FLANK, Math.PI + FLANK, 2 * Math.PI - FLANK]);
  const sections = places(-8.1, 8.05, 24, BODY_SEAMS).map((x) => ({
    x,
    outline: outline(bodyFrame(x), around),
  }));
  const color: Paint = (x, y, z) => {
    if (isSeam(x, BODY_SEAMS, 0.017)) return SEAM;
    if (x > -2.9) return x > 6.9 ? [0.24, 0.25, 0.29] : BLACK;
    const angle = angleOn(bodyFrame(x), y, z);
    if (Math.abs(angle - FLANK) < 0.02) return EDGE;
    if (angle > FLANK || x < -7.6) return BLACK;
    // It turned brown in the heat just behind the nozzles.
    return x > -4.1 ? [0.66, 0.5, 0.38] : TITANIUM;
  };
  return skin(sections, color);
}

const SHELL_SEAMS = [3.45, 2.75, 0.95, -0.75, -1.9];
/** Upper edges of the doors to the engine, as angles around it. */
const SHELL_LINES = [0.52, 2.2];
/** Upper edge of the door in front of the wheel. */
const WHEEL_DOOR = 2 * Math.PI - 0.42;
const shellRadius = wayThrough([
  [-2.45, 0.55],
  [-2, 0.63],
  [-1.2, 0.69],
  [0, 0.7],
  [2.4, 0.7],
  [3.3, 0.66],
  [3.8, 0.6],
]);
/** How far it goes down from the middle of the engine: almost to the ground, around the front wheel. */
const shellDepth = wayThrough([
  [-2.45, 0.55],
  [-1.9, 0.66],
  [-0.8, 0.84],
  [0.2, 0.88],
  [2.7, 0.88],
  [3.4, 0.74],
  [3.8, 0.6],
]);
const shellSquare = wayThrough([
  [-2.45, 2],
  [-1.5, 2.8],
  [0, 4.4],
  [2.6, 4.4],
  [3.3, 2.7],
  [3.8, 2],
]);

function shellFrame(x: number): Frame {
  const radius = shellRadius(x);
  return {
    y: ENGINE_Y,
    z: ENGINE_Z,
    wide: radius,
    up: radius,
    down: shellDepth(x),
    squareUp: 2,
    squareDown: shellSquare(x),
  };
}

/** The housing of the left engine. The wheel hides in its lower part, which has a flat floor. */
function shell(): BufferGeometry {
  const around = angles(30, [...SHELL_LINES, WHEEL_DOOR]);
  const sections = places(-2.45, 3.8, 14, SHELL_SEAMS).map((x) => ({
    x,
    outline: outline(shellFrame(x), around),
  }));
  const color: Paint = (x, y, z) => {
    if (isSeam(x, SHELL_SEAMS, 0.017)) return SEAM;
    // Scorched towards the nozzle.
    if (x < -1.9) return [0.3, 0.28, 0.28];
    if (x > 2.75) return BLACK;
    if (z > ENGINE_Z) {
      const angle = Math.atan2(z - ENGINE_Z, y - ENGINE_Y);
      return isSeam(angle, SHELL_LINES, 0.02) ? SEAM : BLACK;
    }
    const door = x > 0.95 && y > ENGINE_Y;
    const angle = door ? angleOn(shellFrame(x), y, z) : 0;
    return Math.abs(angle - (2 * Math.PI - WHEEL_DOOR)) < 0.02 ? SEAM : BLACK;
  };
  return skin(sections, color, { closed: false });
}

/** The lip of the intake, and the way in to the fan. */
const intake = (): BufferGeometry[] =>
  [
    lathe(
      [
        [3.72, 0.59],
        [3.74, 0.614],
        [3.8, 0.613],
        [3.87, 0.577],
        [LIP_X, 0.55],
        [3.87, 0.527],
        [3.7, 0.505],
      ],
      EDGE,
      28,
    ),
    lathe(
      [
        [3.7, 0.505],
        [3.2, 0.49],
        [2.6, 0.47],
      ],
      [0.3, 0.32, 0.37],
      28,
    ),
    // The fan: a dark disc, its blades, and the round cap in the middle.
    lathe(
      [
        [2.62, 0.475],
        [2.6, 0],
      ],
      SOOT,
      24,
    ),
    ...Array.from({ length: 19 }, (_, k) =>
      sheet(
        [
          [2.66, 0.025, 0.12],
          [2.66, 0.05, 0.46],
          [2.7, -0.035, 0.46],
          [2.7, -0.02, 0.12],
        ],
        [0.62, 0.65, 0.72],
      ).rotateX((k * 2 * Math.PI) / 19),
    ),
    lathe(
      [
        [2.64, 0.16],
        [2.8, 0.13],
        [2.92, 0.07],
        [2.97, 0],
      ],
      ALUMINIUM,
      16,
    ),
  ].map((part) => part.translate(0, ENGINE_Y, ENGINE_Z));

/** The nozzle of the afterburner: metal petals, and a dark pipe with rings that hold the flame. */
function nozzle(): BufferGeometry[] {
  const petals = 16;
  const ring = (x: number, radius: number) =>
    oval({ x, y: ENGINE_Y, z: ENGINE_Z, wide: 2 * radius, high: 2 * radius }, 2 * petals);
  const petal: Paint = (x, y, z) => {
    const turn = (Math.atan2(z - ENGINE_Z, y - ENGINE_Y) / (2 * Math.PI) + 1) * 2 * petals;
    if (x > -2.42) return [0.45, 0.42, 0.42];
    return Math.floor(turn) % 2 ? [0.66, 0.6, 0.56] : [0.34, 0.3, 0.3];
  };
  return [
    skin([ring(-2.3, 0.5), ring(-2.45, 0.505), ring(-2.65, 0.49), ring(NOZZLE_X, 0.43)], petal, {
      closed: false,
    }),
    ...[
      lathe(
        [
          [-2.46, 0.548],
          [-2.44, 0.5],
        ],
        [0.5, 0.46, 0.45],
        28,
      ),
      lathe(
        [
          [-2, 0.42],
          [-2.6, 0.44],
          [NOZZLE_X, 0.42],
          [NOZZLE_X - 0.01, 0.43],
        ],
        [0.3, 0.24, 0.22],
        28,
      ),
      lathe(
        [
          [-2, 0],
          [-2.02, 0.42],
        ],
        SOOT,
        24,
      ),
      ...[0.13, 0.27].map((radius) =>
        lathe(
          [
            [-2.2, radius - 0.02],
            [-2.24, radius],
            [-2.2, radius + 0.02],
          ],
          [0.95, 0.5, 0.2],
          16,
        ),
      ),
    ].map((part) => part.translate(0, ENGINE_Y, ENGINE_Z)),
  ];
}

/** Where the windows at the sides end, and both ends of the windscreen. */
const WINDOW = { side: 1.95, back: 2.6, front: 3.35 };
const canopyTop = wayThrough([
  [0.3, 1.36],
  [1.2, 1.55],
  [2.2, 1.66],
  [2.7, 1.63],
  [3.4, 1.32],
  [3.75, 1.15],
]);
const canopyWide = wayThrough([
  [0.3, 0.12],
  [1.4, 0.33],
  [2.6, 0.38],
  [3.4, 0.3],
  [3.75, 0.14],
]);

const canopyFrame = (x: number): Frame => ({
  y: 0,
  z: 1.05,
  wide: canopyWide(x),
  up: canopyTop(x) - 1.05,
  down: 0.1,
  squareUp: 2.5,
  squareDown: 2,
});
/** Lower edge of all windows, and upper edge of those at the sides. */
const [SILL, HEAD] = [0.55, 1.08];

/** The roof of the cockpit, with the windscreen and a small window on both sides. */
function canopy(): BufferGeometry {
  const seams = [WINDOW.side, WINDOW.back, WINDOW.front, 1.3];
  const bars = [SILL, HEAD, Math.PI / 2, Math.PI - HEAD, Math.PI - SILL];
  const around = angles(20, bars);
  const sections = places(0.3, 3.75, 11, seams).map((x) => ({
    x,
    outline: outline(canopyFrame(x), around),
  }));
  const color: Paint = (x, y, z) => {
    if (isSeam(x, seams, 0.017)) return EDGE;
    if (z < 1.05 || x < WINDOW.side || x > WINDOW.front) return BLACK;
    const angle = angleOn(canopyFrame(x), y, z);
    const screen = x > WINDOW.back;
    if (isSeam(angle, screen ? [SILL, Math.PI / 2] : [SILL, HEAD], 0.02)) return EDGE;
    return angle > SILL && (screen || angle < HEAD) ? GLASS : BLACK;
  };
  return skin(sections, color);
}

/** The fin, with the tailplane on top of it that keeps the car on the ground. */
function tail(): BufferGeometry[] {
  const finRib = (x: number, z: number, chord: number, thick: number) => ({
    at: [x, 0, z] as const,
    chord,
    thick,
  });
  const fin: Paint = (x, _, z) => {
    const front = -5.35 - (z - 1.05) * 1.52;
    if (x > front - 0.18) return EDGE;
    return z > 1.44 && z < 1.47 ? SEAM : BLACK;
  };
  return [
    wing(
      [
        finRib(-5.35, 1.05, 2.7, 0.22),
        finRib(-5.94, 1.44, 2.13, 0.19),
        finRib(-5.99, 1.47, 2.08, 0.19),
        finRib(-6.89, 2.06, 1.24, 0.13),
      ],
      fin,
      { up: [0, 1, 0], thickest: 0.35, back: 0.2 },
    ),
    ...pair(
      wing(
        [
          { at: [-6.87, 0, 2.07], chord: 1.3, thick: 0.11 },
          { at: [-7.2, 0.62, 2.07], chord: 1, thick: 0.09 },
          { at: [-7.22, 0.65, 2.07], chord: 0.98, thick: 0.09 },
          { at: [-7.5, 1.15, 2.07], chord: 0.72, thick: 0.06 },
        ],
        (x, y) => {
          if (y > 0.62 && y < 0.65) return SEAM;
          return x > -6.87 - 0.54 * y - 0.1 ? EDGE : [0.22, 0.23, 0.27];
        },
      ),
    ),
    // The bullet where they meet.
    skin(
      [
        oval({ x: -6.6, z: 2.05, wide: 0.02, high: 0.02 }, 14),
        oval({ x: -6.8, z: 2.05, wide: 0.12, high: 0.12 }, 14),
        oval({ x: -7.2, z: 2.055, wide: 0.19, high: 0.19 }, 14),
        oval({ x: -7.9, z: 2.055, wide: 0.17, high: 0.17 }, 14),
        oval({ x: -LENGTH / 2, z: 2.055, wide: 0.04, high: 0.04 }, 14),
      ],
      SEAM,
      { between: 2 },
    ),
  ];
}

/** A solid disc of forged aluminium without a tyre, with a keel in the middle that bites into the desert. */
function wheel([x, y, z]: Triple, wide: number): BufferGeometry[] {
  const [half, radius] = [wide / 2, WHEEL / 2];
  const side = [
    [half * 0.6, 0],
    [half * 0.45, 0.31],
    [half, 0.37],
    [half * 0.8, radius - 0.012],
    [0.01, radius],
  ] as const;
  const around = [...side.map(([a, r]) => [-a, r] as const), ...[...side].reverse()];
  return [
    lathe(around, ALUMINIUM, 20)
      .rotateZ(Math.PI / 2)
      .translate(x, y, z),
  ];
}

/** Bars of the letters on a grid that is 2 wide and 4 high, from its lower left corner. */
type Bar = readonly [fromX: number, fromY: number, toX: number, toY: number];
const LETTERS: Readonly<Record<string, readonly Bar[]>> = {
  T: [
    [0, 4, 2, 4],
    [1, 4, 1, 0],
  ],
  H: [
    [0, 0, 0, 4],
    [2, 0, 2, 4],
    [0, 2, 2, 2],
  ],
  R: [
    [0, 0, 0, 4],
    [0, 4, 2, 4],
    [2, 4, 2, 2],
    [2, 2, 0, 2],
    [0.9, 2, 2, 0],
  ],
  U: [
    [0, 4, 0, 0],
    [0, 0, 2, 0],
    [2, 0, 2, 4],
  ],
  S: [
    [2, 4, 0, 4],
    [0, 4, 0, 2],
    [0, 2, 2, 2],
    [2, 2, 2, 0],
    [2, 0, 0, 0],
  ],
  C: [
    [2, 4, 0, 4],
    [0, 4, 0, 0],
    [0, 0, 2, 0],
  ],
};

/** The name in white on the outside of an engine. It reads from left to right on both sides. */
function lettering(side: 1 | -1): BufferGeometry {
  const [unit, half, pitch] = [0.13, 0.044, 3.2];
  const corners: Triple[] = [];
  const index: number[] = [];
  const text = 'THRUST SSC';
  const middle = 0.3;
  const put = (across: number, up: number) => {
    const x = middle - side * (across - (text.length * pitch - 1) / 2) * unit;
    const z = ENGINE_Z + (up - 2) * unit;
    // A little above the shell.
    corners.push([x, side * (ENGINE_Y + sideOf(shellFrame(x), z) + 0.013), z]);
  };
  [...text].forEach((letter, place) => {
    for (const [fromX, fromY, toX, toY] of LETTERS[letter] ?? []) {
      const long = Math.hypot(toX - fromX, toY - fromY);
      const [alongX, alongY] = [(toX - fromX) / long, (toY - fromY) / long];
      const reach = half / unit;
      const steps = 3;
      for (let i = 0; i <= steps; i++) {
        const way = -reach + ((long + 2 * reach) * i) / steps;
        for (const off of [-reach, reach]) {
          put(
            pitch * place + fromX + alongX * way - alongY * off,
            fromY + alongY * way + alongX * off,
          );
        }
        if (i === steps) continue;
        const first = corners.length - 2;
        const quad = [first, first + 2, first + 1, first + 1, first + 2, first + 3];
        index.push(...(side > 0 ? quad.reverse() : quad));
      }
    }
  });
  return painted(corners, index, WHITE);
}

/** A flat floor below the car, with openings for the wheels. */
const floor = (): BufferGeometry[] => [
  box([4.6, 1.5, 0.06], [0.6, 0, 0.2], [0.25, 0.26, 0.3]),
  // The skin between the body and the engines.
  box([5, 1.3, 0.05], [0.6, 0, 1.16], BLACK),
  ...both((side) => [
    box([0.9, 0.3, 0.05], [FRONT_WHEEL[0], side * FRONT_WHEEL[1], 0.15], SOOT),
    ...wheel([FRONT_WHEEL[0], side * FRONT_WHEEL[1], FRONT_WHEEL[2]], 0.25),
  ]),
  ...REAR_WHEELS.flatMap((at) => [
    box([0.8, 0.2, 0.05], [at[0], at[1], 0.155], SOOT),
    ...wheel(at, 0.15),
  ]),
];

/** The end of the body, with the two tubes of the brake parachutes. */
const parachutes = (): BufferGeometry[] =>
  [0.63, 0.86].flatMap((z) => [
    tube('x', 0.2, 0.2, [-8.12, 0, z], SEAM),
    tube('x', 0.02, 0.15, [-8.235, 0, z], WHITE),
  ]);

/** Light that fades from ring to ring along x. */
function shining(
  rings: readonly (readonly [x: number, radius: number, light: number])[],
  color: Triple,
): BufferGeometry {
  const points = rings.map(([x, radius]) => new Vector2(radius, x));
  const geometry = new LatheGeometry(points, 12).rotateZ(-Math.PI / 2);
  const count = geometry.getAttribute('position').count;
  const colors: number[] = [];
  for (let i = 0; i < 3 * count; i++) {
    colors.push(color[i % 3] * rings[Math.floor(i / 3) % rings.length][2]);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry.toNonIndexed();
}

/** The flame of one afterburner along x: an orange coat, a bright core, and the diamonds that its shocks draw. */
function flame(): BufferGeometry[] {
  const [length, step] = [8.4, 0.92];
  const coat = (wide: number, light: number, reach: number) =>
    Array.from({ length: 24 }, (_, i) => {
      const share = i / 23;
      const away = share * length * reach;
      const swell = 1 + 0.1 * Math.cos((2 * Math.PI * away) / step) * (1 - share);
      const fade = (1 - share) ** 1.3 * light;
      return [-away, wide * swell * (1 - 0.55 * share ** 1.6), fade] as const;
    });
  return [
    shining(coat(0.4, 0.13, 1), [1, 0.42, 0.14]),
    shining(coat(0.26, 0.13, 0.8), [1, 0.6, 0.3]),
    ...Array.from({ length: 7 }, (_, k) => {
      const light = 0.3 * (1 - k / 9);
      const [middle, wide] = [-step * (k + 0.55), 0.25 * (1 - k / 14)];
      return shining(
        [
          [middle + 0.38, 0.01, light * 0.3],
          [middle, wide, light],
          [middle - 0.38, 0.01, light * 0.3],
        ],
        [1, 0.86, 0.66],
      );
    }),
  ];
}

export const thrust = (): MachineGeometry => {
  const parts = [
    body(),
    canopy(),
    ...pair(shell()),
    ...pair(mergeGeometries([...intake(), ...nozzle()])),
    lettering(1),
    lettering(-1),
    ...tail(),
    ...floor(),
    ...parachutes(),
    // The tube at the tip of the nose that measures the speed of the air.
    beam([8, 0, 0.62], [LENGTH / 2, 0, 0.62], 0.03, WHITE),
  ];
  const flames = pair(mergeGeometries(flame()).translate(-2.5, ENGINE_Y, ENGINE_Z));
  return {
    ...build([mergeGeometries(parts).translate(0, 0, -HEIGHT / 2)]),
    glow: mergeGeometries(flames).translate(0, 0, -HEIGHT / 2),
  };
};
