import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  cover,
  frame,
  type MachineGeometry,
  painted,
  pair,
  type Point,
  straight,
  type Surface,
} from '@/scene/machines/shapes.ts';
import { beam, build, lathe, type Triple } from '@/scene/parts/craft.ts';

/**
 * The upper stage of SpaceX Starship, Block 3, in metres, with its flaps spread and three vacuum engines burning. The
 * bare steel is up, and the side with the tiles, which meets the air first on the way home, is down.
 *
 * 9 m wide, three engines that turn in the middle and three for the vacuum around them, hexagonal tiles, and 140 degrees
 * between the front flaps: Wikipedia, "SpaceX Starship". Length, rings, and the size and place of the flaps, docking
 * ports, door, pins, cable covers and the edge of the tiles: spacecraft-models/starship on GitHub, "dimensions.md",
 * where most of them were measured on photographs of ships 39 and 40, some only to within half a metre. Antennas in the
 * nose and two plates for the fuel: NASASpaceflight, "Ship 39 moving through preflight test objectives". White tiles:
 * Spaceflight Now, 12 May 2026. The inside of the skirt is a guess, and so is which way its two triangles of engines
 * point, because no picture was found that shows them from behind.
 */

const LENGTH = 52.1;
const RADIUS = 4.5;
/** The straight part is made of rings of steel, all of one height. */
const RING = 1.83;
const RINGS = 21;
/** Places along the ship are counted from the tip of the nose. */
const at = (station: number): number => LENGTH / 2 - station;
/** How far the pointed part reaches back. */
const NOSE = LENGTH - RINGS * RING;
/** The place of a weld, counted from the back end. */
const weld = (rings: number): number => LENGTH - rings * RING;

const STEEL: Triple = [0.56, 0.58, 0.635];
const BRIGHT: Triple = [0.8, 0.82, 0.87];
const SEAM: Triple = [0.3, 0.31, 0.35];
const DULL: Triple = [0.42, 0.43, 0.47];
const TILE: Triple = [0.185, 0.172, 0.164];
const PAINTED: Triple = [0.74, 0.73, 0.71];
const GAP: Triple = [0.07, 0.066, 0.066];
const DARK: Triple = [0.09, 0.09, 0.105];
const SOOT: Triple = [0.24, 0.225, 0.22];
const COPPER: Triple = [0.5, 0.4, 0.34];
const ORANGE: Triple = [0.9, 0.45, 0.14];

const tinted = (color: Triple, light: number): Triple => [
  color[0] * light,
  color[1] * light,
  color[2] * light,
];

