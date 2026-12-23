import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { beam, both, build, copyOf, GOLD, solid, type Triple, WHITE } from '@/scene/parts/craft.ts';
import type { MachineGeometry } from '@/scene/machines/shapes.ts';

/**
 * The International Space Station at the end of 2026, in metres. x is the way it flies, y runs along the truss to the
 * left, and z points away from the Earth. Sizes: NASA, "Space station facts and figures"; ESA, "ISS: International
 * Space Station"; DLR, "Data and modules"; National Space Society, "ISS elements"; Wikipedia, "Integrated Truss
 * Structure". The rest is drawn after pictures. Which ship is at which port is partly a guess.
 */

const SILVER: Triple = [0.66, 0.69, 0.75];
const STEEL: Triple = [0.5, 0.53, 0.59];
const SHADE: Triple = [0.36, 0.38, 0.43];
const DARK: Triple = [0.2, 0.21, 0.25];
const CREAM: Triple = [0.8, 0.78, 0.7];
const MOSS: Triple = [0.5, 0.51, 0.44];
const GLASS: Triple = [0.2, 0.3, 0.46];
/** The old wings: the side with the cells shines like bronze, and the back is violet. */
const AMBER: Triple = [0.86, 0.5, 0.17];
const BRONZE: Triple = [0.76, 0.41, 0.14];
const VIOLET: Triple = [0.74, 0.56, 0.88];
const SEAM: Triple = [0.34, 0.2, 0.28];
/** The new wings that roll out, and those of the Russian modules and ships. */
const NIGHT: Triple = [0.17, 0.21, 0.42];
const CELLS: Triple = [0.2, 0.3, 0.66];
const BRASS: Triple = [0.72, 0.56, 0.32];

/** The line of modules hangs below the truss, which runs through 0. */
const LINE = -4.9;
/** The wings lean a little into the Sun, which shines from ahead. */
const LEAN = 0.2;
/** Brings the point half way between all ends of the station to 0. */
const MIDDLE: Triple = [4.05, 0, 7.9];

const shaded = (color: Triple, light: number): Triple => [
  color[0] * light,
  color[1] * light,
  color[2] * light,
];

/** Always the same number from 0 to 1 for a piece. */
const chance = (a: number, b: number): number => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Collects the corners of triangles. */
class Corners {
  private count = 0;
  private readonly places: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;

  constructor(most: number) {
    this.places = new Float32Array(3 * most);
    this.normals = new Float32Array(3 * most);
    this.colors = new Float32Array(3 * most);
  }

  /** A place, the way it faces, and its colour. */
  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Triple) {
    const i = this.count;
    this.places[i] = x;
    this.places[i + 1] = y;
    this.places[i + 2] = z;
    this.normals[i] = nx;
    this.normals[i + 1] = ny;
    this.normals[i + 2] = nz;
    this.colors[i] = color[0];
    this.colors[i + 1] = color[1];
    this.colors[i + 2] = color[2];
    this.count += 3;
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    const cut = (list: Float32Array) => new BufferAttribute(list.subarray(0, this.count), 3);
    geometry.setAttribute('position', cut(this.places));
    geometry.setAttribute('normal', cut(this.normals));
    geometry.setAttribute('color', cut(this.colors));
    return geometry;
  }
}

/** A box around its middle. There are hundreds of them, and this is much quicker than a BoxGeometry for each. */
function block(size: Triple, at: Triple, color: Triple): BufferGeometry {
  const mesh = new Corners(36);
  for (const axis of [0, 1, 2]) {
    const [next, last] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const side of [1, -1]) {
      const normal = [0, 0, 0];
      normal[axis] = side;
      const corner = (u: number, v: number) => {
        const place = [at[0], at[1], at[2]];
        place[axis] += (side * size[axis]) / 2;
        place[next] += (side * u * size[next]) / 2;
        place[last] += (v * size[last]) / 2;
        mesh.add(place[0], place[1], place[2], normal[0], normal[1], normal[2], color);
      };
      corner(-1, -1);
      corner(1, -1);
      corner(1, 1);
      corner(-1, -1);
      corner(1, 1);
      corner(-1, 1);
    }
  }
  return mesh.geometry();
}

/** One colour, or one for each place along and around something. */
type Cover = Triple | ((x: number, angle: number) => Triple);

/**
 * Something round along x, from its radius at each place there, which goes ahead. Edges stay sharp where it bends a
 * lot.
 */
function drum(
  profile: readonly (readonly [x: number, radius: number])[],
  cover: Cover,
  sides = 20,
): BufferGeometry {
  const outward = profile.slice(1).map(([x, r], i) => {
    const [dx, dr] = [x - profile[i][0], r - profile[i][1]];
    const long = Math.hypot(dx, dr);
    return [-dr / long, dx / long];
  });
  // At a corner of the profile, seen from one of the two parts that meet there.
  const normalAt = (part: number, other: number) => {
    const [a, b] = [outward[part], outward[other] ?? outward[part]];
    if (a[0] * b[0] + a[1] * b[1] < 0.8) return a;
    const sum = [a[0] + b[0], a[1] + b[1]];
    const long = Math.hypot(sum[0], sum[1]);
    return [sum[0] / long, sum[1] / long];
  };
  const angles = Array.from({ length: sides + 1 }, (_, j) => (2 * Math.PI * (j % sides)) / sides);
  const [cos, sin] = [angles.map(Math.cos), angles.map(Math.sin)];
  const mesh = new Corners(6 * sides * outward.length);
  for (let i = 0; i < outward.length; i++) {
    const [[x0, r0], [x1, r1]] = [profile[i], profile[i + 1]];
    const [n0, n1] = [normalAt(i, i - 1), normalAt(i, i + 1)];
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * (j + 0.5)) / sides;
      const color = typeof cover === 'function' ? cover((x0 + x1) / 2, angle) : cover;
      const start = (k: number) =>
        mesh.add(x0, r0 * cos[k], r0 * sin[k], n0[0], n0[1] * cos[k], n0[1] * sin[k], color);
      const end = (k: number) =>
        mesh.add(x1, r1 * cos[k], r1 * sin[k], n1[0], n1[1] * cos[k], n1[1] * sin[k], color);
      // A ring without a radius is only one corner.
      if (r0 > 0) {
        start(j);
        start(j + 1);
        end(j);
      }
      if (r1 > 0) {
        start(j + 1);
        end(j + 1);
        end(j);
      }
    }
  }
  return mesh.geometry();
}

/** Plates around a module, each a little lighter or darker, with dark seams between the rows. */
const plates =
  (color: Triple, start: number, long: number, around = 10): Cover =>
  (x, angle) => {
    const row = (x - start) / long;
    if (Math.abs(row - Math.round(row)) * long < 0.05) return shaded(color, 0.55);
    const plate = Math.floor((angle / (2 * Math.PI)) * around);
    return shaded(color, 0.86 + 0.16 * chance(Math.floor(row), plate));
  };

/** A closed can along one of the axes, with fewer sides than a tube. */
function can(axis: 'x' | 'y' | 'z', long: number, wide: number, at: Triple, color: Triple) {
  const [half, r] = [long / 2, wide / 2];
  const part = drum(
    [
      [-half, 0],
      [-half, r],
      [half, r],
      [half, 0],
    ],
    color,
    8,
  );
  return moved(part, TURNS[axis === 'x' ? 'ahead' : axis === 'y' ? 'left' : 'up'], at);
}

