import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ramp } from '@/core/weather/interpolate.ts';
import { smoothWay, wayThrough } from '@/core/stories/smoothWay.ts';
import { type MachineGeometry, pair, painted, skin, wing } from '@/scene/machines/shapes.ts';
import { beam, box, build, lathe, type Triple } from '@/scene/parts/craft.ts';

/**
 * The Yangwang U9 Xtreme, the fastest production car in one direction, in metres. x is the way ahead. The sizes are those
 * of the U9: 4.966 m long, 2.029 m wide, 1.295 m high and 2.9 m between the axles, on tyres 325/35 ZR20. Sources:
 * Wikipedia, "Yangwang U9"; Complete Car, "Yangwang U9 review"; Top Gear, "Ten things you need to know about the 308mph
 * Yangwang U9 Xtreme". Guinness World Records calls the record car ruby-coloured, and Evo writes that it ran without its
 * tall rear wing. The rest is drawn after pictures of the car.
 */

const HEIGHT = 1.295;
const FRONT_AXLE = 1.483;
const REAR_AXLE = FRONT_AXLE - 2.9;
/** Radius of a tyre, and of the opening in the body around it. */
const TYRE = 0.3675;
const ARCH = 0.395;
/** How far before an opening the lines of the body begin to bend around it. */
const BEND = 0.16;

const RED: Triple = [0.64, 0.03, 0.1];
const DEEP_RED: Triple = [0.24, 0.01, 0.04];
const CARBON: Triple = [0.19, 0.2, 0.24];
const WEAVE: Triple = [0.36, 0.38, 0.44];
const SOOT: Triple = [0.09, 0.09, 0.11];
const GLASS: Triple = [0.3, 0.42, 0.54];
const RUBBER: Triple = [0.24, 0.24, 0.27];
const METAL: Triple = [0.72, 0.74, 0.8];
/** Lamps are brighter than white paint, so that they shine in the shade as well. */
const LAMP: Triple = [2.4, 2.4, 2.5];
const TAIL_LAMP: Triple = [3, 0.42, 0.26];

/** Body between these two, without the bulges of its nose and its tail. */
const NOSE = 2.36;
const TAIL = -2.36;
/** Height of the floor above the ground. */
const FLOOR = 0.13;

type Knots = readonly (readonly [x: number, value: number])[];

/**
 * Lines along the left half of the body, from the middle of the bonnet over the wheels and down to the sill: how far to
 * the side they run, and how high.
 */
