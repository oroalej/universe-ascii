import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import {
  beam,
  both,
  box,
  build,
  sheet,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import { type MachineGeometry, oval, pair, painted, skin, wing } from '@/scene/machines/shapes.ts';

/**
 * NASA X-43A (Hyper-X), in metres: a flat body that makes its own lift, with a scramjet built into its belly. Sizes
 * (3.76 m long, 1.52 m wide, 0.66 m high) and materials (tungsten nose, carbon edges, tiles, metal wings): NASA
 * Dryden Flight Research Center, fact sheet FS-040 about the Hyper-X, and NASA Technical Reports Server, papers
 * 20050175679, 20050175770 and 20110014424 about its flights. The rest is drawn after pictures of the aircraft.
 */

/** Tiles, painted black. */
const TILE: Triple = [0.17, 0.18, 0.21];
const SEAM: Triple = [0.35, 0.37, 0.42];
/** The solid nose. */
const TUNGSTEN: Triple = [0.5, 0.51, 0.55];
const CARBON: Triple = [0.31, 0.3, 0.31];
/** Wings and rudders. */
const METAL: Triple = [0.55, 0.56, 0.6];
const DARK_METAL: Triple = [0.34, 0.35, 0.38];
/** The engine is made of copper, with a coating. */
const ENGINE: Triple = [0.62, 0.5, 0.41];
const ENGINE_EDGE: Triple = [0.82, 0.7, 0.58];
const INSIDE: Triple = [0.08, 0.07, 0.07];
const RED: Triple = [0.85, 0.16, 0.16];
const FLAG_BLUE: Triple = [0.2, 0.3, 0.8];

const TAIL = -1.8;
const NOSE = 1.88;

type Way = (x: number) => number;

/** Straight from one place to the next, with a corner at each. */
const ramps =
  (...points: (readonly [x: number, value: number])[]): Way =>
  (x) => {
    const next = points.findIndex(([place]) => place >= x);
    if (next <= 0) return points[next === 0 ? 0 : points.length - 1][1];
    const [[a, from], [b, to]] = [points[next - 1], points[next]];
    return from + ((to - from) * (x - a)) / (b - a);
  };

/** Half the width at the sharp edge, seen from above: a nose like a shovel that opens to the body. */
const edgeWidth = wayThrough([
  [TAIL, 0.36],
  [-1.2, 0.375],
  [-0.4, 0.38],
  [0.3, 0.365],
  [1, 0.31],
  [1.6, 0.255],
  [1.83, 0.236],
]);
/** The corners of the nose are round. */
const corners: Way = (x) =>
  edgeWidth(x) - (x > 1.83 ? 0.05 * (1 - Math.sqrt(1 - Math.min(1, (x - 1.83) / 0.05) ** 2)) : 0);
const edgeHeight = wayThrough([
  [TAIL, -0.01],
  [-1, -0.035],
  [0, -0.05],
  [1, -0.035],
  [NOSE, -0.02],
]);
/** Half the thickness of the edge. */
const EDGE = 0.009;
const topHeight = wayThrough([
  [TAIL, 0.045],
  [-1.2, 0.082],
  [-0.4, 0.103],
  [0.4, 0.092],
  [1, 0.054],
  [1.5, 0.014],
  [NOSE, -0.006],
]);
const topWidth = wayThrough([
  [TAIL, 0.27],
  [-0.4, 0.255],
  [0.5, 0.245],
  [1.2, 0.235],
  [NOSE, 0.17],
]);
/** Three ramps press the air together before the engine, and one behind it lets it go. */
const bellyHeight = ramps(
  [TAIL, -0.05],
  [-1.3, -0.105],
  [-0.9, -0.165],
  [-0.6, -0.222],
  [0.12, -0.232],
  [0.5, -0.158],
  [1.02, -0.086],
  [NOSE, -0.029],
);
const bellyWidth = wayThrough([
  [TAIL, 0.27],
  [-0.6, 0.255],
  [0.4, 0.25],
  [1.2, 0.225],
  [NOSE, 0.17],
]);

type Line = (x: number) => readonly [y: number, z: number];

const top: Line = (x) => [0, topHeight(x)];
const topSide: Line = (x) => [topWidth(x), topHeight(x) - 0.004];
const upperEdge: Line = (x) => [corners(x) - 0.004, edgeHeight(x) + EDGE];
const edge: Line = (x) => [corners(x), edgeHeight(x)];
const lowerEdge: Line = (x) => [corners(x) - 0.004, edgeHeight(x) - EDGE];
const bellySide: Line = (x) => [bellyWidth(x), bellyHeight(x)];
const belly: Line = (x) => [0, bellyHeight(x)];

/** Joints between tiles: narrow rows of the mesh, which get a colour of their own. */
const JOINTS = [-1.52, -1.22, -0.92, -0.6, -0.28, 0.12, 0.5, 0.78, 1.02, 1.42];
const JOINT = 0.014;
const isJoint = (x: number) => JOINTS.some((joint) => Math.abs(x - joint) < JOINT / 2);
/** Joints along the body, as shares of the way from one line to the next. */
const ACROSS = [0, 0.47, 0.53, 0.97, 1];

const rows = [
  ...JOINTS.flatMap((joint) => [joint - JOINT / 2, joint + JOINT / 2]),
  ...[TAIL, -1.66, -1.37, -1.07, -0.76, -0.44, -0.08, 0.31, 0.64, 0.9, 1.15, 1.28, 1.55, 1.68],
  ...[1.78, 1.83, 1.853, 1.868, 1.876, NOSE],
].sort((a, b) => a - b);

/** The skin between two lines along the left side, with a colour for each place along x and between the lines. */
function strip(
  from: Line,
  to: Line,
  shares: readonly number[],
  color: (x: number, share: number) => Triple,
): BufferGeometry {
  const places = rows.flatMap((x) => {
    const [[y0, z0], [y1, z1]] = [from(x), to(x)];
    return shares.map((s): Triple => [x, y0 + (y1 - y0) * s, z0 + (z1 - z0) * s]);
  });
  const across = shares.length;
  const cells = rows
    .slice(1)
    .flatMap((_, i) => shares.slice(1).map((__, j) => [i, j, i * across + j] as const));
  const index = cells.flatMap(([, , a]) => [
    a,
    a + across,
    a + 1,
    a + 1,
    a + across,
    a + across + 1,
  ]);
  const geometry = painted(places, index, TILE, true);
  const colors = geometry.getAttribute('color');
  cells.forEach(([i, j], cell) => {
    const paint = color((rows[i] + rows[i + 1]) / 2, (shares[j] + shares[j + 1]) / 2);
    for (let k = 0; k < 6; k++) colors.setXYZ(6 * cell + k, ...paint);
  });
  return geometry;
}

/** Tiles are never of quite the same black. */
const shade = (color: Triple, x: number, k: number): Triple => {
  const tile = JOINTS.filter((joint) => joint < x).length;
  const light = 1 + 0.13 * Math.sin(12.9 * tile + 7.7 * k);
  return [color[0] * light, color[1] * light, color[2] * light];
};

/** Tiles with joints between them, a solid nose, and carbon along the front edges. */
const tiles = (k: number, carbonFrom: number) => (x: number, share: number) => {
  if (x < 1.42 && (isJoint(x) || (share > 0.47 && share < 0.53))) return SEAM;
  if (x > 1.42) return x > 1.83 ? CARBON : isJoint(x) ? SEAM : TUNGSTEN;
  if (share > carbonFrom) return SEAM;
  return shade(TILE, x, k + (share > 0.5 ? 1 : 0));
};

const body = (): BufferGeometry[] => [
  ...pair(strip(top, topSide, ACROSS, tiles(1, 0.97))),
  ...pair(strip(topSide, upperEdge, ACROSS, tiles(3, 0.97))),
  // The edge itself, of carbon.
  ...pair(strip(upperEdge, edge, [0, 1], () => CARBON)),
  ...pair(strip(edge, lowerEdge, [0, 1], () => CARBON)),
  ...pair(strip(lowerEdge, bellySide, ACROSS, tiles(5, 0.97))),
  ...pair(strip(bellySide, belly, ACROSS, tiles(7, 2))),
  // The front of the nose, and the flat back.
  sheet(outline(NOSE).reverse(), CARBON),
  sheet(outline(TAIL), DARK_METAL),
  box([0.02, 0.4, 0.045], [TAIL - 0.005, 0, 0], INSIDE),
  ...both((side) => [box([0.03, 0.05, 0.05], [TAIL - 0.005, side * 0.28, 0], METAL)]),
];

/** All corners of the body at one place along x. */
const outline = (x: number): Triple[] => {
  const left = [top, topSide, upperEdge, edge, lowerEdge, bellySide, belly].map((line) => line(x));
  return [
    ...left.map(([y, z]): Triple => [x, y, z]),
    ...left
      .slice(1, -1)
      .reverse()
      .map(([y, z]): Triple => [x, -y, z]),
  ];
};

/** A painted line on the flat top. It can go on beyond its ends, to fill the corner with the next one. */
function stroke(
  from: readonly [number, number],
  to: readonly [number, number],
  wide: number,
  color: Triple,
  beyond = 0,
): BufferGeometry {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const [sx, sy] = [(-dy / long) * (wide / 2), (dx / long) * (wide / 2)];
  const [ax, ay] = [(dx / long) * beyond, (dy / long) * beyond];
  const place = (x: number, y: number): Triple => [x, y, topHeight(x) + 0.008];
  return sheet(
    [
      place(from[0] - ax + sx, from[1] - ay + sy),
      place(from[0] - ax - sx, from[1] - ay - sy),
      place(to[0] + ax - sx, to[1] + ay - sy),
      place(to[0] + ax + sx, to[1] + ay + sy),
    ],
    color,
  );
}

/** The letters N, A and S as strokes, from 0 to 1 along the line and up. */
const LETTERS: Record<string, readonly (readonly [number, number])[]> = {
  N: [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ],
  A: [
    [0, 0],
    [0.5, 1],
    [1, 0],
  ],
  S: [
    [0, 0],
    [1, 0],
    [1, 0.5],
    [0, 0.5],
    [0, 1],
    [1, 1],
  ],
};

/** NASA on the back, to be read from the left side. */
const lettering = (): BufferGeometry[] =>
  [...'NASA'].flatMap((letter, k) => {
    const place = ([across, up]: readonly [number, number]) =>
      [0.02 - k * 0.2 - across * 0.13, 0.09 - up * 0.18] as const;
    const line = LETTERS[letter];
    return line.slice(1).map((to, i) => stroke(place(line[i]), place(to), 0.032, WHITE, 0.014));
  });

/** A lid that can be opened, with screws in its corners. */
const lid = (x: number, y: number, long: number, wide: number): BufferGeometry[] => {
  const [a, b, c, d] = [x - long / 2, x + long / 2, y - wide / 2, y + wide / 2];
  return [
    stroke([a, c], [b, c], 0.01, SEAM),
    stroke([a, d], [b, d], 0.01, SEAM),
    stroke([a, c], [a, d], 0.01, SEAM),
    stroke([b, c], [b, d], 0.01, SEAM),
    ...[a + 0.03, b - 0.03].flatMap((along) =>
      [c + 0.025, d - 0.025].map((across) =>
        stroke([along - 0.007, across], [along + 0.007, across], 0.014, METAL),
      ),
    ),
  ];
};

/** Holes that measure the pressure along the middle, and two flat antennas behind them. */
const sensors = (): BufferGeometry[] => [
  ...Array.from({ length: 7 }, (_, k) => 0.88 + k * 0.085).map((x) =>
    stroke([x - 0.008, 0], [x + 0.008, 0], 0.016, METAL),
  ),
  ...[0.075, -0.075].flatMap((y) => [
    stroke([0.3, y], [0.21, y], 0.075, DARK_METAL),
    stroke([0.285, y], [0.225, y], 0.045, METAL),
  ]),
];

const CENTRE_OF_WING = -1.38;

/** The whole wing turns, on a shaft from the body. */
const wings = (): BufferGeometry[] => [
  ...pair(
    wing(
      [
        { at: [-0.95, 0.402, -0.034], chord: 0.8, thick: 0.036 },
        { at: [-0.97, 0.42, -0.034], chord: 0.778, thick: 0.035 },
        { at: [-1.13, 0.566, -0.034], chord: 0.594, thick: 0.03 },
        { at: [-1.145, 0.58, -0.034], chord: 0.576, thick: 0.03 },
        { at: [-1.325, 0.745, -0.034], chord: 0.366, thick: 0.02 },
        { at: [-1.35, 0.76, -0.034], chord: 0.335, thick: 0.014 },
      ],
      (x, y) => {
        // The front edge is of carbon.
        const behind = -0.95 - (y - 0.402) * 1.105 - x;
        if (behind < 0.07 - (y - 0.4) * 0.09) return CARBON;
        return y > 0.566 && y < 0.58 ? DARK_METAL : METAL;
      },
      { thickest: 0.55, back: 0.35 },
    ),
  ),
  ...both((side) => [
    tube('y', 0.1, 0.07, [CENTRE_OF_WING, side * 0.38, -0.034], DARK_METAL),
    // The flat side of the body beside the wing.
    solid(
      [
        [-0.84, side * 0.36, -0.034],
        ...[-0.98, -1.72].flatMap((x): Triple[] => [
          [x, side * 0.388, -0.06],
          [x, side * 0.388, 0],
          [x, side * 0.33, 0.03],
          [x, side * 0.33, -0.075],
        ]),
        [-1.79, side * 0.35, -0.02],
      ],
      CARBON,
    ),
  ]),
];

/** The upright tails, each with a rudder behind it. */
const FIN = 0.315;
const tails = (): BufferGeometry[] => [
  ...pair(
    wing(
      [
        { at: [-0.86, FIN, 0.02], chord: 0.72, thick: 0.038 },
        { at: [-1.09, FIN, 0.19], chord: 0.49, thick: 0.034 },
        { at: [-1.1, FIN, 0.2], chord: 0.48, thick: 0.034 },
        { at: [-1.27, FIN, 0.317], chord: 0.31, thick: 0.028 },
        { at: [-1.3, FIN, 0.325], chord: 0.28, thick: 0.02 },
      ],
      (x, _, z) => {
        const behind = -0.86 - (z - 0.02) * 1.36 - x;
        if (behind < 0.055) return CARBON;
        return z > 0.19 && z < 0.2 ? SEAM : TILE;
      },
      { thickest: 0.6, back: 0.9, up: [0, 1, 0] },
    ),
  ),
  // Rudders of bare metal, on a hinge.
  ...pair(
    wing(
      [
        { at: [-1.6, FIN, 0.062], chord: 0.28, thick: 0.034 },
        { at: [-1.6, FIN, 0.31], chord: 0.24, thick: 0.026 },
        { at: [-1.6, FIN, 0.322], chord: 0.22, thick: 0.02 },
      ],
      METAL,
      { thickest: 0.2, back: 0.3, up: [0, 1, 0] },
    ),
  ),
  ...both((side) => [
    beam([-1.59, side * FIN, 0.03], [-1.59, side * FIN, 0.318], 0.022, DARK_METAL),
    // The foot of the tail.
    solid(
      [
        [-0.8, side * FIN, 0.02],
        [-0.92, side * (FIN - 0.035), 0.055],
        [-0.92, side * (FIN + 0.03), 0.03],
        [-1.76, side * (FIN - 0.035), 0.052],
        [-1.76, side * (FIN + 0.03), 0.03],
        [-1.78, side * FIN, 0],
        [-0.9, side * FIN, 0],
      ],
      DARK_METAL,
    ),
    ...flag(side),
  ]),
];

/** The flag on the outside of a tail, with the stars ahead. */
const flag = (side: 1 | -1): BufferGeometry[] => {
  const [front, back, low, high] = [-1.24, -1.44, 0.1, 0.215];
  const stripe = (high - low) / 7;
  const field = (
    from: number,
    to: number,
    bottom: number,
    top: number,
    up: number,
    color: Triple,
  ) =>
    sheet(
      [
        [from, bottom],
        [from, top],
        [to, top],
        [to, bottom],
      ].map(([x, z]): Triple => [x, side * (FIN + 0.026 + up), z]),
      color,
    );
  return [
    ...Array.from({ length: 7 }, (_, k) =>
      field(front, back, low + k * stripe, low + (k + 1) * stripe, 0, k % 2 ? WHITE : RED),
    ),
    field(front, front - 0.085, high - 4 * stripe, high, 0.008, FLAG_BLUE),
  ];
};

/** The scramjet: a flat box, open at both ends, that hangs from the belly. */
const COWL = -0.33;
const LIP = 0.07;
const ENGINE_BACK = -0.64;
const engine = (): BufferGeometry[] => [
  // The door in front, which opens for the few seconds of the test, and the floor behind it.
  solid(
    [0.24, -0.24].flatMap((y): Triple[] => [
      [LIP, y, COWL + 0.01],
      [-0.03, y, COWL + 0.02],
      [-0.03, y, COWL],
      [-0.13, y, COWL + 0.02],
      [-0.13, y, COWL],
    ]),
    ENGINE_EDGE,
  ),
  solid(
    [0.24, -0.24].flatMap((y): Triple[] => [
      [-0.142, y, COWL + 0.02],
      [-0.142, y, COWL],
      [-0.52, y, COWL + 0.02],
      [-0.52, y, COWL],
      [ENGINE_BACK, y, COWL + 0.014],
    ]),
    ENGINE,
  ),
  ...[-0.26, -0.39, -0.52].map((x) => box([0.018, 0.49, 0.014], [x, 0, COWL], ENGINE_EDGE)),
  ...both((side) => [
    // The walls, which lean back from the body to the lip.
    solid(
      [0.232, 0.248].flatMap((y): Triple[] => [
        [0.36, side * y, bellyHeight(0.36) + 0.01],
        [LIP, side * y, COWL + 0.01],
        [-0.03, side * y, COWL + 0.004],
        [-0.52, side * y, COWL + 0.004],
        [ENGINE_BACK, side * y, COWL + 0.014],
        [-0.76, side * y, bellyHeight(-0.76) + 0.01],
      ]),
      ENGINE,
    ),
    beam([0.35, side * 0.24, -0.192], [LIP, side * 0.24, COWL + 0.012], 0.02, ENGINE_EDGE),
    beam([-0.02, side * 0.25, COWL + 0.01], [-0.6, side * 0.25, COWL + 0.012], 0.02, ENGINE_EDGE),
    ...[-0.13, -0.26, -0.39, -0.52].map((x) =>
      box([0.018, 0.022, 0.1], [x, side * 0.247, COWL + 0.055], ENGINE_EDGE),
    ),
    // Dark inside.
    sheet(
      [
        [LIP - 0.03, side * 0.222, COWL + 0.03],
        [ENGINE_BACK + 0.03, side * 0.222, COWL + 0.03],
        [ENGINE_BACK + 0.03, side * 0.222, -0.22],
        [LIP - 0.03, side * 0.222, -0.22],
      ],
      INSIDE,
    ),
  ]),
  box([0.6, 0.45, 0.004], [-0.28, 0, COWL + 0.03], INSIDE),
  box([0.3, 0.45, 0.12], [-0.27, 0, -0.26], INSIDE),
  // Small teeth across the first ramp, which stir the air near the skin.
  ...Array.from({ length: 11 }, (_, k) => {
    const y = (k - 5) * 0.038;
    const z = bellyHeight(1.16);
    return solid(
      [
        [1.2, y, z + 0.004],
        [1.13, y + 0.012, z - 0.014],
        [1.13, y - 0.012, z - 0.014],
        [1.13, y, z + 0.01],
      ],
      METAL,
    );
  }),
];

/** Light that has a colour of its own at each corner, so that it can fade away. */
function shining(geometry: BufferGeometry, light: (x: number, y: number, z: number) => Triple) {
  const [place, color] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
  for (let i = 0; i < place.count; i++) {
    color.setXYZ(i, ...light(place.getX(i), place.getY(i), place.getZ(i)));
  }
  return geometry;
}

/** Where the flame begins, inside the engine. */
const FIRE = ENGINE_BACK + 0.11;

/** Hot gas from the scramjet, pressed flat against the ramp behind it, and weaker at its sides. */
function flame(share: number, long: number, color: Triple): BufferGeometry {
  const wide = 0.42 * share;
  const sections = [0, 0.1, 0.25, 0.45, 0.7, 1].map((s) => {
    const x = FIRE - long * s;
    const high = (0.075 + 0.05 * Math.sin(Math.PI * s)) * share * (1 - 0.6 * s);
    const z = Math.min(-0.27, bellyHeight(x) - 0.075) * (1 - s) + (bellyHeight(x) - 0.04) * s;
    return oval({ x, z, wide: wide * (1 - 0.3 * s ** 2), high, square: 3 }, 24);
  });
  return shining(skin(sections, WHITE, { closed: false, between: 2 }), (x, y) => {
    const along = Math.max(0, 1 - (FIRE - x) / long) ** 1.5;
    const light = along * (1 - 0.85 * Math.min(1, Math.abs(2 * y) / wide) ** 2);
    return [color[0] * light, color[1] * light, color[2] * light];
  });
}

const HOT: Triple = [1, 0.3, 0.05];

/** The shine of a hot edge: brightest on a line just before it, and gone at both ends and a few centimetres away. */
function hotEdge(line: readonly Triple[], strength: number): BufferGeometry {
  const ways = line.map((_, i) => {
    const [from, to] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    // Away from the body, for a line that goes back along the left side.
    return [dy / long, -dx / long] as const;
  });
  const beside = (i: number, away: number, up: number): Triple => [
    line[i][0] + ways[i][0] * away,
    line[i][1] + ways[i][1] * away,
    line[i][2] + up,
  ];
  const places = line.flatMap((_, i) => [
    beside(i, 0.01, 0),
    beside(i, 0.036, 0),
    beside(i, -0.016, 0.026),
    beside(i, -0.016, -0.026),
  ]);
  const index = line.slice(1).flatMap((_, i) =>
    [1, 2, 3].flatMap((k) => {
      const a = 4 * i;
      return [a, a + 4, a + k, a + k, a + 4, a + 4 + k];
    }),
  );
  // Bright on the middle line only: the first of each four corners.
  const mesh = painted(places, index, WHITE);
  const color = mesh.getAttribute('color');
  index.forEach((corner, i) => {
    const end = corner === 0 || corner === places.length - 4;
    const light = corner % 4 === 0 && !end ? strength : 0;
    color.setXYZ(i, HOT[0] * light, HOT[1] * light, HOT[2] * light);
  });
  return mesh;
}

const glow = (): BufferGeometry[] => {
  const side = [1.05, 1.5, 1.65, 1.75, 1.83, 1.855, 1.872, NOSE].map((x): Triple => [
    x,
    ...edge(x),
  ]);
  const nose: Triple[] = [...side.map(([x, y, z]): Triple => [x, -y, z]), ...side.reverse()];
  return [
    flame(1, 1.1, [0.012, 0.022, 0.06]),
    flame(0.75, 0.8, [0.014, 0.025, 0.06]),
    flame(0.5, 0.55, [0.03, 0.045, 0.08]),
    flame(0.28, 0.36, [0.06, 0.075, 0.1]),
    hotEdge(nose, 0.42),
    ...pair(
      hotEdge(
        [
          [-0.955, 0.405, -0.034],
          [-0.99, 0.437, -0.034],
          [-1.29, 0.713, -0.034],
          [-1.335, 0.753, -0.034],
        ],
        0.36,
      ),
    ),
  ];
};

export const x43 = (): MachineGeometry => ({
  ...build([
    ...body(),
    ...lettering(),
    ...lid(-1.3, 0, 0.3, 0.26),
    ...lid(0.62, 0, 0.18, 0.24),
    ...sensors(),
    ...wings(),
    ...tails(),
    ...engine(),
  ]),
  glow: mergeGeometries(glow()),
});