/** A bowl that opens along x, with a rod to the small receiver in front of it. */
const dish = (wide: number): BufferGeometry[] => [
  drum(
    [0, 0.2, 0.36, 0.5].map((r) => [0.7 * wide * r ** 2, wide * r] as const),
    WHITE,
    14,
  ),
  bar([0, 0, 0], [wide * 0.42, 0, 0], 0.1, SILVER),
  block([0.14, 0.24, 0.24], [wide * 0.42, 0, 0], STEEL),
];

type Line = readonly [from: Triple, to: Triple];

/** Bars on the left or ahead, and the same on the other side. */
const twice = (part: (side: 1 | -1) => readonly Line[]): Line[] => [...part(1), ...part(-1)];

/** Thin bars with three sides, for everything that is a lattice. */
function bars(lines: readonly Line[], width: number, color: Triple): BufferGeometry {
  const mesh = new Corners(18 * lines.length);
  for (const [from, to] of lines) {
    const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const [long, flat] = [Math.hypot(x, y, z), Math.hypot(x, y)];
    // Two ways to the side of the bar.
    const [ux, uy] = flat > 1e-6 ? [-y / flat, x / flat] : [1, 0];
    const [vx, vy, vz] = [(-z * uy) / long, (z * ux) / long, (x * uy - y * ux) / long];
    const around = (angle: number): Triple => {
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      return [c * ux + s * vx, c * uy + s * vy, s * vz];
    };
    for (let k = 0; k < 3; k++) {
      const angle = Math.PI / 2 + (2 * Math.PI * k) / 3;
      const [p, q] = [around(angle), around(angle + (2 * Math.PI) / 3)];
      const [nx, ny, nz] = around(angle + Math.PI / 3);
      const corner = (end: Triple, out: Triple) =>
        mesh.add(
          end[0] + (out[0] * width) / 2,
          end[1] + (out[1] * width) / 2,
          end[2] + (out[2] * width) / 2,
          nx,
          ny,
          nz,
          color,
        );
      corner(from, p);
      corner(from, q);
      corner(to, p);
      corner(from, q);
      corner(to, q);
      corner(to, p);
    }
  }
  return mesh.geometry();
}

/** One thin bar. */
const bar = (from: Triple, to: Triple, width: number, color: Triple) =>
  bars([[from, to]], width, color);

type Tile = readonly [corners: readonly [Triple, Triple, Triple, Triple], color: Triple];
type Range = readonly [from: number, to: number];

/** A flat piece from one place along x to another, where it may lie higher or lower. */
const piece = ([x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, color: Triple): Tile => [
  [
    [x0, y0, z0],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z0],
  ],
  color,
];

/** A flat strip from one place to another, thinner to build than a bar. It is wide in the plane that `across` lies in. */
function strip(from: Triple, to: Triple, across: Triple, width: number, color: Triple): Tile {
  const way = new Vector3(...to).sub(new Vector3(...from)).normalize();
  const side = new Vector3(...across);
  side.addScaledVector(way, -side.dot(way)).setLength(width / 2);
  const at = (place: Triple, k: number): Triple => [
    place[0] + k * side.x,
    place[1] + k * side.y,
    place[2] + k * side.z,
  ];
  return [[at(from, 1), at(to, 1), at(to, -1), at(from, -1)], color];
}

/** Flat pieces with four corners, each with a colour of its own. */
function tiles(pieces: readonly Tile[]): BufferGeometry {
  const places: number[] = [];
  const colors: number[] = [];
  for (const [[a, b, c, d], color] of pieces) {
    places.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < 6; k++) colors.push(...color);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns by a quarter or a half, row by row: where x, y and z of a part that was built along x go. */
const TURNS = {
  ahead: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  back: [-1, 0, 0, 0, -1, 0, 0, 0, 1],
  left: [0, -1, 0, 1, 0, 0, 0, 0, 1],
  right: [0, 1, 0, -1, 0, 0, 0, 0, 1],
  up: [0, 0, -1, 0, 1, 0, 1, 0, 0],
  down: [0, 0, 1, 0, 1, 0, -1, 0, 0],
};

/** Turns by any angle: around y, which brings the front down, and around x, which brings the left up. */
const nod = (angle: number) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const roll = (angle: number) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [1, 0, 0, 0, c, -s, 0, s, c];
};

/** Turns a part and moves it, both at once because there are many of them. */
function moved(
  part: BufferGeometry,
  turn: readonly number[],
  at: Triple = [0, 0, 0],
): BufferGeometry {
  const [a, b, c, d, e, f, g, h, i] = turn;
  for (const name of ['position', 'normal']) {
    const list = part.getAttribute(name).array;
    // Normals only turn.
    const [dx, dy, dz] = name === 'position' ? at : [0, 0, 0];
    for (let k = 0; k < list.length; k += 3) {
      const x = list[k];
      const y = list[k + 1];
      const z = list[k + 2];
      list[k] = a * x + b * y + c * z + dx;
      list[k + 1] = d * x + e * y + f * z + dy;
      list[k + 2] = g * x + h * y + i * z + dz;
    }
  }
  return part;
}

const put = (parts: BufferGeometry[], way: keyof typeof TURNS, at: Triple): BufferGeometry[] =>
  parts.map((part) => moved(part, TURNS[way], at));

/** Solar cells on both sides of a frame or only above it, from 0 along x. */
function cells(
  long: number,
  wide: number,
  [rows, columns]: readonly [number, number],
  { front = CELLS, frame = SILVER, thick = 0.06, sides = [1, -1] } = {},
): BufferGeometry[] {
  const [dx, dy, gap] = [long / rows, wide / columns, 0.07];
  const pieces = sides.flatMap((side) =>
    Array.from({ length: rows * columns }, (_, k) => {
      const [x, y] = [Math.floor(k / columns) * dx, (k % columns) * dy - wide / 2];
      const z = side * (thick / 2 + 0.03);
      const color = shaded(front, 0.9 + 0.25 * chance(x, y));
      const across: Range = side > 0 ? [y + gap, y + dy - gap] : [y + dy - gap, y + gap];
      return piece([x + gap, x + dx - gap], across, [z, z], color);
    }),
  );
  return [block([long, wide, thick], [long / 2, 0, 0], frame), tiles(pieces)];
}

/** One long blanket of an old wing, still a little folded like an accordion. */
function blanket(from: number, to: number, y0: number, y1: number): BufferGeometry {
  const folds = 32;
  const long = (to - from) / folds;
  const [seam, deep] = [0.14, 0.05];
  const height = (i: number) => (i % 2 ? deep : -deep);
  const pieces: Tile[] = [];
  for (let i = 0; i < folds; i++) {
    const [a, b] = [from + i * long, from + (i + 1) * long];
    const [low, high] = [height(i), height(i + 1)];
    const edge = high + ((low - high) * seam) / long;
    const color = shaded(i % 2 ? AMBER : BRONZE, 0.92 + 0.16 * chance(i, y0));
    pieces.push(piece([a, b - seam], [y0, y1], [low, edge], color));
    pieces.push(piece([b - seam, b], [y0, y1], [edge, high], SEAM));
    // Two folds at once on the back.
    if (i % 2) continue;
    const back = shaded(VIOLET, i % 4 ? 1.12 : 0.86);
    pieces.push(piece([a, b + long], [y1, y0], [-0.12, -0.12], back));
  }
  // Wires that guide it, and the gap between its two rows of cells.
  const wire = (y: number, wide: number, z: number, color: Triple) =>
    piece([from, to], [y - wide / 2, y + wide / 2], [z, z], color);
  return tiles([
    ...pieces,
    ...[deep + 0.03, -0.15].flatMap((z) => [
      wire((y0 + y1) / 2, 0.12, z, SEAM),
      wire(y0 + 0.06, 0.1, z, BRASS),
      wire(y1 - 0.06, 0.1, z, BRASS),
    ]),
  ]);
}