const LINES: readonly (readonly [aside: Knots, height: Knots])[] = [
  // The middle of the bonnet, and of the deck at the back.
  [
    [
      [-2.4, 0],
      [2.5, 0],
    ],
    [
      [-2.4, 1],
      [-1.9, 0.995],
      [-1.3, 0.93],
      [-0.6, 0.85],
      [0.9, 0.82],
      [1.2, 0.79],
      [1.5, 0.735],
      [1.9, 0.65],
      [2.2, 0.575],
      [2.5, 0.48],
    ],
  ],
  // Edges of the raised middle.
  [
    [
      [-2.4, 0.3],
      [1.2, 0.36],
      [2.5, 0.24],
    ],
    [
      [-2.4, 1],
      [-1.9, 0.995],
      [-1.3, 0.93],
      [-0.6, 0.85],
      [0.9, 0.815],
      [1.2, 0.785],
      [1.5, 0.73],
      [1.9, 0.645],
      [2.2, 0.57],
      [2.5, 0.478],
    ],
  ],
  // The hollow beside the wheel arches.
  [
    [
      [-2.4, 0.54],
      [1.2, 0.58],
      [2.5, 0.5],
    ],
    [
      [-2.4, 0.99],
      [-1.9, 0.975],
      [-1.3, 0.915],
      [-0.6, 0.84],
      [0.9, 0.795],
      [1.2, 0.76],
      [1.5, 0.715],
      [1.9, 0.64],
      [2.2, 0.565],
      [2.5, 0.475],
    ],
  ],
  // The top of the arches.
  [
    [
      [-2.4, 0.74],
      [-1.4, 0.78],
      [0, 0.8],
      [1.4, 0.77],
      [2.5, 0.68],
    ],
    [
      [-2.4, 0.985],
      [-1.9, 0.99],
      [-1.4, 0.975],
      [-1, 0.93],
      [-0.5, 0.86],
      [0, 0.815],
      [0.5, 0.81],
      [1, 0.845],
      [1.4, 0.87],
      [1.7, 0.83],
      [2, 0.72],
      [2.25, 0.59],
      [2.5, 0.465],
    ],
  ],
  // The shoulder.
  [
    [
      [-2.4, 0.9],
      [-2, 0.945],
      [-1.4, 0.965],
      [-1, 0.95],
      [-0.4, 0.9],
      [0.3, 0.905],
      [1, 0.93],
      [1.5, 0.945],
      [1.9, 0.92],
      [2.5, 0.85],
    ],
    [
      [-2.4, 0.945],
      [-1.9, 0.935],
      [-1.4, 0.91],
      [-1, 0.865],
      [-0.5, 0.795],
      [0, 0.755],
      [0.5, 0.755],
      [1, 0.79],
      [1.4, 0.815],
      [1.7, 0.785],
      [2, 0.675],
      [2.25, 0.555],
      [2.5, 0.445],
    ],
  ],
  // The widest line.
  [
    [
      [-2.4, 0.93],
      [-2, 0.995],
      [-1.4, 1.0145],
      [-0.9, 0.985],
      [-0.4, 0.945],
      [0.3, 0.955],
      [1, 0.985],
      [1.5, 1],
      [2, 0.965],
      [2.5, 0.88],
    ],
    [
      [-2.4, 0.87],
      [-1.4, 0.83],
      [-0.9, 0.745],
      [0, 0.68],
      [1, 0.7],
      [1.5, 0.72],
      [2.1, 0.55],
      [2.5, 0.4],
    ],
  ],
  // The hollow in the doors, which ends in the intake before the rear wheels.
  [
    [
      [-2.4, 0.95],
      [-1.4, 1.0145],
      [-0.95, 1],
      [-0.9, 0.87],
      [-0.84, 0.855],
      [-0.5, 0.88],
      [0, 0.912],
      [0.5, 0.935],
      [1, 0.975],
      [1.5, 1],
      [2.5, 0.9],
    ],
    [
      [-2.4, 0.72],
      [-1.4, 0.68],
      [-0.9, 0.62],
      [0, 0.57],
      [1.5, 0.58],
      [2.5, 0.33],
    ],
  ],
  [
    [
      [-2.4, 0.945],
      [-1.4, 1.0145],
      [-0.95, 1],
      [-0.9, 0.85],
      [-0.84, 0.835],
      [-0.5, 0.86],
      [0, 0.888],
      [0.5, 0.915],
      [1, 0.97],
      [1.5, 1],
      [2.5, 0.91],
    ],
    [
      [-2.4, 0.59],
      [-1.4, 0.48],
      [0, 0.42],
      [1.5, 0.43],
      [2.5, 0.26],
    ],
  ],
  // The edge above the sill, and the sill.
  [
    [
      [-2.4, 0.935],
      [-1.4, 1.01],
      [-0.95, 1],
      [-0.9, 0.93],
      [-0.5, 0.935],
      [0.5, 0.955],
      [1.5, 0.995],
      [2.5, 0.915],
    ],
    [
      [-2.4, 0.49],
      [-1.4, 0.31],
      [0, 0.25],
      [1.5, 0.27],
      [2.5, 0.19],
    ],
  ],
  [
    [
      [-2.4, 0.92],
      [-1.4, 1],
      [-0.95, 0.985],
      [0, 0.95],
      [1.5, 0.985],
      [2.5, 0.91],
    ],
    [
      [-2.4, 0.4],
      [-2, 0.25],
      [-1.6, FLOOR],
      [2.5, FLOOR],
    ],
  ],
];
const [BONNET_EDGE, SHOULDER, SILL] = [1, 4, LINES.length - 1];
const ways = LINES.map(([aside, height]) => [wayThrough(aside), wayThrough(height)] as const);
const PLACES = LINES.map((_, i) => i);

/** How far the corners of the nose and of the tail lie behind their middle. */
const sweep = (x: number, y: number): number =>
  -0.36 * Math.abs(y) ** 2.6 * ramp(1.88, NOSE, x) + 0.13 * Math.abs(y) ** 3 * ramp(1.85, 2.36, -x);

/** How far a place along x is from the middle of the nearer wheels. */
const fromAxle = (x: number): number => Math.abs(x - (x > 0 ? FRONT_AXLE : REAR_AXLE));

/** The body at a place along x: gives points of the left half at a line, or between two lines. */
function frame(x: number): (line: number) => Triple {
  const aside = ways.map(([way]) => way(x));
  const height = ways.map(([, way]) => way(x));
  const away = fromAxle(x);
  if (away < ARCH + BEND) {
    // The opening for a wheel pushes the lines on the side up. They begin to bend a little before it.
    const side = smoothWay(
      height.slice(SHOULDER).map((z) => -z),
      aside.slice(SHOULDER),
    );
    const [top, sill] = [height[SHOULDER], height[SILL]];
    const lip =
      away < ARCH
        ? TYRE + Math.sqrt(ARCH ** 2 - away ** 2)
        : sill + (TYRE - sill) * ramp(ARCH + BEND, ARCH, away);
    for (let i = SHOULDER; i <= (away < ARCH ? SILL : SILL - 1); i++) {
      height[i] = lip + ((height[i] - sill) * (top - lip)) / (top - sill);
      aside[i] = side(-height[i]);
    }
  }
  const [across, up] = [smoothWay(PLACES, aside), smoothWay(PLACES, height)];
  return (line) => {
    const y = across(line);
    return [x + sweep(x, y), y, up(line)];
  };
}