/** Always the same number from 0 to 1 for a whole number. */
const chance = (k: number): number => {
  const value = Math.sin(k * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

const steps = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

// The body

/** The nose is a part of a circle that ends straight at the rings, with a ball as its tip. */
const TIP = 0.85;
const TIP_AT = NOSE - TIP;
const CURVE = (TIP_AT ** 2 + RADIUS ** 2 - TIP ** 2) / (2 * (RADIUS - TIP));

/** Radius at a place, and how far the skin looks ahead there. */
function profile(station: number): readonly [radius: number, lean: number] {
  const ahead = NOSE - station;
  if (ahead <= 0) return [RADIUS, 0];
  if (ahead > (TIP_AT * CURVE) / (CURVE - TIP)) {
    const lean = Math.asin(Math.min(1, (ahead - TIP_AT) / TIP));
    return [TIP * Math.cos(lean), lean];
  }
  return [Math.sqrt(CURVE ** 2 - ahead ** 2) - CURVE + RADIUS, Math.asin(ahead / CURVE)];
}

/** By the place along the ship, and by the way around it from the top to the right, as long as it is on the rings. */
const body: Surface = (station, around, lift) => {
  const [radius, lean] = profile(station);
  const turn = around / RADIUS;
  const out = radius + lift * Math.cos(lean);
  return [at(station) + lift * Math.sin(lean), -out * Math.sin(turn), out * Math.cos(turn)];
};

const degrees = (turn: number): number => (turn * Math.PI * RADIUS) / 180;

/** Up to here the tip is covered all around. */
const TIP_END = 1.05;
/**
 * Where the tiles begin, in degrees from the top, for each part of the hull: they reach farther up beside the nose and
 * at the back flaps, with a step in between.
 */
const EDGES: readonly (readonly Point[])[] = [
  [
    [TIP_END, 38],
    [3, 52],
    [5.6, 52],
    [12.6, 52],
  ],
  [
    [12.6, 75],
    [36.6, 74],
  ],
  [
    [36.6, 57],
    [49.8, 57],
  ],
  [
    [49.8, 72],
    [LENGTH, 72],
  ],
];

const edgeAt = (edge: readonly Point[], station: number): number => {
  let i = 1;
  while (i < edge.length - 1 && edge[i][0] < station) i++;
  const [[s0, e0], [s1, e1]] = [edge[i - 1], edge[i]];
  return e0 + ((e1 - e0) * (station - s0)) / (s1 - s0);
};

/** Welds around the hull: between the parts of the nose, and between the rings. */
const NOSE_WELDS = [1.6, 5, 9.3, NOSE];
const WELDS = [...NOSE_WELDS, ...steps(RINGS - 1, 1, RINGS - 2).map(weld)];
/** Where the skin has corners, on one part of the hull. */
const rowsOf = (edge: readonly Point[]): number[] => {
  const [from, to] = [edge[0][0], edge[edge.length - 1][0]];
  const all = [
    ...[1.3, 2.2, 3, 3.9, 6, 7.1, 8.2, 10.4, 11.5],
    ...[...WELDS, ...steps(0.5, RINGS - 0.5, RINGS - 1).map(weld)],
  ];
  const between = all.filter((station) => station > from + 0.01 && station < to - 0.01);
  // A little below the next part, so that no gap shows between them.
  return [from, ...between.sort((a, b) => a - b), Math.min(LENGTH, to + 0.03)];
};

/** Thin steel is never quite even, and shows a dim, bent picture of what is around it: bands along the ship. */
function polished(geometry: BufferGeometry): BufferGeometry {
  const [place, normal, color] = ['position', 'normal', 'color'].map(
    (name) => geometry.getAttribute(name).array,
  );
  for (let i = 0; i < place.length; i += 3) {
    const [x, y, z] = [place[i], place[i + 1], place[i + 2]];
    const turn = Math.atan2(y, z);
    const light = 1 + 0.2 * Math.cos(5.3 * turn + 0.7) + 0.09 * Math.cos(13 * turn);
    for (let k = 0; k < 3; k++) color[i + k] *= light;
    const ahead = 0.05 * Math.sin(5.1 * x + 3 * turn) + 0.04 * Math.sin(2.3 * x - 11 * turn);
    const aside = 0.06 * Math.sin(3.7 * x + 7 * turn) + 0.05 * Math.sin(1.9 * x - 5 * turn);
    normal[i] += ahead;
    normal[i + 1] += aside * Math.cos(turn);
    normal[i + 2] -= aside * Math.sin(turn);
    const long = Math.hypot(normal[i], normal[i + 1], normal[i + 2]);
    for (let k = 0; k < 3; k++) normal[i + k] /= long;
  }
  return geometry;
}

/** Short lines on the hull, all at once. */
function strokes(
  lines: readonly (readonly [Point, Point])[],
  width: number,
  color: Triple,
  lift = 0.018,
): BufferGeometry {
  const places = lines.flatMap(([[u0, v0], [u1, v1]]) => {
    const half = width / 2 / Math.hypot(u1 - u0, v1 - v0);
    const [du, dv] = [half * (v1 - v0), half * (u1 - u0)];
    return [
      body(u0 - du, v0 + dv, lift),
      body(u0 + du, v0 - dv, lift),
      body(u1 - du, v1 + dv, lift),
      body(u1 + du, v1 - dv, lift),
    ];
  });
  const index = lines.flatMap((_, i) => [0, 1, 2, 2, 1, 3].map((k) => 4 * i + k));
  return painted(places, index, color, true);
}

/** By the place along the ship and the share of the way from the top to the tiles, on both sides. */
const lee =
  (edge: readonly Point[]): Surface =>
  (station, share, lift) =>
    body(station, degrees(share * (edgeAt(edge, station) + 0.4)), lift);

/** The bare half. Each ring comes from another roll, and shines a little differently. */
function steelSide(): BufferGeometry[] {
  const shares = steps(-1, 1, 20);
  const plates = EDGES.map((edge) =>
    cover(lee(edge), rowsOf(edge), shares, (x) => {
      const plate = WELDS.findIndex((place) => place > LENGTH / 2 - x);
      return tinted(STEEL, 0.76 + 0.4 * chance(plate + 40));
    }),
  );
  const seams = painted(
    WELDS.flatMap((place) => {
      const surface = lee(EDGES.find((edge) => edge[edge.length - 1][0] > place)!);
      return [place - 0.06, place + 0.06].flatMap((side) =>
        shares.map((share) => surface(side, share, 0.015)),
      );
    }),
    WELDS.flatMap((_, k) =>
      shares.slice(1).flatMap((__, i) => {
        const a = 2 * k * shares.length + i;
        return [a, a + shares.length, a + 1, a + 1, a + shares.length, a + shares.length + 1];
      }),
    ),
    SEAM,
    true,
  );
  // Each ring is closed by a weld along the ship, never two in one line. The nose is made of long petals.
  const along = strokes(
    WELDS.slice(3).map((from, i) => {
      const place = degrees(100 * chance(i + 7) - 50);
      return [
        [from, place],
        [from + RING, place],
      ];
    }),
    0.05,
    SEAM,
  );
  const petals = NOSE_WELDS.slice(0, -1).flatMap((from, i) =>
    steps(-3 - (i % 2) / 2, 3 + (i % 2) / 2, 6 + (i % 2))
      .map((k) => degrees(k * 22))
      .filter((place) => Math.abs(place) < degrees(edgeAt(EDGES[0], from) - 2))
      .map((place) =>
        straight(body, [from, place], [NOSE_WELDS[i + 1], place], 0.05, SEAM, 1.1, 0.018),
      ),
  );
  return [...plates.map(polished), seams, along, ...petals];
}

/** Dark steel below the tiles, which shows in the gaps between them. */
const darkSide = (): BufferGeometry[] => [
  ...EDGES.map((edge) =>
    cover(
      (station, share, lift) => {
        const start = edgeAt(edge, station) - 0.3;
        return body(station, degrees(start + share * (360 - 2 * start)), lift);
      },
      // Nothing bends on the straight part.
      rowsOf(edge).filter((row, i, all) => row <= NOSE || i === 0 || i === all.length - 1),
      steps(0, 1, 24),
      GAP,
      0.012,
    ),
  ),
  cover(
    body,
    [0, 0.07, 0.2, 0.4, 0.7, TIP_END + 0.02],
    steps(0, degrees(360), 24),
    tinted(TILE, 0.95),
    0.03,
  ),
];

// The tiles

/** How far a place is on the inner side of a line from one corner of a border to the next. */
const depthOf = ([u, v]: Point, [u0, v0]: Point, [u1, v1]: Point): number =>
  ((u1 - u0) * (v - v0) - (v1 - v0) * (u - u0)) / Math.hypot(u1 - u0, v1 - v0);

/** The part of a shape inside a border without hollows, both of them turning the same way (Sutherland, Hodgman). */
function within(shape: readonly Point[], border: readonly Point[]): readonly Point[] {
  let left = shape;
  border.forEach((from, i) => {
    const to = border[(i + 1) % border.length];
    left = left.flatMap((here, k): Point[] => {
      const next = left[(k + 1) % left.length];
      const [a, b] = [depthOf(here, from, to), depthOf(next, from, to)];
      const kept: Point[] = a >= 0 ? [here] : [];
      if (a * b >= 0) return kept;
      const t = a / (a - b);
      return [...kept, [here[0] + t * (next[0] - here[0]), here[1] + t * (next[1] - here[1])]];
    });
  });
  return left;
}

/** The real ones are about 0.25 m wide. Nobody would see those from afar, and there are 18,000 of them. */
const WIDE = 0.7;
/** From one row to the next, and how much of its place a tile fills. */
const ROW = WIDE * (Math.sqrt(3) / 2);
const FILLED = 0.91;

/** Corners of a tile, as shares of the way to the next row and to the next tile. */
const HEXAGON: readonly Point[] = [
  [2 / 3, 0],
  [1 / 3, 1 / 2],
  [-1 / 3, 1 / 2],
  [-2 / 3, 0],
  [-1 / 3, -1 / 2],
  [1 / 3, -1 / 2],
];

/** Rows of flat tiles on a part of a surface, cut off at its border. */
function tiled(
  surface: Surface,
  border: readonly Point[],
  { wide = WIDE, row = ROW, lift = 0.02 } = {},
): BufferGeometry {
  const [us, vs] = [border.map(([u]) => u), border.map(([, v]) => v)];
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const [places, normals, colors]: number[][] = [[], [], []];
  for (let i = 0; u0 + (i - 1) * row < u1; i++) {
    for (let j = 0; v0 + (j - 0.5) * wide < v1; j++) {
      const [u, v] = [u0 + i * row, v0 + (j + (i % 2) / 2) * wide];
      const corners = HEXAGON.map(([a, b]): Point => [u + a * row * FILLED, v + b * wide * FILLED]);
      // Only those at the border have to be cut.
      let near = Infinity;
      for (let k = 0; k < border.length; k++) {
        near = Math.min(near, depthOf([u, v], border[k], border[(k + 1) % border.length]));
      }
      if (near < -wide) continue;
      const cut = near > wide ? corners : within(corners, border);
      const tile = cut.map(([a, b]) => surface(a, b, lift));
      if (tile.length < 3) continue;
      const luck = chance(i * 131 + j * 17 + u0 * 7);
      // No two lie quite level.
      const [on, off] = [surface(u, v, 0), surface(u + 0.16 * luck - 0.08, v, 1)];
      const normal: Triple = [off[0] - on[0], off[1] - on[1], off[2] - on[2]];
      // A few are new, and some were painted white, as targets for the cameras of the satellites that it drops.
      const shade = luck > 0.996 ? PAINTED : tinted(TILE, luck > 0.982 ? 1.9 : 0.8 + 0.4 * luck);
      for (let k = 1; k < tile.length - 1; k++) {
        for (const corner of [tile[0], tile[k], tile[k + 1]]) {
          places.push(corner[0], corner[1], corner[2]);
          normals.push(normal[0], normal[1], normal[2]);
          colors.push(shade[0], shade[1], shade[2]);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** On the nose fewer tiles go around where it is thinner, so that they stay as large. */
const shieldBeside = (edge: readonly Point[]): BufferGeometry[] =>
  edge.slice(1).map(([to, e1], i) => {
    const [from, e0] = edge[i];
    const [radius, lean] = profile((from + to) / 2);
    const around = Math.round((2 * Math.PI * radius) / WIDE);
    const count = Math.round((to - from) / (ROW * Math.cos(lean)));
    return tiled(
      body,
      [
        [from, degrees(e0)],
        [to, degrees(e1)],
        [to, degrees(360 - e1)],
        [from, degrees(360 - e0)],
      ],
      {
        ...{ wide: degrees(360) / around, row: (to - from) / count },
        // Flat tiles on a round hull: their middle has to be above it, too.
        lift: 0.022 + WIDE ** 2 / (8 * radius),
      },
    );
  });

const heatShield = (): BufferGeometry[] => EDGES.flatMap(shieldBeside);

// The flaps

/** A flap on the right. It turns around a line along the hull. */
interface Flap {
  /** Corners by the place along the ship and the way out from the hinge: in front, outside, and back. */
  outline: readonly Point[];
  /** Ends of the hinge, and how far around the hull it is, in degrees from the top. */
  hinge: Point;
  turn: number;
  /** Which way it points, in degrees from the top. */
  spread: number;
  /** At the hinge and at its outer edge. */
  thick: Point;
  /** Round covers that keep the hot gas away from the hinge: from where to where, and their radius. */
  covers: readonly Triple[];
  /** Whether the upper side is bare steel. */
  bare?: boolean;
}

/** Smaller than on the first ships, and turned to the side away from the heat: 136 degrees from one to the other. */
const FRONT_FLAP: Flap = {
  outline: [
    [3.5, 0],
    [7.7, 3.95],
    [9.7, 3.45],
    [8.8, 0],
  ],
  hinge: [3.5, 8.8],
  turn: 82,
  spread: 68,
  thick: [0.36, 0.3],
  covers: [
    [3.3, 8.9, 0.2],
    [4, 4.8, 0.3],
    [5.6, 7, 0.42],
    [7.8, 8.6, 0.32],
  ],
  bare: true,
};
const BACK_FLAP: Flap = {
  outline: [
    [37.1, 0],
    [43.5, 4],
    [50.7, 4],
    [51.2, 0],
  ],
  hinge: [37.1, 51.2],
  turn: 90,
  spread: 90,
  thick: [0.7, 0.35],
  covers: [[35.4, 51.4, 0.45]],
};

function flap({ outline, hinge, turn, spread, thick, covers, bare }: Flap): BufferGeometry[] {
  const [start, end] = hinge.map((station) => body(station, degrees(turn), 0));
  const angle = (spread * Math.PI) / 180;
  const out: Point = [-Math.sin(angle), Math.cos(angle)];
  const up: Point = [Math.cos(angle), Math.sin(angle)];
  const line = (station: number): Triple => {
    const t = (station - hinge[0]) / (hinge[1] - hinge[0]);
    return [at(station), start[1] + (end[1] - start[1]) * t, start[2] + (end[2] - start[2]) * t];
  };
  const reach = Math.max(...outline.map(([, way]) => way));
  /** By the way out, and by the height as a share of half the thickness there. */
  const place = (station: number, way: number, share: number, lift = 0): Triple => {
    const [x, y, z] = line(station);
    const half = (thick[0] + ((thick[1] - thick[0]) * way) / reach) / 2;
    const height = share * half + Math.sign(share) * lift;
    return [x, y + way * out[0] + height * up[0], z + way * out[1] + height * up[1]];
  };
  const top: Surface = (u, v, lift) => place(u, v, 1, lift);
  const below: Surface = (u, v, lift) => place(u, -v, -1, lift);

  const [mu, mv] = [0, 1].map((k) => outline.reduce((sum, corner) => sum + corner[k], 0) / 4);
  /** The outline, but smaller. */
  const inner = (share: number): Point[] =>
    outline.map(([u, v]) => [mu + (u - mu) * share, mv + (v - mv) * share]);
  const under = (share: number): Point[] => inner(share).map(([u, v]) => [u, -v]);
  // From the lower side around the edge to the upper side.
  const rings = [
    [0.94, -1],
    [0.985, -0.7],
    [1, 0],
    [0.985, 0.7],
    [0.94, 1],
  ].map(([size, share]) => inner(size).map(([u, v]) => place(u, v, share)));
  const edge = rings.slice(1).flatMap((_, r) =>
    [0, 1, 2, 3].flatMap((i) => {
      const [a, b] = [4 * r + i, 4 * r + ((i + 1) % 4)];
      return [a, a + 4, b, b, a + 4, b + 4];
    }),
  );
  /** By the share of the way from the front to the back, and from the hinge to the outer edge. */
  const [a, b, c, d] = inner(0.94);
  const plate: Surface = (along, way, lift) => {
    const mix = (k: 0 | 1) =>
      (1 - way) * (a[k] + (d[k] - a[k]) * along) + way * (b[k] + (c[k] - b[k]) * along);
    return top(mix(0), mix(1), lift);
  };
  return [
    painted(rings.flat(), edge, TILE),
    painted(rings[0], [0, 1, 2, 0, 2, 3], GAP),
    tiled(below, under(0.97)),
    ...(bare
      ? [
          polished(cover(plate, steps(0, 1, 5), steps(0, 1, 6), STEEL)),
          ...steps(0.08, 0.92, 6).map((t) =>
            cover(plate, [t - 0.008, t + 0.008], [0.02, 0.97], SEAM, 0.02),
          ),
        ]
      : [painted(rings[4], [0, 2, 1, 0, 3, 2], GAP), tiled(top, inner(0.97).reverse())]),
    ...covers.map((cover) => hingeCover(line, cover)),
  ];
}

/** Pointed in front and round at its back end. */
function hingeCover(line: (station: number) => Triple, [from, to, radius]: Triple): BufferGeometry {
  const nose = Math.min(1.9, (to - from) / 3);
  const sections = [
    [from, 0],
    [from + 0.05 * nose, 0.2],
    [from + 0.4 * nose, 0.7],
    [from + nose, 1],
    [to - 0.25, 1],
    [to - 0.02, 0.75],
    [to, 0],
  ];
  return cover(
    (i, turn) => {
      const [station, share] = sections[i];
      const [x, y, z] = line(station);
      const [a, b] = [
        y - radius * share * Math.sin(turn),
        z + 1.2 * radius * share * Math.cos(turn),
      ];
      // What would be inside the hull lies just below its skin instead.
      const push = Math.max(1, (profile(station)[0] - 0.05) / Math.hypot(a, b));
      return [x, a * push, b * push];
    },
    sections.map((_, i) => i),
    steps(0, 2 * Math.PI, 16),
    tinted(TILE, 1.05),
  );
}

// The bare side

/** Puts something that points along x upright on the hull. Its z then points to the back. */
function mounted(part: BufferGeometry, station: number, turn: number): BufferGeometry {
  const [, lean] = profile(station);
  return part
    .rotateY(lean - Math.PI / 2)
    .rotateX((turn * Math.PI) / 180)
    .translate(...body(station, degrees(turn), 0));
}

/** Round things are on both sides of the middle, unless there is only one of them. */
const bothSides = (turn: number): number[] => [-turn, turn];

/** A short pipe that ends in the skin with a rim: a small jet or a vent. */
function port(station: number, turn: number, radius: number): BufferGeometry {
  const sides = radius > 0.3 ? 20 : 10;
  return mounted(
    mergeGeometries([
      lathe(
        [
          [-0.05, radius],
          [0.06, radius],
          [0.07, 0.72 * radius],
          [0.02, 0.68 * radius],
        ],
        BRIGHT,
        sides,
      ),
      lathe(
        [
          [0.02, 0.68 * radius],
          [0.015, 0],
        ],
        DARK,
        sides,
      ),
    ]),
    station,
    turn,
  );
}

/** Four cones that catch the probes of another ship. All look straight up, wherever they are on the round hull. */
function dockingPorts(): BufferGeometry[] {
  const radius = 0.41;
  const housing = mergeGeometries([
    lathe(
      [
        [-0.95, radius],
        [-0.03, radius],
        [0, radius - 0.03],
        [0, 0.32],
      ],
      BRIGHT,
      24,
    ),
    lathe(
      [
        [0, 0.32],
        [-0.4, 0.07],
        [-0.4, 0],
      ],
      DULL,
      24,
    ),
  ]).rotateY(-Math.PI / 2);
  return [
    [17.6, 40],
    [49.55, 24],
  ].flatMap(([station, turn]) =>
    bothSides(turn).map((side) => {
      const y = RADIUS * Math.sin((side * Math.PI) / 180);
      const foot = Math.sqrt(RADIUS ** 2 - (Math.abs(y) + radius) ** 2);
      return housing.clone().translate(at(station), y, foot + 0.75);
    }),
  );
}

/** Two of them run along the ship, so many degrees from the top. */
const RACEWAY = 15;

/** A long low cover over cables and pipes. Its ends slope down to the skin. */
const conduit = ([from, to]: Point, turn: number, wide: number, high: number): BufferGeometry =>
  cover(
    (station, k, lift) => {
      const aside = [-0.5, -0.42, 0.42, 0.5][k] * wide;
      const up = station > from && station < to && k > 0 && k < 3 ? high : -0.02;
      return body(station, degrees(turn) + aside, up + lift);
    },
    [from, from + 0.3, ...steps(from + 0.3, to - 0.12, 4).slice(1), to],
    [0, 1, 2, 3],
    BRIGHT,
  );

/** A flat thing on the skin: how far it reaches along the ship, and around it in degrees. */
const patch = ([from, to]: Point, [left, right]: Point, color: Triple, lift: number) =>
  cover(
    body,
    [from, to],
    steps(degrees(left), degrees(right), Math.ceil((right - left) / 6)),
    color,
    lift,
  );

/** A row of narrow slots next to each other, up to so many degrees from the top. */
const slots = ([from, to]: Point, widest: number, count: number, color: Triple): BufferGeometry =>
  strokes(
    steps(-widest, widest, count)
      // The covers of the cables lie over some of them.
      .filter((turn) => Math.abs(Math.abs(turn) - RACEWAY) > 5)
      .map((turn) => [
        [from, degrees(turn)],
        [to, degrees(turn)],
      ]),
    0.07,
    color,
    0.028,
  );

/** The pin on the right that the arms of the tower catch. */
const catchPin = (): BufferGeometry =>
  painted(
    [0.3, -0.3].flatMap((z): Triple[] => [
      [at(12.2), -4.4, z],
      [at(12.55), -4.94, 0.8 * z],
      [at(13.05), -4.94, 0.8 * z],
      [at(13.1), -4.4, z],
    ]),
    [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 4, 4, 1, 5, 1, 2, 5, 5, 2, 6, 2, 3, 6, 6, 3, 7],
    BRIGHT,
  );

const DOOR: Point = [15.9, 16.75];

const fittings = (): BufferGeometry[] => [
  // The slot that satellites leave through, one after the other.
  ...frame(body, DOOR, [degrees(-56), degrees(56)], 0.08, SEAM),
  patch([DOOR[0] + 0.05, DOOR[1] - 0.05], [-55.5, 55.5], tinted(STEEL, 0.78), 0.022),
  ...dockingPorts(),
  ...pair(catchPin()),
  ...bothSides(RACEWAY).flatMap((turn) => [
    conduit([17.1, 48.8], turn, 0.6, 0.13),
    strokes(
      steps(18, 48, 20).map((station) => [
        [station, degrees(turn) - 0.24],
        [station, degrees(turn) + 0.24],
      ]),
      0.06,
      SEAM,
      0.15,
    ),
  ]),
  // Hoods over the vents at the lower end, and two thin pipes beside them.
  ...bothSides(13).map((turn) => conduit([48.6, 49.75], turn, 0.76, 0.25)),
  ...bothSides(18.5).flatMap((turn) => {
    const [from, to, tip] = [44, 51, 51.25].map((station) => body(station, degrees(turn), 0.05));
    return [beam(from, to, 0.07, DULL), beam(to, tip, 0.08, ORANGE)];
  }),
  // Two plates where the tower fills the tanks, one for the methane and one for the oxygen.
  ...bothSides(3.5).flatMap((turn) => [
    patch([48.6, 49.47], [turn - 1.8, turn + 1.8], DULL, 0.05),
    port(49.1, turn, 0.13),
  ]),
  // Antennas for Starlink, small jets that turn the ship, and vents.
  ...bothSides(32).map((turn) => patch([10.73, 11.48], [turn - 5, turn + 5], DARK, 0.04)),
  ...[...bothSides(31), ...bothSides(44)].map((turn) => port(20.8, turn, 0.24)),
  port(17.5, 5, 0.13),
  port(43.1, 44, 0.5),
  slots([18.8, 19.8], 56, 28, DARK),
  slots([45.3, 46.9], 50, 25, SEAM),
];

// Engines

/** From here on back it is hollow: the skirt around the engines, behind the last tank. */
const INSIDE = 47.4;

/** A bell with its inside, its chamber and its pumps above it. */
function engine(
  exit: number,
  long: number,
  radius: number,
  { hoops, outside, inside }: { hoops: number; outside: Triple; inside: Triple },
): BufferGeometry[] {
  const throat = radius * 0.17;
  const wide = (s: number): number => throat + (radius - throat) * s ** 0.58;
  const shape = [1, 0.78, 0.56, 0.36, 0.2, 0.08, 0];
  const sides = Math.round(14 + 8 * radius);
  const [end, start] = [at(exit), at(exit - long)];
  const x = (s: number): number => start + (end - start) * s;
  return [
    lathe(
      [
        ...shape.map((s) => [x(s), wide(s) + 0.035] as const),
        [start + 0.12, throat * 1.5],
        [start + 0.3, throat * 1.75],
        [start + 0.75, throat * 1.75],
        [start + 0.85, throat * 1.1],
      ],
      outside,
      sides,
    ),
    ...Array.from({ length: hoops }, (_, k) => {
      const s = 0.99 - k * 0.2;
      const r = wide(s) + 0.035;
      return lathe(
        [
          [x(s) - 0.04, r - 0.02],
          [x(s) - 0.03, r + 0.05],
          [x(s) + 0.03, r + 0.05],
          [x(s) + 0.04, r - 0.02],
        ],
        tinted(outside, 1.25),
        sides,
      );
    }),
    lathe(
      [
        [start - 0.02, 0],
        ...[...shape].reverse().map((s) => [x(s) - (s ? 0 : 0.02), wide(s)] as const),
        [end, radius + 0.035],
      ],
      inside,
      sides,
    ),
  ];
}

const VACUUM_EXIT = 51.95;
const VACUUM_OUT = 3.05;
const VACUUM_RADIUS = 1.18;
/** Three around the middle, a third of a turn apart. The first one is at the top. */
const around = (k: number, out: number): readonly [y: number, z: number] => {
  const turn = (2 * Math.PI * k) / 3;
  return [out * Math.sin(turn), out * Math.cos(turn)];
};

function engines(): BufferGeometry[] {
  const vacuum = mergeGeometries(
    engine(VACUUM_EXIT, 2.95, VACUUM_RADIUS, { hoops: 4, outside: DULL, inside: COPPER }),
  );
  const middle = mergeGeometries(
    engine(51.55, 1.45, 0.65, { hoops: 1, outside: STEEL, inside: SOOT }),
  );
  return [0, 1, 2].flatMap((k) => [
    vacuum.clone().translate(0, ...around(k, VACUUM_OUT)),
    middle.clone().translate(0, ...around(k + 0.5, 0.95)),
  ]);
}

/** Ribs along the inside of the skirt. */
function ribs(): BufferGeometry {
  const count = 40;
  const profile = [
    [4.34, -0.03],
    [4.2, -0.03],
    [4.2, 0.03],
    [4.34, 0.03],
  ];
  const places = steps(0, count - 1, count - 1).flatMap((k) => {
    const [cos, sin] = [Math.cos((2 * Math.PI * k) / count), Math.sin((2 * Math.PI * k) / count)];
    return [INSIDE + 0.3, LENGTH - 0.3].flatMap((station) =>
      profile.map(([r, w]): Triple => [at(station), r * sin + w * cos, r * cos - w * sin]),
    );
  });
  const index = steps(0, count - 1, count - 1).flatMap((k) =>
    [0, 1, 2].flatMap((i) => [0, 4, 1, 1, 4, 5].map((corner) => 8 * k + i + corner)),
  );
  return painted(places, index, DULL);
}

/** The open back end: the inside of the skirt with its ribs, and the dome of the oxygen tank. */
const skirt = (): BufferGeometry[] => [
  lathe(
    [
      [at(INSIDE), 4.36],
      [at(LENGTH) + 0.12, 4.36],
      [at(LENGTH) + 0.1, 4.2],
      [at(LENGTH), 4.2],
      [at(LENGTH), 4.53],
    ],
    SOOT,
    60,
  ),
  lathe(
    [
      [at(49), 0],
      ...steps(0, 1, 7).map((t): [number, number] => [at(49 - 1.6 * t ** 2.4), 0.9 + 3.48 * t]),
    ],
    tinted(DULL, 0.85),
    48,
  ),
  ribs(),
  // The plate that the three engines in the middle push against, and what feeds them.
  lathe(
    [
      [at(49.35), 0],
      [at(49.35), 1.5],
      [at(49.25), 1.62],
      [at(48.7), 1.7],
    ],
    DULL,
    24,
  ),
  ...[0, 1, 2].flatMap((k) => {
    const [y, z] = around(k + 0.5, 0.95);
    const [py, pz] = around(k + 0.5, 1.42);
    const [vy, vz] = around(k, VACUUM_OUT);
    const [ty, tz] = around(k, 1.5);
    const [head, end] = [at(49.8), at(49.3)];
    return [
      // Pumps beside the chamber.
      beam([end, py, pz], [at(50.35), py, pz], 0.3, DULL),
      beam([at(50.1), y, z], [at(50.1), py, pz], 0.14, BRIGHT),
      beam([end, 0.55 * y, 0.55 * z], [head, 0.55 * y, 0.55 * z], 0.24, COPPER),
      // Pipes to the vacuum engines.
      beam([at(48.9), ty, tz], [at(48.25), vy * 0.86, vz * 0.86], 0.26, STEEL),
      beam([at(47), vy * 0.97, vz * 0.97], [at(48.7), vy, vz], 0.62, DULL),
    ];
  }),
  ...[0, 1, 2].flatMap((k) => {
    const [y, z] = around(k, VACUUM_OUT);
    const top = at(49.4);
    return [-1, 1].map((side) => {
      const turn = (2 * Math.PI * k) / 3 + side * 0.32;
      const [wy, wz] = [4.33 * Math.sin(turn), 4.33 * Math.cos(turn)];
      // From the outside of the bell.
      const share = 0.5 / Math.hypot(wy - y, wz - z);
      const foot: Triple = [top, y + share * (wy - y), z + share * (wz - z)];
      return beam(foot, [top + 0.3, wy, wz], 0.12, DULL);
    });
  }),
];

// The exhaust

/**
 * Burnt methane shines faintly blue. Without air around it, it spreads and fades. Layers in each other: how wide each
 * is at the bell, as a share of it, how wide in m at its end, and how far it reaches.
 */
const PLUME: readonly Triple[] = [
  [0.97, 4.4, 13.5],
  [0.86, 3.5, 13.1],
  [0.73, 2.7, 12.3],
  [0.58, 1.95, 11.1],
  [0.42, 1.3, 9.6],
  [0.25, 0.7, 8],
];

function exhaust(): BufferGeometry[] {
  const lip = at(VACUUM_EXIT);
  const layers = PLUME.map(([share, end, long], k) => {
    const wide = VACUUM_RADIUS * share;
    const cone = lathe(
      [
        ...steps(1, 0, 5).map((t): [number, number] => [
          lip - t ** 1.6 * long,
          wide + (end - wide) * t ** 1.3,
        ]),
        [lip + 1.2, 0.72 * wide],
      ],
      BRIGHT,
      15,
    );
    const [place, color] = [cone.getAttribute('position'), cone.getAttribute('color')];
    for (let i = 0; i < place.count; i++) {
      const away = (lip - place.getX(i)) / long;
      // It starts from nothing inside of the bell, too, so that no ring shows there.
      const left = away < -0.01 ? 0 : Math.max(0, 1 - away) ** 2;
      // Whiter in the middle.
      color.setXYZ(i, (0.009 + 0.008 * k) * left, (0.019 + 0.008 * k) * left, 0.054 * left);
    }
    return cone;
  });
  const plume = mergeGeometries(layers);
  return [0, 1, 2].map((k) => plume.clone().translate(0, ...around(k, VACUUM_OUT)));
}

export const starship = (): MachineGeometry => ({
  ...build([
    ...steelSide(),
    ...darkSide(),
    ...heatShield(),
    ...[FRONT_FLAP, BACK_FLAP].flatMap((one) => pair(mergeGeometries(flap(one)))),
    ...fittings(),
    ...skirt(),
    ...engines(),
  ]),
  glow: mergeGeometries(exhaust()),
});