/** The mast that pushed a wing out: a lattice with four edges. */
function mast(from: number, to: number): BufferGeometry[] {
  const [bays, half] = [16, 0.4];
  const long = (to - from) / bays;
  const edges = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  const at = (i: number, k: number): Triple => {
    const [y, z] = edges[k % 4];
    return [from + i * long, half * y, half * z - 0.02];
  };
  // Flat strips are enough for the thin bars that cross from edge to edge.
  const pieces = Array.from({ length: 4 * bays }, (_, n): Tile => {
    const [i, k] = [Math.floor(n / 4), n % 4];
    const [a, b] = (i + k) % 2 ? [at(i, k), at(i + 1, k + 1)] : [at(i + 1, k), at(i, k + 1)];
    return strip(a, b, [1, 0, 0], 0.1, SILVER);
  });
  return [
    bars(
      edges.map((_, k): Line => [at(0, k), at(bays, k)]),
      0.12,
      WHITE,
    ),
    tiles(pieces),
  ];
}

/** One of the eight big wings, 34 by 12 m, along x from the middle of the truss. */
function bigWing(): BufferGeometry[] {
  return [
    // The joint that turns it, and the can that the mast came out of.
    block([0.9, 1.5, 1.1], [2.2, 0, 0], STEEL),
    block([0.24, 1.3, 1.3], [2.78, 0, 0], WHITE),
    drum(
      [
        [2.9, 0.64],
        [5, 0.64],
        [5.02, 0.72],
        [5.34, 0.72],
        [5.36, 0.3],
      ],
      SILVER,
      10,
    ),
    ...mast(5.3, 36.2),
    ...both((side) => [
      side > 0 ? blanket(3.65, 36.05, 1.25, 5.9) : blanket(3.65, 36.05, -5.9, -1.25),
      // Boxes that held the folded blankets, one at each end.
      block([0.55, 4.7, 0.5], [3.4, side * 3.6, -0.06], WHITE),
      block([0.38, 4.7, 0.36], [36.26, side * 3.59, -0.02], WHITE),
      bars(
        [
          [
            [3, side * 0.6, 0.2],
            [3.4, side * 3.4, 0.1],
          ],
          [
            [4.8, side * 0.6, 0],
            [3.6, side * 2.6, -0.1],
          ],
        ],
        0.14,
        SILVER,
      ),
    ]),
    block([0.3, 2.6, 0.22], [36.28, 0, -0.02], SILVER),
  ];
}

/** A new wing of 18.3 by 6 m that rolled out in front of an old one, at an angle to it. */
function rolledWing(): BufferGeometry[] {
  const parts = [
    ...cells(18.1, 5.7, [11, 2], { front: NIGHT, frame: BRASS, sides: [1] }),
    // Two tubes hold it stretched between a box and a bar.
    ...both((side) => [bar([0, side * 2.95, 0], [18.3, side * 2.95, 0], 0.16, GOLD)]),
    block([0.4, 6.1, 0.34], [-0.1, 0, 0], WHITE),
    block([0.18, 6.1, 0.18], [18.2, 0, 0], SILVER),
  ].map((part) => moved(part, nod(-0.17), [4.9, 0, 1.3]));
  const feet = bars(
    twice((side) => [
      [
        [3.3, side * 0.5, 0.3],
        [4.8, side * 1.6, 1.25],
      ],
      [
        [5.1, side * 0.6, 0.3],
        [4.8, side * 0.7, 1.25],
      ],
    ]),
    0.14,
    SILVER,
  );
  return [...parts, feet];
}

/** The outline of the truss, seen from its end: rails run along the flat side ahead. */
const FRAME = [
  [2.2, 1.35],
  [-0.6, 1.8],
  [-2.25, 0.9],
  [-2.25, -0.9],
  [-0.6, -1.8],
  [2.2, -1.35],
];

/** A piece of the truss, open like a lattice. */
function truss(from: number, to: number, bays: number, size = 1): BufferGeometry[] {
  const at = (i: number, k: number): Triple => {
    const [x, z] = FRAME[k % 6];
    return [size * x, from + ((to - from) * i) / bays, size * z];
  };
  const frames: Line[] = [];
  const slanted: Tile[] = [];
  for (let i = 0; i <= bays; i++) {
    for (let k = 0; k < 6; k++) {
      frames.push([at(i, k), at(i, k + 1)]);
      if (i === bays) continue;
      const [a, b] = (i + k) % 2 ? [at(i, k), at(i + 1, k + 1)] : [at(i + 1, k), at(i, k + 1)];
      slanted.push(strip(a, b, [0, 1, 0], 0.17, STEEL));
    }
  }
  return [
    bars(
      FRAME.map((_, k): Line => [at(0, k), at(bays, k)]),
      0.3,
      SILVER,
    ),
    bars(frames, 0.22, SILVER),
    tiles(slanted),
  ];
}

/** Boxes with electronics, pumps and tanks inside the truss, some of them in white covers. */
function equipment(from: number, to: number, count: number, seed: number): BufferGeometry[] {
  const long = (to - from) / count;
  const colors = [WHITE, STEEL, SILVER, WHITE, BRASS, SHADE];
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c] = [chance(i, seed), chance(i, seed + 1), chance(i, seed + 2)];
    const size: Triple = [1.1 + 1.6 * a, Math.abs(long) * (0.5 + 0.38 * b), 0.9 + 1.2 * c];
    const at: Triple = [0.5 * (b - 0.5), from + long * (i + 0.5), 1.1 * (a - 0.5)];
    return block(size, at, colors[Math.floor(6 * chance(i, seed + 3))]);
  });
}

/** White panels in a row that let the heat out, still a little folded. From 0 along x. */
function radiator(count: number, long: number, wide: number): BufferGeometry[] {
  const panels = Array.from({ length: count }, (_, i) =>
    moved(
      block([long - 0.12, wide, 0.09], [0, 0, 0], shaded(WHITE, i % 2 ? 1.05 : 0.92)),
      nod(i % 2 ? 0.05 : -0.05),
      [(i + 0.5) * long, 0, 0],
    ),
  );
  const end = count * long;
  return [
    ...panels,
    // Pipes along both edges and the scissors that pushed it out.
    bars(
      twice((side) => [
        [
          [0, side * (wide / 2 + 0.05), 0],
          [end, side * (wide / 2 + 0.05), 0],
        ],
      ]),
      0.12,
      STEEL,
    ),
    tiles(
      Array.from({ length: count }, (_, i) => {
        const y = i % 2 ? 0.5 : -0.5;
        return strip([i * long, y, -0.18], [(i + 1) * long, -y, -0.18], [0, 1, 0], 0.14, SHADE);
      }),
    ),
  ];
}

/** Three radiators side by side on one beam behind the truss, which turns them away from the Sun. */
const coolingWing = (side: 1 | -1): BufferGeometry[] => {
  const parts = [
    ...[-3.8, 0, 3.8].flatMap((y) => put(radiator(8, 2.9, 3.4), 'ahead', [0.5, y, 0])),
    block([0.7, 11.2, 0.6], [0.15, 0, 0], SILVER),
    can('x', 0.9, 1.3, [-0.6, 0, 0], STEEL),
  ];
  return put(
    parts.map((part) => moved(part, nod(0.17))),
    'back',
    [-3.2, side * 13.5, -0.2],
  );
};