/** A surface, as places for two numbers. */
type Surface = (a: number, b: number) => Triple;

/** A place on a surface, and the direction from there that leads away from the middle of the car. */
function standOn(at: Surface, a: number, b: number): readonly [place: Triple, normal: Triple] {
  const [place, ahead, below] = [at(a, b), at(a + 0.01, b), at(a, b + 0.01)];
  const [u, v] = [ahead, below].map((to) => to.map((value, i) => value - place[i]));
  const x = u[1] * v[2] - u[2] * v[1];
  const y = u[2] * v[0] - u[0] * v[2];
  const z = u[0] * v[1] - u[1] * v[0];
  const out = x * place[0] + y * place[1] + z * (place[2] - 0.5);
  const long = Math.sign(out) * Math.hypot(x, y, z);
  return [place, [x / long, y / long, z / long]];
}

const onBody = (x: number, line: number): Triple => frame(x)(line);

/** A mesh through rows of places, with a colour for each of its cells. */
function mesh(
  rows: readonly Triple[][],
  color: (row: number, column: number) => Triple,
  smooth = true,
): BufferGeometry {
  const wide = rows[0].length;
  const index: number[] = [];
  const colors: Triple[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < wide - 1; j++) {
      const [a, c] = [i * wide + j, (i + 1) * wide + j];
      index.push(a, c, a + 1, a + 1, c, c + 1);
      colors.push(color(i, j), color(i, j));
    }
  }
  // It asks for the colours of the faces one after the other.
  let face = 0;
  return painted(rows.flat(), index, () => colors[face++], smooth);
}

/** Both halves of a row, from the left over the middle to the right. */
const whole = (half: readonly Triple[]): Triple[] => [
  ...[...half].reverse(),
  ...half.slice(1).map(([x, y, z]): Triple => [x, -y, z]),
];

/** The same colours on both halves, counted from the middle. */
const onBoth =
  (columns: number, color: (row: number, column: number) => Triple) => (row: number, j: number) =>
    color(row, j < columns ? columns - 1 - j : j - columns);

/** A narrow band along a path on a surface, a little above it. */
function band(
  at: Surface,
  path: readonly (readonly [a: number, b: number])[],
  wide: number,
  color: Triple,
  lift = 0.01,
  steps = 1,
): BufferGeometry {
  const way = path.flatMap(([a, b], i) => {
    if (i === 0) return [path[0]];
    const [fromA, fromB] = path[i - 1];
    return Array.from({ length: steps }, (_, k) => {
      const share = (k + 1) / steps;
      return [fromA + (a - fromA) * share, fromB + (b - fromB) * share] as const;
    });
  });
  const stands = way.map(([a, b]) => standOn(at, a, b));
  const middle = stands.map(([place, normal]) => place.map((value, k) => value + normal[k] * lift));
  const places: Triple[] = [];
  const index: number[] = [];
  middle.forEach(([x, y, z], i) => {
    const [from, to] = [middle[Math.max(0, i - 1)], middle[Math.min(way.length - 1, i + 1)]];
    const [ahead, up] = [to.map((value, k) => value - from[k]), stands[i][1]];
    const side = [
      ahead[1] * up[2] - ahead[2] * up[1],
      ahead[2] * up[0] - ahead[0] * up[2],
      ahead[0] * up[1] - ahead[1] * up[0],
    ];
    const half = wide / 2 / Math.hypot(...side);
    for (const sign of [-half, half]) {
      places.push([x + side[0] * sign, y + side[1] * sign, z + side[2] * sign]);
    }
    if (i > 0) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  });
  return painted(places, index, color);
}

/** Rows of an opening for a wheel, close together at its upright edges. */
const archRows = (axle: number): number[] =>
  Array.from({ length: 15 }, (_, i) => axle + ARCH * Math.cos((i * Math.PI) / 14));

/** Outlets on the bonnet for the air that comes in at the nose. */
const VENT = { front: 1.98, back: 1.6 };
/** The intake before the rear wheel. */
const SCOOP = { front: -0.7, back: -0.95 };

const ROWS: readonly number[] = [
  ...[NOSE, 2.3, 2.22, 2.13, 2.05, VENT.front, 1.93],
  ...archRows(FRONT_AXLE),
  ...[1.04, 0.99, 0.93, 0.8, 0.6, 0.4, 0.15, -0.1, -0.35, SCOOP.front, -0.84, -0.9, SCOOP.back],
  ...archRows(REAR_AXLE),
  ...[-1.86, -1.91, -1.97, -2.07, -2.17, -2.27, TAIL],
];
const COLUMNS = [0, 0.5, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9];