/** The part of the truss that carries two pairs of wings and turns with them. */
function outboard(side: 1 | -1): BufferGeometry[] {
  /** Two wings that reach ahead and back, with a new wing in front of one or both of them. */
  const pairAt = (y: number, bothNew: boolean): BufferGeometry[] => {
    const at: Triple = [0, side * y, 0];
    const old = () => [copyOf('station wing', bigWing)];
    const fresh = () => [copyOf('station rolled wing', rolledWing)];
    return [
      ...put(old(), 'ahead', at),
      ...put(old(), 'back', at),
      ...put(fresh(), 'ahead', at),
      ...(bothNew ? put(fresh(), 'back', at) : []),
    ];
  };
  /** Batteries and switches of one pair, with cooling fins, and the radiator that hangs away from the Sun. */
  const power = (from: number, to: number): BufferGeometry[] => {
    const [middle, long] = [(from + to) / 2, to - from];
    const y = side * middle;
    return [
      ...truss(side * from, side * to, 2, 1.02),
      block([2.9, long - 0.5, 1.9], [0, y, 0], SILVER),
      ...[-1.6, 0, 1.6].flatMap((k) =>
        both((up) => [
          block([1.2, 1.3, 0.26], [0.75, y + k, up * 1.04], WHITE),
          block([1.2, 1.3, 0.26], [-0.75, y + k, up * 1.04], k ? STEEL : CREAM),
        ]),
      ),
      ...put(radiator(7, 1.95, 3.4), 'down', [-0.4, y, -1.9]),
      block([1, 3, 0.5], [-0.4, y, -1.75], STEEL),
    ];
  };
  // The two joints of a pair sit on the outer end of its boxes.
  const hub = (y: number) => block([4.4, 1.1, 1.3], [0, side * y, 0], STEEL);
  return [
    ...power(26.7, 32.6),
    hub(33.6),
    ...pairAt(33.6, side < 0),
    ...truss(side * 34.4, side * 36.6, 1, 0.62),
    ...truss(side * 36.6, side * 41.2, 2),
    ...equipment(side * 36.6, side * 41.2, 3, 7),
    block([0.5, 13.2, 0.5], [0.1, side * 41, 0], SHADE),
    ...power(41.4, 47.4),
    hub(48.55),
    ...pairAt(48.55, side > 0),
  ].map((part) => moved(part, nod(LEAN)));
}

/** A pallet with spare parts that stands on the truss. */
const pallet = (y: number, up: 1 | -1, seed: number): BufferGeometry[] => [
  block([4.4, 0.3, 3.2], [0, y, up * 3.6], STEEL),
  ...both((side) =>
    [-1.35, 0.1, 1.45].map((x, i) => {
      const size = 0.7 + 0.5 * chance(i, seed + side);
      const color = [WHITE, CREAM, SILVER, STEEL, GOLD][Math.floor(5 * chance(seed + side, i))];
      return block(
        [1.15, size, 1.2 + size],
        [x, y + side * (size / 2 + 0.1), up * (3.4 + 0.2 * i)],
        color,
      );
    }),
  ),
  block([0.7, 0.7, 0.5], [0, y, up * 1.9], SHADE),
];

/** AMS-02, the magnet that looks for particles from space. */
const particleDetector = (): BufferGeometry[] => [
  ...put(
    [
      drum(
        [
          [0, 1.1],
          [0.5, 1.5],
          [1.1, 1.15],
          [2.2, 1.15],
          [2.6, 1.55],
          [3.1, 1.55],
          [3.2, 1.3],
          [3.2, 0],
        ],
        plates(WHITE, 0, 0.55, 8),
        16,
      ),
    ],
    'up',
    [0, -22, 1.95],
  ),
  ...both((end) => [block([0.12, 3.3, 2.4], [end * 1.85, -22, 3.5], WHITE)]),
  bars(
    twice((end) =>
      twice((side) => [
        [
          [end * 1.8, -22 + side * 1.5, 4.7],
          [end * 1.2, -22 + side * 1.2, 1.7],
        ],
      ]),
    ),
    0.16,
    SILVER,
  ),
];

/** From one end of the inner truss to the other, which always keeps the same side to the Earth. */
const innerTruss = (): BufferGeometry[] => [
  ...truss(-6.6, 6.6, 5),
  ...equipment(-6.4, 6.4, 7, 3),
  ...both((side) => [
    ...truss(side * 6.8, side * 20.3, 5),
    ...equipment(side * 7, side * 20, 7, side + 12),
    ...coolingWing(side),
    ...truss(side * 20.5, side * 25.4, 2),
    ...equipment(side * 20.6, side * 25.2, 3, side + 31),
    // The big round joint that turns the outer truss once in each orbit.
    ...put(
      [
        drum(
          [
            [0, 0],
            [0, 1.45],
            [0.25, 1.6],
            [0.5, 1.6],
            [0.52, 1.35],
            [0.75, 1.35],
            [0.77, 1.6],
            [1.05, 1.6],
            [1.2, 1.3],
            [1.2, 0],
          ],
          (x) => (x > 0.5 && x < 0.77 ? BRASS : x > 0.2 && x < 1.1 ? WHITE : STEEL),
          18,
        ),
      ],
      side > 0 ? 'left' : 'right',
      [0, side * 25.45, 0],
    ),
  ]),
  // A tray with cables that all boxes sit on, and rails for the wagon with the robot arm.
  block([0.5, 50.8, 0.5], [0.1, 0, 0], SHADE),
  ...both((side) => [block([0.12, 50, 0.24], [2.42, 0, side * 1.35], WHITE)]),
  ...pallet(24.2, 1, 2),
  ...pallet(22.4, -1, 5),
  ...pallet(-24.6, 1, 11),
  ...pallet(-22.6, -1, 14),
  ...particleDetector(),
  // Legs that hold the truss on Destiny.
  bars(
    twice((side) => [
      [
        [2, side * 2.6, -1.4],
        [2.6, side * 1.5, LINE + 1.4],
      ],
      [
        [-1.8, side * 2.6, -1],
        [-1.4, side * 1.5, LINE + 1.4],
      ],
      [
        [0, side * 0.9, -1.7],
        [2, side * 1.2, LINE + 1.7],
      ],
      [
        [-0.4, side * 0.9, -1.7],
        [-1.4, side * 1.2, LINE + 1.7],
      ],
    ]),
    0.24,
    SILVER,
  ),
];

/** The ring and the slanted end of a module of the western part, up to its full radius. */
const END = [
  [0, 0.98],
  [0.3, 0.98],
  [0.42, 1.25],
] as const;

/** A module of the western part, from its port at 0 along x: a cylinder with plates and slanted ends. */
function pressurised(long: number, wide: number, rows: number, color: Triple): BufferGeometry[] {
  const r = wide / 2;
  const [start, end] = [0.95, long - 0.95];
  const step = (end - start) / rows;
  const seams = Array.from({ length: rows - 1 }, (_, i) => start + (i + 1) * step).flatMap((x) => [
    [x - 0.05, r] as const,
    [x + 0.05, r] as const,
  ]);
  const back = END.map(([x, radius]) => [long - x, radius] as const).reverse();
  const rails = [0.7, 2.5, 4].map((a): Line => {
    const [y, z] = [Math.cos(a) * (r + 0.07), Math.sin(a) * (r + 0.07)];
    return [
      [start + 0.3, y, z],
      [end - 0.3, y, z],
    ];
  });
  return [
    drum(
      [...END, [start, r], ...seams, [end, r], ...back, [long, 0]],
      plates(color, start, step),
      16,
    ),
    // Yellow handrails.
    bars(rails, 0.09, GOLD),
  ];
}

/** The dark crooked tunnels between ports of different sizes, 2.4 m long. */
const adapter = (long = 2.4): BufferGeometry[] => [
  drum(
    [
      [0, 1.15],
      [0.3, 1.2],
      [0.35, 0.95],
      [long - 0.6, 0.78],
      [long - 0.55, 0.95],
      [long, 0.95],
      [long, 0],
    ],
    (x) => (x < 0.32 || x > long - 0.57 ? SILVER : SHADE),
    14,
  ),
];

/** The seven windows of the Cupola with their shutters open. From 0 down along x. */
function cupola(): BufferGeometry[] {
  const ring = (x: number, radius: number, turn = 0): Triple[] =>
    Array.from({ length: 6 }, (_, k) => {
      const a = ((k + turn) * Math.PI) / 3;
      return [x, radius * Math.cos(a), radius * Math.sin(a)];
    });
  const [low, high] = [ring(0.5, 1.42), ring(1.35, 0.72)];
  const mix = (a: Triple, b: Triple, s: number): Triple => [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
  ];
  const sides = Array.from({ length: 6 }, (_, k): Tile[] => {
    const next = (k + 1) % 6;
    const a = ((k + 0.5) * Math.PI) / 3;
    // A little in front of the frame.
    const out = (p: Triple): Triple => [
      p[0] + 0.03,
      p[1] + 0.04 * Math.cos(a),
      p[2] + 0.04 * Math.sin(a),
    ];
    const [bottom, top] = [
      [mix(low[k], low[next], 0.1), mix(low[k], low[next], 0.9)],
      [mix(high[k], high[next], 0.1), mix(high[k], high[next], 0.9)],
    ];
    const pane = [
      mix(bottom[0], top[0], 0.12),
      mix(bottom[1], top[1], 0.12),
      mix(bottom[1], top[1], 0.9),
      mix(bottom[0], top[0], 0.9),
    ].map(out);
    // Each shutter swings out on the lower edge of its window.
    const shutter = [0.12, 0.88, 0.8, 0.2].map((s, i): Triple => {
      const [x, y, z] = mix(low[k], low[next], s);
      return i < 2 ? [x + 0.05, 1.06 * y, 1.06 * z] : [x + 0.35, 1.62 * y, 1.62 * z];
    });
    return [
      [[low[k], low[next], high[next], high[k]], SILVER],
      [[pane[0], pane[1], pane[2], pane[3]], GLASS],
      [[shutter[0], shutter[1], shutter[2], shutter[3]], WHITE],
    ];
  });
  return [
    drum(
      [
        [0, 1.1],
        [0.1, 1.48],
        [0.5, 1.48],
        [0.46, 0],
      ],
      WHITE,
      18,
    ),
    tiles([
      ...sides.flat(),
      [[high[0], high[1], high[2], high[3]], SILVER],
      [[high[3], high[4], high[5], high[0]], SILVER],
    ]),
    can('x', 0.05, 0.95, [1.37, 0, 0], GLASS),
  ];
}

/** Western modules: the line through Destiny, and those that stick out to the sides. */
const westernModules = (): BufferGeometry[] => [
  // Unity, Destiny and Harmony, one behind the other.
  ...put(pressurised(5.5, 4.3, 2, SILVER), 'ahead', [-9.1, 0, LINE]),
  ...put(pressurised(8.5, 4.3, 4, WHITE), 'ahead', [-3.55, 0, LINE]),
  ...put(pressurised(6.7, 4.3, 3, SILVER), 'ahead', [5, 0, LINE]),
  block([0.7, 0.7, 0.14], [1.4, 0, LINE - 2.16], DARK),
  ...put(adapter(), 'ahead', [11.75, 0, LINE]),
  ...put(adapter(), 'up', [9.6, 0, LINE + 2.1]),
  ...put(adapter(1.95), 'back', [-9.15, 0, LINE]),
  // Kibo on the left of Harmony with its store on top, and Columbus on the right.
  ...put(pressurised(11.2, 4.4, 5, WHITE), 'left', [9.6, 2.35, LINE]),
  ...put(pressurised(4.2, 4.4, 1, WHITE), 'up', [9.6, 6.3, LINE + 2]),
  ...put(pressurised(6.9, 4.5, 3, SILVER), 'right', [9.6, -2.35, LINE]),
  ...kiboTerrace(),
  // Outside Columbus: places for experiments on its end and ahead of it.
  block([3.6, 0.5, 0.25], [9.6, -9.6, LINE + 1.5], STEEL),
  block([3.6, 0.5, 0.25], [9.6, -9.6, LINE - 1.5], STEEL),
  ...[-1.1, 0.5].map((x) => block([1.1, 1.1, 1.1], [9.6 + x, -9.95, LINE + 1.3], WHITE)),
  block([1, 1, 0.9], [9.2, -9.95, LINE - 1.3], CREAM),
  block([0.7, 3.2, 1.6], [12.3, -5.9, LINE + 0.4], SILVER),
  ...[-1, 0, 1].map((k) => block([0.5, 0.7, 0.7], [12.85, -5.9 + k, LINE + 0.4], k ? CREAM : GOLD)),
  // Quest, the airlock, on the right of Unity, with its tanks.
  ...put(
    [
      drum(
        [
          [0, 1],
          [0.3, 1],
          [0.7, 1.95],
          [1.7, 2],
          [1.8, 2],
          [2.9, 1.95],
          [3.3, 1.2],
          [3.4, 1.05],
          [5.2, 1.05],
          [5.45, 0.85],
          [5.45, 0],
        ],
        plates(SILVER, 0.7, 1.05, 10),
      ),
      ...[-0.7, 0.75].map((y) => block([1.15, 1.15, 1.05], [1.6, y, 2.2], WHITE)),
      ...[-0.7, 0.75].map((y) => block([1.15, 1.15, 1.05], [1.6, y, -2.2], WHITE)),
    ],
    'right',
    [-6.35, -2.35, LINE],
  ),
  // Tranquility on the left, with Leonardo ahead, the soft room BEAM behind, and the small airlock Bishop.
  ...put(pressurised(6.7, 4.4, 2, WHITE), 'left', [-6.35, 2.35, LINE]),
  ...put(pressurised(6.6, 4.5, 2, SILVER), 'ahead', [-4.05, 7.2, LINE]),
  ...put([softRoom()], 'back', [-8.65, 7.2, LINE]),
  ...put(
    [
      drum(
        [
          [0, 1],
          [0.2, 1.05],
          [0.3, 1.03],
          [1.2, 1.03],
          [1.75, 0.7],
          [1.85, 0],
        ],
        plates(CREAM, 0, 0.6, 6),
        16,
      ),
    ],
    'left',
    [-6.35, 9.08, LINE],
  ),
  ...put(cupola(), 'down', [-6.35, 7.2, LINE - 2.15]),
  ...frameOverUnity(),
];

/** BEAM, which was blown up like a balloon: folds of cloth between two ends of metal. */
const softRoom = () =>
  drum(
    [
      [0, 0.95],
      [0.35, 0.98],
      [0.45, 1.38],
      [1.3, 1.6],
      [1.45, 1.48],
      [1.6, 1.6],
      [2.6, 1.6],
      [2.75, 1.48],
      [2.9, 1.6],
      [3.8, 1.25],
      [4, 0.9],
      [4, 0],
    ],
    (x, angle) => shaded(x < 0.4 ? SILVER : WHITE, 0.9 + 0.12 * chance(Math.floor(x), angle)),
    16,
  );