/** The painted skin of the lower body, and what is below it: the floor and the dark wells of the wheels. */
function body(): BufferGeometry[] {
  const frames = ROWS.map(frame);
  const inVent = (x: number, line: number) =>
    x < VENT.front - 0.01 && x > VENT.back + 0.01 && line > 1 && line < 2;
  const rows = frames.map((at, i) =>
    whole(
      COLUMNS.map((line): Triple => {
        const [x, y, z] = at(line);
        return [x, y, inVent(ROWS[i], line) ? z - 0.05 : z];
      }),
    ),
  );
  const color = (row: number, column: number): Triple => {
    const x = (ROWS[row] + ROWS[row + 1]) / 2;
    const line = (COLUMNS[column] + COLUMNS[column + 1]) / 2;
    if (inVent(x, line)) return row % 2 ? SOOT : WEAVE;
    if (x < SCOOP.front && x > SCOOP.back && line > 5.5 && line < 8) return SOOT;
    // Carbon along the lower edge, and between the raised middle and the arches at the back.
    if (line > 8 && x < 1.1 && x > -1.05) return CARBON;
    if (x < -1.5 && line < 2) return CARBON;
    return RED;
  };
  const below = frames.map((at, i): Triple[] => {
    const [x, y, z] = at(SILL);
    const ground = ways[SILL][1](ROWS[i]);
    return whole([
      [x, 0, ground],
      [x, 0.64, ground],
      [x, 0.64, Math.max(ground, z - 0.07)],
      [x, y, z],
    ]);
  });
  return [
    mesh(rows, onBoth(COLUMNS.length - 1, color)),
    mesh(
      below,
      onBoth(3, (_, column) => (column === 0 ? CARBON : SOOT)),
      false,
    ),
  ];
}

/** One end of the car: its upper edge follows the bonnet or the deck, and its sides the wings. */
interface Face {
  end: number;
  /** How far it bulges out, from its upper to its lower edge. */
  bulge: (line: number) => number;
}

const FRONT: Face = {
  end: NOSE,
  bulge: smoothWay([4, 4.5, 5, 6, 7, 8, 9], [0, 0.03, 0.05, 0.065, 0.065, 0.04, 0]),
};
const BACK: Face = {
  end: TAIL,
  bulge: smoothWay([4, 4.4, 5, 5.7, 6.5, 7, 8, 9], [0, -0.02, 0, -0.05, -0.05, -0.03, 0.03, 0.1]),
};

/** Places on it: `across` counts the lines of the upper edge, 0 to 4, and `down` those of the side, 4 to 9. */
function onFace({ end, bulge }: Face): (across: number, down: number) => Triple {
  const at = frame(end);
  const [, cornerY, cornerZ] = at(SHOULDER);
  const [, , bottom] = at(SILL);
  return (across, down) => {
    const [, topY, topZ] = at(across);
    const [, sideY, sideZ] = at(down);
    const y = (topY / cornerY) * sideY;
    const z = bottom + ((sideZ - bottom) * (topZ - bottom)) / (cornerZ - bottom);
    const middle = 1 - Math.min(1, across / SHOULDER) ** 4;
    return [end + sweep(end, y) + bulge(down) * middle, y, z];
  };
}

const ACROSS = COLUMNS.filter((line) => line <= SHOULDER);
const DOWN = [4, 4.35, 4.7, 5, 5.5, 6, 6.5, 7, 8, 9];

/** A dark opening in the nose or the tail, in the numbers of onFace. */
interface Opening {
  across: readonly [from: number, to: number];
  down: readonly [from: number, to: number];
  depth: number;
  color: Triple;
}

function face(side: Face, openings: readonly Opening[]): BufferGeometry {
  const at = onFace(side);
  const inside = (across: number, down: number) =>
    openings.find(
      (opening) =>
        across > opening.across[0] &&
        across < opening.across[1] &&
        down > opening.down[0] &&
        down < opening.down[1],
    );
  const rows = DOWN.map((down) =>
    whole(
      ACROSS.map((across): Triple => {
        const [x, y, z] = at(across, down);
        return [x - Math.sign(side.end) * (inside(across, down)?.depth ?? 0), y, z];
      }),
    ),
  );
  const color = (row: number, column: number): Triple => {
    const across = (ACROSS[column] + ACROSS[column + 1]) / 2;
    return inside(across, (DOWN[row] + DOWN[row + 1]) / 2)?.color ?? RED;
  };
  return mesh(rows, onBoth(ACROSS.length - 1, color));
}

/** The nose: a wide mouth below, and lamps in the shape of brackets at the corners. */
function nose(): BufferGeometry[] {
  const at = onFace(FRONT);
  const lamp = [
    band(
      at,
      [
        [2.62, 4.6],
        [3.2, 4.55],
        [3.72, 4.7],
        [3.86, 5.2],
        [3.88, 6],
        [3.84, 6.8],
        [3.6, 7.45],
        [3, 7.55],
        [2.65, 7.5],
      ],
      0.026,
      LAMP,
      -0.004,
    ),
    // Three lights stand between them.
    ...[2.82, 3.12, 3.42].map((across) =>
      band(
        at,
        [
          [across, 5.15],
          [across, 6.2],
        ],
        0.045,
        [0.95, 1.35, 1.8],
        -0.02,
      ),
    ),
  ];
  return [
    face(FRONT, [
      { across: [2.4, 3.95], down: [4.3, 7.9], depth: 0.05, color: SOOT },
      { across: [-1, 2.1], down: [6.4, 10], depth: 0.09, color: SOOT },
    ]),
    ...lamp.flatMap(pair),
    // The badge.
    band(
      at,
      [
        [0, 4.6],
        [0, 5.6],
      ],
      0.03,
      METAL,
    ),
    ...pair(
      band(
        at,
        [
          [0, 5.1],
          [0.2, 4.9],
        ],
        0.02,
        METAL,
      ),
    ),
    // Bars in the mouth.
    ...[7, 7.8].flatMap((down) =>
      pair(
        band(
          at,
          [0, 1, 1.9].map((across) => [across, down] as const),
          0.014,
          WEAVE,
          -0.03,
        ),
      ),
    ),
  ];
}

/** The cabin in the same way: from the middle of the roof over its rail down to the doors. */
const CABIN: readonly (readonly [aside: Knots, height: Knots])[] = [
  [
    [
      [-2, 0],
      [1.2, 0],
    ],
    [
      [-2, 0.95],
      [-1.5, 1.06],
      [-1.1, 1.15],
      [-0.7, 1.235],
      [-0.35, 1.28],
      [0.05, 1.2945],
      [0.3, 1.247],
      [0.5, 1.165],
      [0.82, 0.985],
      [1.1, 0.815],
      [1.2, 0.755],
    ],
  ],
  [
    [
      [-2, 0.16],
      [-0.1, 0.29],
      [1.2, 0.32],
    ],
    [
      [-2, 0.94],
      [-1.5, 1.05],
      [-1.1, 1.14],
      [-0.7, 1.226],
      [-0.35, 1.27],
      [0.05, 1.284],
      [0.3, 1.236],
      [0.5, 1.154],
      [0.82, 0.974],
      [1.1, 0.806],
      [1.2, 0.75],
    ],
  ],
  // The rail along the roof, between the windscreen and the windows of the doors.
  [
    [
      [-2, 0.26],
      [-1.3, 0.38],
      [-0.7, 0.47],
      [-0.1, 0.53],
      [0.3, 0.56],
      [0.8, 0.61],
      [1.2, 0.62],
    ],
    [
      [-2, 0.93],
      [-1.5, 1.02],
      [-1.1, 1.095],
      [-0.7, 1.172],
      [-0.35, 1.214],
      [0.05, 1.225],
      [0.3, 1.178],
      [0.5, 1.1],
      [0.82, 0.935],
      [1.1, 0.785],
      [1.2, 0.74],
    ],
  ],
  [
    [
      [-2, 0.33],
      [-1.3, 0.46],
      [-0.7, 0.545],
      [-0.1, 0.6],
      [0.3, 0.63],
      [0.8, 0.675],
      [1.2, 0.68],
    ],
    [
      [-2, 0.91],
      [-1.5, 0.99],
      [-1.1, 1.055],
      [-0.7, 1.125],
      [-0.35, 1.164],
      [0.05, 1.175],
      [0.3, 1.13],
      [0.5, 1.055],
      [0.82, 0.9],
      [1.1, 0.765],
      [1.2, 0.73],
    ],
  ],
  [
    [
      [-2, 0.42],
      [-1.3, 0.64],
      [-0.8, 0.77],
      [-0.4, 0.825],
      [0, 0.84],
      [0.4, 0.83],
      [0.8, 0.79],
      [1.2, 0.74],
    ],
    [
      [-2, 0.88],
      [-1.4, 0.9],
      [-0.8, 0.83],
      [-0.4, 0.8],
      [0.3, 0.78],
      [1.2, 0.72],
    ],
  ],
];
const cabinWays = CABIN.map(([aside, height]) => [wayThrough(aside), wayThrough(height)] as const);
const CABIN_PLACES = CABIN.map((_, i) => i);

/** The cabin at a place along x, like the frames of the body. */
function hoop(x: number): (line: number) => Triple {
  const across = smoothWay(
    CABIN_PLACES,
    cabinWays.map(([way]) => way(x)),
  );
  const up = smoothWay(
    CABIN_PLACES,
    cabinWays.map(([, way]) => way(x)),
  );
  return (line) => [x, across(line), up(line)];
}