/** The open terrace of Kibo with its experiments, and the arm that serves it. */
const kiboTerrace = (): BufferGeometry[] => [
  block([4.8, 5.1, 1.5], [9.6, 16.4, LINE - 1.1], SILVER),
  block([5, 0.4, 2.1], [9.6, 13.85, LINE - 0.9], STEEL),
  ...[0, 1, 2].flatMap((k) =>
    both((end) => [
      block(
        [1.7, 0.95, 1 + 0.5 * chance(k, end)],
        [9.6 + end * 3.2, 14.9 + 1.55 * k, LINE - 1],
        [WHITE, GOLD, CREAM][(k + (end > 0 ? 0 : 1)) % 3],
      ),
    ]),
  ),
  block([1.6, 0.9, 1.1], [8.7, 19.35, LINE - 0.95], WHITE),
  block([1.4, 1.1, 1.3], [10.6, 19.45, LINE - 0.95], CREAM),
  block([1.5, 1.6, 0.7], [10.4, 17.3, LINE - 0.06], WHITE),
  can('z', 0.7, 0.5, [9.6, 13.95, LINE + 1.7], WHITE),
  ...reach(
    [
      [9.6, 14.1, LINE + 1.7],
      [9.2, 16.4, LINE + 4.7],
      [9.9, 19.4, LINE + 3],
      [10, 19.9, LINE + 1.6],
    ],
    0.26,
  ),
];

/** A robot arm through its joints: white tubes between grey elbows. */
const reach = (joints: readonly Triple[], width: number): BufferGeometry[] => [
  ...joints.slice(1).map((joint, i) => beam(joints[i], joint, width, WHITE)),
  ...joints.map((at) => block([width * 1.7, width * 1.7, width * 1.7], at, STEEL)),
];

/** Z1, the frame on top of Unity: four gyroscopes that turn the station, and two dishes for the link to the ground. */
const frameOverUnity = (): BufferGeometry[] => [
  block([3.4, 3.4, 0.4], [-6.35, 0, LINE + 2.45], STEEL),
  block([2.6, 2.8, 3.1], [-6.35, 0, LINE + 4.15], SILVER),
  bars(
    twice((side) =>
      twice((end) => [
        [
          [-6.35 + end * 1.7, side * 1.7, LINE + 2.5],
          [-6.35 + end * 1.7, side * 1.7, 1.1],
        ],
        [
          [-6.35 + end * 1.7, side * 1.7, LINE + 2.7],
          [-6.35 - end * 1.7, side * 1.7, 0.9],
        ],
        [
          [-6.35 + end * 1.7, side * 1.7, 1.1],
          [-6.35 - end * 1.7, side * 1.7, 1.1],
        ],
        [
          [-6.35 + end * 1.7, 1.7, 1.1],
          [-6.35 + end * 1.7, -1.7, 1.1],
        ],
      ]),
    ),
    0.18,
    SILVER,
  ),
  ...both((side) => [
    ...[-0.75, 0.75].map((z) => can('x', 0.9, 1.15, [-8.05, side * 0.75, -0.9 + z], WHITE)),
    bar([-6.8, side * 1.6, 0.9], [-6.8, side * 2.7, 3.3], 0.16, SILVER),
    ...put(dish(1.8), 'up', [-6.8, side * 2.8, 3.4]),
  ]),
  can('z', 0.3, 1.9, [-6.35, 0, 1.15], STEEL),
];

/** Boxes, antennas and radiators that cover the outside of a Russian module, around x. */
function clutter(from: number, to: number, r: number, count: number, seed: number) {
  const colors = [CREAM, WHITE, STEEL, MOSS];
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c] = [chance(i, seed), chance(i, seed + 1), chance(i, seed + 2)];
    const size: Triple = [0.5 + 1.2 * a, 0.35 + 0.6 * b, 0.3];
    const part = block(size, [from + (to - from) * c, 0, r + 0.08], colors[i % 4]);
    return moved(part, roll((2 * Math.PI * (i + 0.6 * a)) / count));
  });
}

/** A wing of the Russian modules: four panels in a row on a thin mast, from the hull along x. */
const russianWing = (from: number, to: number, wide: number): BufferGeometry[] => {
  const root = from + 1.1;
  return [
    bar([from - 0.3, 0, 0], [root, 0, 0], 0.22, SILVER),
    bars(
      [
        [
          [from, 0, 0],
          [root, wide * 0.42, 0],
        ],
        [
          [from, 0, 0],
          [root, -wide * 0.42, 0],
        ],
      ],
      0.12,
      SILVER,
    ),
    ...put(cells(to - root, wide, [12, 2]), 'ahead', [root, 0, 0]),
  ];
};

/** Zarya, from its ball with the ports back to Zvezda. Its wings were folded to make room for the radiators. */
const zarya = (): BufferGeometry[] => [
  drum(
    [
      [0, 0],
      [0, 0.9],
      [0.5, 1.2],
      [1.5, 1.22],
      [2.1, 0.95],
      [2.6, 1.5],
      [3.4, 1.5],
      [4, 2.05],
      [6.4, 2.05],
      [6.5, 2.05],
      [8.4, 2.05],
      [9, 1.5],
      [11.4, 1.5],
      [12, 1.1],
      [12.6, 1],
      [12.6, 0],
    ],
    plates(CREAM, 4, 2.45, 8),
    16,
  ),
  // Tanks along its thinner part.
  ...[0.3, 0.85, 2.3, 2.85, 3.45, 5.98].map((a) =>
    can('x', 2.5, 0.42, [10.2, 1.68 * Math.cos(a), 1.68 * Math.sin(a)], STEEL),
  ),
  ...clutter(4.6, 8, 2.05, 9, 41),
  ...both((side) => [
    bar([3, side * 1.4, 0], [3, side * 2.5, 0], 0.22, SILVER),
    ...[0, 1, 2, 3, 4].map((k) =>
      block([2.9, 0.1, 0.9], [3, side * (2.55 + 0.2 * k), 0], k % 2 ? CELLS : SILVER),
    ),
  ]),
  bar([1, 0, 1], [1, 0, 2.7], 0.08, SILVER),
];

/** Zvezda, the oldest living room: a ball with ports, a thin part with the wings, and a thick one with the engines. */
const zvezda = (): BufferGeometry[] => [
  drum(
    [
      [0, 0.95],
      [0.5, 1.2],
      [2, 1.22],
      [2.6, 1.0],
      [2.8, 1.45],
      [6.2, 1.45],
      [7.4, 2.07],
      [9.2, 2.07],
      [9.3, 2.07],
      [11, 2.07],
      [11.1, 2.07],
      [12.6, 2.07],
      [12.8, 1.7],
      [12.9, 0],
    ],
    plates(WHITE, 7.45, 1.8, 8),
    16,
  ),
  ...clutter(8, 12, 2.07, 11, 53),
  ...clutter(3.2, 5.6, 1.45, 6, 61),
  // Its two engines beside the port for the ships, and antennas at the back.
  can('x', 0.5, 1.5, [13, 0, 0], SILVER),
  ...both((side) => [
    drum(
      [
        [12.7, 0.12],
        [12.9, 0.2],
        [13.25, 0.3],
      ],
      SHADE,
      10,
    ).translate(0, side * 1.3, 0),
    bar([12.5, side * 1.9, 1], [13.1, side * 3, 1.6], 0.08, SILVER),
    block([0.5, 0.06, 0.5], [13.1, side * 3, 1.6], WHITE),
    ...put(russianWing(1.4, 14.85, 2.9), side > 0 ? 'left' : 'right', [5.2, 0, 0]),
  ]),
  bar([11.8, 0, 2], [12.6, 0, 3.6], 0.1, SILVER),
  can('x', 0.25, 0.9, [12.6, 0, 3.7], CREAM),
];