const onCabin = (x: number, line: number): Triple => hoop(x)(line);

/** Where the windscreen, the windows of the doors and the cover over the motors begin and end. */
const [SCREEN_TOP, POST, WINDOW_END, COVER] = [0.28, -0.2, -0.76, -0.84];
/** Rows of the cabin, and how far each leans forwards from the rail to the doors. */
const CABIN_ROWS: readonly (readonly [x: number, lean: number])[] = [
  ...[1.2, 1.1, 1, 0.9, 0.8, 0.65, 0.5, 0.4, SCREEN_TOP, 0.1, -0.05].map((x) => [x, 0] as const),
  [POST, 0.03],
  [POST - 0.05, 0.03],
  [-0.4, 0.06],
  [-0.58, 0.14],
  [WINDOW_END, 0.24],
  [COVER, 0.26],
  [-0.91, 0.22],
  [-0.98, 0.15],
  [-1.05, 0.1],
  [-1.12, 0.05],
  ...Array.from({ length: 7 }, (_, i) => [-1.19 - 0.07 * i, 0] as const),
  [-1.7, 0],
  [-1.85, 0],
  [-2, 0],
];
const CABIN_COLUMNS = [0, 0.33, 0.67, 1, 1.5, 2, 2.5, 3, 3.33, 3.67, 4];

/** The cabin with its glass, a roof of carbon, and slats behind it. */
function cabin(): BufferGeometry[] {
  const color = (row: number, column: number): Triple => {
    const x = (CABIN_ROWS[row][0] + CABIN_ROWS[row + 1][0]) / 2;
    const line = (CABIN_COLUMNS[column] + CABIN_COLUMNS[column + 1]) / 2;
    if (line > 3) {
      if (x < WINDOW_END) return RED;
      // Dark posts between the windows and at their front.
      return x > 0.9 || (x < POST && x > POST - 0.05) ? CARBON : GLASS;
    }
    if (line > 2) return x > -0.6 ? WEAVE : RED;
    if (x > SCREEN_TOP) return x > 1.05 ? SOOT : GLASS;
    if (x > COVER || x < -1.65) return CARBON;
    return line < 1 && row % 2 ? SOOT : WEAVE;
  };
  const rows = CABIN_ROWS.map(([x, lean]) => {
    const upright = hoop(x);
    return whole(
      CABIN_COLUMNS.map((line) =>
        lean > 0 && line > 3 ? onCabin(x + lean * (line - 3), line) : upright(line),
      ),
    );
  });
  return [
    mesh(rows, onBoth(CABIN_COLUMNS.length - 1, color)),
    // Brake lamps that run up along the roof, and the edges of its panel.
    ...[
      band(
        onCabin,
        [-1.02, -1.2, -1.4, -1.6].map((x) => [x, 2.5] as const),
        0.03,
        TAIL_LAMP,
      ),
      band(
        onCabin,
        [0.26, 0, -0.35, -0.7].map((x) => [x, 1] as const),
        0.012,
        WEAVE,
      ),
    ].flatMap(pair),
    // The low fin on its middle.
    skin(
      [
        [-0.75, 1.2, 1.23],
        [-1.1, 1.1, 1.185],
        [-1.75, 0.96, 1.09],
        [-2.05, 0.96, 1.05],
      ].map(([x, low, high]) => ({
        x,
        outline: [
          [0.014, low],
          [0.006, high],
          [-0.006, high],
          [-0.014, low],
        ],
      })),
      CARBON,
      { smooth: false },
    ),
  ];
}

/** Lines between panels, drawn on the body. */
const seams = (): BufferGeometry[] =>
  [
    // The door.
    band(
      onBody,
      [
        [0.86, 3.3],
        [0.97, 4],
        [1.02, 5],
        [1, 6],
        [0.92, 7],
        [0.76, 7.85],
        [0.4, 7.9],
        [0, 7.9],
        [-0.3, 7.85],
        [-0.46, 7],
        [-0.52, 6],
        [-0.5, 5],
        [-0.42, 4],
        [-0.38, 3.3],
      ],
      0.014,
      DEEP_RED,
      0.012,
      3,
    ),
    // The bonnet.
    band(
      onBody,
      [
        [2.3, BONNET_EDGE],
        [2.1, BONNET_EDGE],
        [1.8, BONNET_EDGE - 0.1],
        [1.5, BONNET_EDGE - 0.05],
        [1.32, BONNET_EDGE - 0.2],
        [1.27, 0],
      ],
      0.012,
      DEEP_RED,
    ),
    // The rear wing, down to its wheel.
    band(
      onBody,
      [
        [-2.3, 3],
        [-1.95, 2.9],
        [-1.6, 2.9],
        [-1.3, 3],
      ],
      0.012,
      DEEP_RED,
    ),
    // The flap over the socket.
    band(
      onBody,
      [
        [-1.95, 3.7],
        [-1.95, 4.6],
        [-2.12, 4.6],
        [-2.12, 3.7],
        [-1.95, 3.7],
      ],
      0.01,
      DEEP_RED,
    ),
    // A handle in the door.
    band(
      onBody,
      [
        [-0.22, 5.2],
        [-0.36, 5.2],
      ],
      0.022,
      SOOT,
    ),
    // A slot behind the front wheel.
    band(
      onBody,
      [
        [1.05, 5.4],
        [1.06, 6.4],
        [1.05, 7.4],
      ],
      0.03,
      SOOT,
      0.012,
    ),
  ].flatMap(pair);

/** The tail: a dark panel with the lamps, a red bumper, and carbon below it. */
function back(): BufferGeometry[] {
  const at = onFace(BACK);
  return [
    face(BACK, [
      { across: [-1, 3.9], down: [4.3, 5.6], depth: 0.05, color: SOOT },
      { across: [2.3, 3.9], down: [5.9, 7.1], depth: 0.06, color: SOOT },
      { across: [-1, 3.9], down: [7.1, 8.9], depth: 0.06, color: CARBON },
    ]),
    ...[
      // One line across the car, with a gap in the middle where both halves bend down.
      band(
        at,
        [
          [0.12, 5.4],
          [0.12, 4.72],
        ],
        0.026,
        TAIL_LAMP,
        -0.012,
      ),
      band(
        at,
        [
          [0.12, 4.75],
          [1, 4.75],
          [2, 4.75],
          [3, 4.75],
          [3.7, 4.8],
          [3.82, 5.4],
        ],
        0.036,
        TAIL_LAMP,
        -0.01,
      ),
      band(
        at,
        [
          [2.4, 5.2],
          [3.4, 5.2],
        ],
        0.022,
        TAIL_LAMP,
        -0.01,
      ),
      // Slats in the outlets at the corners, and bars across the carbon.
      ...[6.2, 6.5, 6.8].map((down) =>
        band(
          at,
          [
            [2.45, down],
            [3.2, down],
            [3.9, down],
          ],
          0.014,
          WEAVE,
          -0.02,
        ),
      ),
      ...[7.5, 8].map((down) =>
        band(
          at,
          [0, 1, 2, 3.8].map((across) => [across, down] as const),
          0.014,
          WEAVE,
          -0.02,
        ),
      ),
    ].flatMap(pair),
  ];
}

/** A thin plate that is as wide as the car: its front and back edge and its height, for each place across. */
function plate(edge: (y: number) => readonly [ahead: number, behind: number, height: number]) {
  const places = [-1, -0.94, -0.85, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.85, 0.94, 1];
  const rows = places.map((share): Triple[] => {
    const y = share * 0.99;
    const [ahead, behind, z] = edge(y);
    return [
      [behind, y, z + 0.022],
      [ahead - 0.02, y, z + 0.022],
      [ahead, y, z + 0.008],
      [ahead - 0.02, y, z],
      [behind, y, z],
    ];
  });
  return mesh(rows, (_, column) => (column === 1 ? WEAVE : CARBON), false);
}

/** An upright fin below the tail. */
const strake = (y: number): BufferGeometry =>
  skin(
    [
      [-1.95, 0.12, 0.16],
      [-2.25, 0.12, 0.26],
      [-2.46, 0.15, 0.37],
    ].map(([x, low, high]) => ({
      x,
      outline: [
        [y + 0.008, low],
        [y + 0.008, high],
        [y - 0.008, high],
        [y - 0.008, low],
      ],
    })),
    WEAVE,
    { smooth: false },
  );

/** What keeps it on the road: splitter, skirts, diffuser and a low spoiler. */
const aerodynamics = (): BufferGeometry[] => [
  plate((y) => [
    NOSE + 0.123 + sweep(NOSE, y),
    1.95 + sweep(NOSE, y) / 2,
    0.09 - 0.045 * ramp(0.84, 0.99, Math.abs(y)),
  ]),
  ...pair(
    skin(
      [
        [1.07, 0.97, 0.13],
        [0.9, 1.005, 0.13],
        [-0.8, 1.005, 0.13],
        [-0.98, 1.012, 0.2],
      ].map(([x, y, high]) => ({
        x,
        outline: [
          [y, 0.1],
          [y - 0.006, high],
          [0.9, 0.15],
          [0.9, 0.095],
        ],
      })),
      WEAVE,
      { smooth: false },
    ),
  ),
  // Plates at the ends of the splitter.
  ...pair(
    skin(
      [
        [2.22, 0.06, 0.09],
        [2.1, 0.055, 0.17],
        [1.93, 0.06, 0.2],
      ].map(([x, low, high]) => ({
        x,
        outline: [
          [0.995, low],
          [0.985, high],
          [0.97, high],
          [0.98, low],
        ],
      })),
      WEAVE,
      { smooth: false },
    ),
  ),
  // The diffuser rises in two layers.
  mesh(
    [-0.72, 0.72].map((y): Triple[] => [
      [-1.62, 0.85 * y, 0.115],
      [-1.9, 0.85 * y, 0.14],
      [-2.2, y, 0.21],
      [-2.46, y, 0.33],
    ]),
    () => CARBON,
    false,
  ),
  ...[-0.7, -0.42, -0.14, 0.14, 0.42, 0.7].map(strake),
  box([0.14, 1.5, 0.018], [0, 0, 0], WEAVE).rotateY(0.3).translate(-2.41, 0, 0.385),
  ...pair(
    wing(
      [
        { at: [-2.2, 0, 1.035], chord: 0.24, thick: 0.03 },
        { at: [-2.195, 0.35, 1.035], chord: 0.24, thick: 0.03 },
        { at: [-2.18, 0.6, 1.025], chord: 0.235, thick: 0.03 },
        { at: [-2.15, 0.78, 1], chord: 0.22, thick: 0.028 },
        { at: [-2.13, 0.88, 0.96], chord: 0.2, thick: 0.02 },
      ],
      WEAVE,
    ),
  ),
];