/** Nauka, which hangs below Zvezda, with a long arm along its side. */
const nauka = (): BufferGeometry[] => [
  drum(
    [
      [0, 0.95],
      [0.4, 1.15],
      [1.6, 1.18],
      [2.2, 1.0],
      [2.4, 1.5],
      [5.4, 1.5],
      [6.2, 2.1],
      [8.4, 2.1],
      [8.5, 2.1],
      [10.6, 2.1],
      [11.4, 1.5],
      [12.4, 1.5],
      [12.9, 1.0],
      [12.9, 0],
    ],
    plates(WHITE, 6.3, 2.15, 8),
    16,
  ),
  ...[0.35, 0.95, 2.2, 2.8, 3.5, 5.9].map((a) =>
    can('x', 2.7, 0.42, [3.9, 1.7 * Math.cos(a), 1.7 * Math.sin(a)], STEEL),
  ),
  ...clutter(6.8, 10.4, 2.1, 9, 71),
  ...both((side) => put(russianWing(1.4, 14.6, 2.7), side > 0 ? 'left' : 'right', [11.5, 0, 0])),
  // The European arm, folded.
  ...reach(
    [
      [2.6, 0.5, -1.9],
      [7.6, 0.4, -2.75],
      [11.6, -0.3, -2.45],
    ],
    0.24,
  ),
  // Its radiator on the other side.
  block([3.6, 2.6, 0.1], [8.5, 0, 2.5], WHITE),
];

/** A small Russian module between a port and a ship: Poisk and Rassvet. */
const smallModule = (long: number): BufferGeometry[] => [
  drum(
    [
      [0, 0.9],
      [0.35, 0.95],
      [0.8, 1.27],
      [long / 2 - 0.05, 1.27],
      [long / 2 + 0.05, 1.27],
      [long - 0.8, 1.27],
      [long - 0.3, 0.9],
      [long, 0.9],
      [long, 0],
    ],
    plates(CREAM, 0.8, long / 2 - 0.8, 6),
    16,
  ),
  ...clutter(1, long - 1, 1.27, 4, long),
];

/** The back of Soyuz and Progress, with its flared skirt, engine and two wings, from x on. */
const engineModule = (x: number): BufferGeometry[] => [
  drum(
    [
      [x, 1.08],
      [x + 1.55, 1.1],
      [x + 1.65, 1.12],
      [x + 2.45, 1.34],
      [x + 2.5, 1.2],
      [x + 2.4, 0],
    ],
    (at) => (at > x + 1.55 && at < x + 1.66 ? SHADE : at > x + 1.6 ? WHITE : MOSS),
    14,
  ),
  drum(
    [
      [x + 2.3, 0.2],
      [x + 2.75, 0.42],
    ],
    SHADE,
    10,
  ),
  ...both((side) => [
    bar([x + 1, side * 1, 0], [x + 1, side * 1.5, 0], 0.12, SILVER),
    ...put(cells(3.85, 1.5, [4, 1], { thick: 0.05 }), side > 0 ? 'left' : 'right', [
      x + 1,
      side * 1.5,
      0,
    ]),
  ]),
];

/** Soyuz from its port along x: the round room, the capsule like a bell, and the engines. 7.3 m long. */
const soyuz = (): BufferGeometry[] => [
  drum(
    [
      [0, 0.65],
      [0.3, 0.65],
      [0.45, 0.85],
      [0.85, 1.08],
      [1.4, 1.13],
      [1.9, 1.08],
      [2.3, 0.88],
      [2.5, 0.62],
      [2.6, 0.62],
      [2.75, 0.8],
      [3.4, 1],
      [4.4, 1.09],
      [4.5, 1.09],
      [4.55, 1.0],
      [4.65, 1.0],
    ],
    (x) => (x < 0.35 ? SILVER : x < 2.4 ? MOSS : x < 4.5 ? SHADE : SILVER),
    14,
  ),
  ...engineModule(4.6),
  block([0.7, 0.06, 0.7], [1.4, 1.22, 0], WHITE),
  can('z', 0.05, 0.45, [1.4, 0, 1.14], DARK),
  bar([0.8, 0, 1], [0.6, 0, 1.9], 0.06, SILVER),
  can('x', 0.08, 0.5, [0.6, 0, 1.9], WHITE),
];

/** Progress looks like Soyuz, with a store and tanks in place of the capsule. */
const progress = (): BufferGeometry[] => [
  drum(
    [
      [0, 0.65],
      [0.3, 0.65],
      [0.6, 0.95],
      [0.95, 1.1],
      [2.4, 1.1],
      [2.9, 0.85],
      [2.95, 0.85],
      [3.05, 0.98],
      [4.5, 1.08],
      [4.6, 1.02],
    ],
    (x, angle) =>
      x < 0.35
        ? SILVER
        : x < 2.92
          ? shaded(CREAM, 0.85 + 0.2 * chance(Math.floor(angle * 1.3), 3))
          : MOSS,
    14,
  ),
  ...engineModule(4.6),
  bar([0.9, 0, 1], [0.6, 0, 1.9], 0.06, SILVER),
  can('x', 0.08, 0.5, [0.6, 0, 1.9], WHITE),
];

/** Dragon with its nose open at the port, 8.1 m long: the white capsule and the trunk with solar cells on one half. */
function dragon(): BufferGeometry[] {
  const bulge = solid(
    [
      [2.2, -0.35, 1.6],
      [2.2, 0.35, 1.6],
      [4, -0.45, 1.85],
      [4, 0.45, 1.85],
      [3.2, -0.3, 2.05],
      [3.2, 0.3, 2.05],
      [3.9, -0.32, 2.12],
      [3.9, 0.32, 2.12],
    ],
    WHITE,
  );
  return [
    drum(
      [
        [0, 0],
        [0, 0.8],
        [0.35, 0.82],
        [0.4, 1.25],
        [0.7, 1.4],
        [2.3, 1.72],
        [3.9, 1.98],
        [4.1, 1.98],
        [4.3, 1.86],
        [4.46, 1.83],
        [6.2, 1.83],
        [6.28, 1.83],
        [8.1, 1.83],
        [8.1, 1.7],
        [7.6, 0],
      ],
      (x, angle) => {
        if (x < 0.4) return STEEL;
        if (x > 7.5) return SHADE;
        if (x > 4.1 && x < 4.46) return SHADE;
        if (x < 4.46) return WHITE;
        if (x > 6.2 && x < 6.28) return STEEL;
        return Math.sin(angle) > 0
          ? shaded(NIGHT, 1 + 0.4 * chance(Math.floor(angle * 3.2), Math.floor(x)))
          : WHITE;
      },
      20,
    ),
    // Four bulges with the engines for an escape, and fins on the trunk.
    ...[0.6, 2.5, 3.75, 5.7].flatMap((a) =>
      [bulge.clone(), block([2.4, 0.08, 0.75], [6.9, 0, 2.1], WHITE)].map((part) =>
        moved(part, roll(a - Math.PI / 2)),
      ),
    ),
    // Two windows, and the lid of the nose, which swung aside on its hinge.
    ...[-0.3, 0.3].map((a) => {
      const window = moved(block([0.5, 0.42, 0.06], [0, 0, 0], DARK), nod(-0.2), [2.05, 0, 1.68]);
      return moved(window, roll(a));
    }),
    moved(
      drum(
        [
          [0, 0],
          [0, 1.25],
          [0.3, 1.08],
          [0.7, 0.55],
          [0.82, 0],
        ],
        (x) => (x > 0 ? WHITE : STEEL),
        14,
      ),
      nod(0.45),
      [0.75, 0, -2.4],
    ),
    bar([0.6, 0, -1.1], [0.85, 0, -1.7], 0.2, STEEL),
  ];
}