/** One of ten spokes, which stand in pairs. Along z, with a ridge that looks out to the left. */
function spoke(): BufferGeometry {
  const ring = (z: number, half: number, y: number): Triple[] => [
    [-half, y - 0.04, z],
    [-half, y - 0.008, z],
    [0, y, z],
    [half, y - 0.008, z],
    [half, y - 0.04, z],
  ];
  return mesh([ring(0.04, 0.02, 0.965), ring(0.258, 0.016, 0.975)], () => METAL, false);
}

/** A wheel on the left: a wide tyre, a rim with a bright edge, twin spokes, and the brake behind them. */
function wheel(x: number, out: number): BufferGeometry {
  const parts = [
    lathe(
      [
        [0.665, 0.26],
        [0.66, 0.34],
        [0.685, TYRE],
        [0.945, TYRE],
        [0.975, 0.345],
        [0.985, 0.31],
        [0.975, 0.268],
      ],
      RUBBER,
      30,
    ),
    lathe(
      [
        [0.976, 0.27],
        [0.982, 0.262],
        [0.965, 0.25],
        [0.9, 0.243],
      ],
      METAL,
      30,
    ),
    lathe(
      [
        [0.9, 0.243],
        [0.8, 0.235],
        [0.79, 0],
      ],
      SOOT,
      24,
    ),
    // The brake disc, and the nut in the middle.
    lathe(
      [
        [0.84, 0.2],
        [0.845, 0.198],
        [0.845, 0.1],
      ],
      [0.46, 0.47, 0.52],
      24,
    ),
    lathe(
      [
        [0.93, 0.062],
        [0.968, 0.055],
        [0.985, 0.03],
        [0.985, 0],
      ],
      WEAVE,
      12,
    ),
  ].map((part) => part.rotateZ(Math.PI / 2).scale(-1, 1, 1));
  const spokes = Array.from({ length: 10 }, (_, k) =>
    spoke().rotateY((Math.floor(k / 2) * 2 * Math.PI) / 5 + (k % 2 ? 0.17 : -0.17)),
  );
  const caliper = box([0.07, 0.06, 0.18], [0.175, 0.87, 0.02], [0.95, 0.72, 0.2]);
  return mergeGeometries([...parts, ...spokes, caliper]).translate(x, out, TYRE);
}

/** Small cameras on arms instead of mirrors. */
const mirror = (): BufferGeometry =>
  skin(
    [
      [0.86, 0.03, 0.012],
      [0.83, 0.12, 0.06],
      [0.72, 0.13, 0.075],
      [0.69, 0.1, 0.05],
    ].map(([x, wide, high]) => ({
      x,
      outline: [
        [0.945 + wide / 2, 0.93],
        [0.945 + wide / 3, 0.93 + high / 2],
        [0.945 - wide / 3, 0.93 + high / 2],
        [0.945 - wide / 2, 0.93],
        [0.945 - wide / 3, 0.93 - high / 2],
        [0.945 + wide / 3, 0.93 - high / 2],
      ],
    })),
    CARBON,
  );

export const hypercar = (): MachineGeometry => {
  const parts = [
    ...body(),
    ...nose(),
    ...cabin(),
    ...back(),
    ...seams(),
    ...aerodynamics(),
    ...pair(wheel(FRONT_AXLE, 0)),
    ...pair(wheel(REAR_AXLE, 0.012)),
    ...pair(mirror()),
    ...pair(beam([0.78, 0.78, 0.79], [0.78, 0.94, 0.92], 0.035, CARBON)),
  ];
  return build([mergeGeometries(parts).translate(0, 0, -HEIGHT / 2)]);
};