/** Cygnus XL, a silver barrel with two round wings like fans. About 8 m long. */
const cygnus = (): BufferGeometry[] => {
  const fan = (side: 1 | -1): BufferGeometry[] => {
    const at = (k: number, r: number): Triple => {
      const a = (k * Math.PI) / 5;
      return [7 + r * Math.cos(a), side * (3.75 + r * Math.sin(a)), 0.05];
    };
    const slices = Array.from({ length: 10 }, (_, k): Tile => {
      const middle = at(k + 0.5, 0.25);
      return [
        [middle, at(k + 0.06, 1.85), at(k + 0.94, 1.85), middle],
        shaded(CELLS, k % 2 ? 1.15 : 0.85),
      ];
    });
    return [
      drum(
        [
          [0, 0],
          [0, 1.9],
          [0.05, 1.9],
          [0.05, 0],
        ],
        BRASS,
        10,
      )
        .rotateY(-Math.PI / 2)
        .translate(7, side * 3.75, -0.03),
      tiles(slices),
      bar([7, side * 1.2, 0], [7, side * 2, 0], 0.16, SILVER),
    ];
  };
  return [
    drum(
      [
        [0, 0.95],
        [0.3, 0.98],
        [0.75, 1.52],
        [2.4, 1.535],
        [2.5, 1.535],
        [4.2, 1.535],
        [4.3, 1.535],
        [6, 1.52],
        [6.2, 1.2],
        [6.3, 1.32],
        [7.5, 1.32],
        [7.55, 0],
      ],
      (x, angle) =>
        x > 6.25
          ? shaded(GOLD, 0.75 + 0.3 * chance(Math.floor(angle * 1.6), 2))
          : shaded(SILVER, x % 1.8 > 0.55 && x % 1.8 < 0.75 ? 0.6 : 1.1),
      20,
    ),
    drum(
      [
        [7.5, 0.2],
        [8, 0.42],
      ],
      SHADE,
      12,
    ),
    ...both(fan),
  ];
};

/** The Russian part in a line behind, with what hangs below it and stands on it, and the ships at its ports. */
const russianModules = (): BufferGeometry[] => [
  ...put(zarya(), 'back', [-11.05, 0, LINE]),
  ...put(zvezda(), 'back', [-23.65, 0, LINE]),
  ...put(progress(), 'back', [-36.85, 0, LINE]),
  ...put(smallModule(4.05), 'up', [-24.95, 0, LINE + 1.15]),
  ...put(progress(), 'up', [-24.95, 0, LINE + 5.2]),
  ...put(smallModule(6), 'down', [-12.1, 0, LINE - 1.15]),
  ...put(progress(), 'down', [-12.1, 0, LINE - 7.15]),
  ...put(nauka(), 'down', [-24.95, 0, LINE - 1.15]),
  // Prichal, a ball with six ports.
  ...put(
    [
      drum(
        [
          [0, 0.8],
          [0.35, 0.8],
          [0.6, 1.2],
          [1.1, 1.56],
          [1.65, 1.68],
          [2.2, 1.56],
          [2.7, 1.2],
          [3, 0.8],
          [3.35, 0.8],
          [3.35, 0],
        ],
        plates(CREAM, 0.6, 1.05, 8),
        16,
      ),
      ...[0, 1, 2, 3].map((k) =>
        can('z', 0.4, 1.3, [1.65, 0, 1.75], STEEL).rotateX((k * Math.PI) / 2),
      ),
    ],
    'down',
    [-24.95, 0, LINE - 14.05],
  ),
  ...put(soyuz(), 'down', [-24.95, 0, LINE - 17.4]),
];

/** The wagon on the rails with Canadarm2, 17.6 m long, and the robot Dextre with its two arms. */
function robots(): BufferGeometry[] {
  const y = -9;
  const [shoulder, elbow, wrist]: Triple[] = [
    [5, y, 1.7],
    [3.6, y + 3.6, 8.2],
    [8.2, y + 7.3, 12.7],
  ];
  /** A ring around a tube of the arm, part of the way along it. */
  const cuff = (a: Triple, b: Triple, s: number) => {
    const at = (t: number) => a.map((value, i) => value + (b[i] - value) * t) as unknown as Triple;
    return beam(at(s - 0.025), at(s + 0.025), 0.44, SHADE);
  };
  return [
    block([0.6, 2.7, 3.1], [2.85, y, 0], SILVER),
    block([0.8, 3.6, 2.2], [3.6, y, 0], WHITE),
    block([1.4, 1.1, 0.9], [4.3, y - 1.1, 0.6], STEEL),
    block([0.7, 0.9, 1.5], [4.3, y + 1.3, -0.3], CREAM),
    // Three joints at each end, and one in the middle where both tubes lie side by side.
    can('z', 1.1, 0.42, [5, y, 0.6], WHITE),
    can('y', 0.95, 0.46, shoulder, STEEL),
    block([0.9, 0.8, 0.5], [4.6, y, 0], SILVER),
    beam(shoulder, elbow, 0.36, WHITE),
    cuff(shoulder, elbow, 0.12),
    cuff(shoulder, elbow, 0.88),
    can('x', 1.1, 0.48, elbow, STEEL),
    bar([elbow[0] + 0.3, elbow[1], elbow[2]], wrist, 0.36, WHITE),
    cuff(elbow, wrist, 0.14),
    cuff(elbow, wrist, 0.88),
    can('y', 0.95, 0.46, wrist, STEEL),
    beam(wrist, [9.1, y + 7.5, 13.9], 0.4, WHITE),
    bar([9.1, y + 7.5, 13.9], [9.1, y + 7.5, 15.3], 0.46, WHITE),
    bar([9.1, y + 7.5, 15.05], [9.1, y + 7.5, 15.2], 0.56, SHADE),
    // Dextre: a body, two shoulders and two folded arms.
    ...dextre([4.6, y - 3.2, 0.2]),
  ];
}

const dextre = ([x, y, z]: Triple): BufferGeometry[] => [
  bar([3.2, y, z], [x, y, z], 0.4, STEEL),
  block([0.8, 0.7, 2.4], [x, y, z], WHITE),
  block([0.6, 2.4, 0.5], [x, y, z + 1.3], SILVER),
  ...both((side) =>
    reach(
      [
        [x, y + side * 1.3, z + 1.3],
        [x + 1.5, y + side * 1.5, z + 0.6],
        [x + 0.6, y + side * 1.4, z - 0.8],
        [x + 1.4, y + side * 1.1, z - 1.4],
      ],
      0.2,
    ),
  ),
];

export function station(): MachineGeometry {
  const whole = build([
    ...innerTruss(),
    ...both(outboard),
    ...westernModules(),
    ...russianModules(),
    ...robots(),
    ...put(dragon(), 'ahead', [14.2, 0, LINE]),
    ...put(cygnus(), 'down', [-6.35, 0, LINE - 2.1]),
  ]);
  const places = whole.hull.getAttribute('position').array;
  for (let i = 0; i < places.length; i++) places[i] += MIDDLE[i % 3];
  return whole;
}
