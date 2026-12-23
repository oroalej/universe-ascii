import {
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  type Mesh,
  SphereGeometry,
} from 'three';
import type { CraftLook } from '@/core/missions/index.ts';
import {
  antenna,
  BLUE,
  both,
  box,
  build,
  COPPER,
  GOLD,
  paint,
  SILVER,
  type SpacecraftGeometry,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/**
 * The craft of the missions, in metres. x is the way ahead: the nose, the antenna, or the side that the engine pushes
 * to. Sizes: Wikipedia, "Saturn V", "Apollo command and service module" and "Apollo Lunar Module"; NASA, "Cassini
 * quick facts"; ESA, "Cassini spacecraft" and "Rosetta factsheet".
 */

const BLACK: Triple = [0.07, 0.07, 0.08];
const DARK: Triple = [0.2, 0.2, 0.23];
const FOIL: Triple = [0.98, 0.62, 0.2];
const SHADE: Triple = [0.5, 0.52, 0.56];
const ORANGE: Triple = [1, 0.36, 0.1];

const SIDES = 24;

/** Part of a rocket: a tube or a cone along x, with a colour for each of its sides. */
function stage(
  [from, to]: readonly [number, number],
  [wide, narrow]: readonly [number, number],
  color: Triple | ((side: number) => Triple),
): BufferGeometry {
  const geometry = new CylinderGeometry(narrow / 2, wide / 2, to - from, SIDES, 1, true)
    .toNonIndexed()
    .rotateZ(-Math.PI / 2)
    .translate((from + to) / 2, 0, 0);
  const at = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    // By the middle of the triangle.
    const [y, z] = [0, 1, 2].reduce(
      ([a, b], k) => [a + at.getY(i + k), b + at.getZ(i + k)],
      [0, 0],
    );
    const side = Math.floor(((Math.atan2(z, y) / (2 * Math.PI) + 1) % 1) * SIDES);
    const paintOf = typeof color === 'function' ? color(side) : color;
    colors.push(...paintOf, ...paintOf, ...paintOf);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** The roll pattern: black and white fields by which cameras could see how the rocket turns. */
const checks =
  (fields: number, first = 0) =>
  (side: number): Triple =>
    Math.floor((side * fields) / SIDES + first) % 2 === 0 ? BLACK : WHITE;

/** An engine, which opens towards -x. */
const nozzle = (from: number, to: number, width: number, y = 0, z = 0, color: Triple = DARK) => {
  const bell = new CylinderGeometry(width * 0.2, width / 2, from - to, 14, 1, true);
  return paint(bell.rotateZ(-Math.PI / 2), color, [(from + to) / 2, y, z]);
};
const lid = (x: number, width: number, color: Triple) =>
  paint(new CylinderGeometry(width / 2, width / 2, 0.05, SIDES).rotateZ(Math.PI / 2), color, [
    x,
    0,
    0,
  ]);

// The Saturn V by height above its lower end, m.
const HEIGHTS = {
  first: 0,
  second: 42.1,
  taper: 64,
  third: 70.5,
  unit: 84.9,
  adapter: 85.8,
  service: 94.3,
  capsule: 98.8,
  tower: 102.3,
  top: 110.6,
};
const WIDE = 10.06;
const THIRD = 6.6;
const APOLLO = 3.91;

function firstStage(): BufferGeometry[] {
  return [
    stage([2.5, 13], [WIDE, WIDE], checks(8)),
    stage([13, 25], [WIDE, WIDE], WHITE),
    stage([25, 28.5], [WIDE, WIDE], checks(4)),
    stage([28.5, 38], [WIDE, WIDE], WHITE),
    stage([38, HEIGHTS.second], [WIDE, WIDE], checks(4, 1)),
    lid(2.5, WIDE, DARK),
    lid(41.6, WIDE, SHADE),
    nozzle(3, -1.5, 3.7),
    ...[0, 1, 2, 3].flatMap((i) => {
      const [y, z] = [Math.cos((i + 0.5) * (Math.PI / 2)), Math.sin((i + 0.5) * (Math.PI / 2))];
      const fin = paint(
        new CylinderGeometry(0.2, 3.2, 6, 3, 1).scale(1, 1, 0.12),
        WHITE,
        [0, 0, 0],
      );
      fin
        .rotateZ(-Math.PI / 2)
        .translate(4, 0, 5.8)
        .rotateX(-Math.atan2(y, z));
      const cover = paint(new CylinderGeometry(0.6, 2.1, 7, 12), WHITE, [0, 0, 0]);
      cover.rotateZ(-Math.PI / 2).translate(4.2, y * 4.6, z * 4.6);
      return [nozzle(3, -1.5, 3.7, y * 4.4, z * 4.4), fin, cover];
    }),
  ];
}

/** The ring between the first two stages, which fell off by itself. */
const skirt = () => [stage([HEIGHTS.second, 47.6], [WIDE, WIDE], checks(4, 1))];

function secondStage(): BufferGeometry[] {
  return [
    stage([47.6, HEIGHTS.taper], [WIDE, WIDE], WHITE),
    lid(47.8, WIDE, SHADE),
    nozzle(47.8, 44.4, 2),
    ...[0, 1, 2, 3].map((i) =>
      nozzle(47.8, 44.4, 2, 2.6 * Math.cos((i * Math.PI) / 2), 2.6 * Math.sin((i * Math.PI) / 2)),
    ),
    stage([HEIGHTS.taper, HEIGHTS.third], [WIDE, THIRD], checks(4)),
  ];
}

function thirdStage(): BufferGeometry[] {
  return [
    stage([HEIGHTS.third, 74], [THIRD, THIRD], checks(4)),
    stage([74, HEIGHTS.unit - 1], [THIRD, THIRD], WHITE),
    stage([HEIGHTS.unit - 1, HEIGHTS.adapter], [THIRD, THIRD], checks(4, 1)),
    lid(HEIGHTS.third + 0.1, THIRD, SHADE),
    lid(HEIGHTS.adapter, THIRD, DARK),
    nozzle(HEIGHTS.third, HEIGHTS.third - 3.3, 2),
  ];
}

const adapter = () => [stage([HEIGHTS.adapter, HEIGHTS.service], [THIRD, APOLLO], WHITE)];

/** Command and service module, along x with the nose ahead. `at` is the end of the engine room. */
function commandShip(at: number, capsule = true): BufferGeometry[] {
  const [bottom, top] = [at, at + 4.5];
  return [
    stage([bottom, top], [APOLLO, APOLLO], (side) => (side % 6 === 0 ? SHADE : [0.8, 0.82, 0.86])),
    lid(bottom, APOLLO, SHADE),
    nozzle(bottom, bottom - 2.9, 2.5, 0, 0, [0.42, 0.38, 0.36]),
    // Four sets of small thrusters around the hull, and the antenna for the way to the Moon.
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2 + 0.4;
      return box([0.9, 0.5, 0.5], [top - 1.2, 2.05 * Math.cos(a), 2.05 * Math.sin(a)], DARK);
    }),
    box([0.1, 0.1, 1.6], [bottom + 0.4, 0, -2.5], SILVER),
    ...both((side) => [
      tube('x', 0.15, 0.79, [bottom + 0.05, side * 0.42, -3.3], WHITE),
      tube('x', 0.15, 0.79, [bottom + 0.85, side * 0.42, -3.3], WHITE),
    ]),
    ...(capsule ? commandModule(top) : []),
  ];
}

const commandModule = (at: number, color: Triple = [0.78, 0.8, 0.85]): BufferGeometry[] => [
  stage([at, at + 0.35], [APOLLO, APOLLO], DARK),
  stage([at + 0.35, at + 3], [APOLLO, 1.1], (side) => (side % 8 === 3 ? BLACK : color)),
  stage([at + 3, at + 3.48], [1.1, 0.7], SILVER),
  lid(at + 3.46, 0.7, DARK),
  lid(at, APOLLO, [0.35, 0.26, 0.2]),
];

const escapeTower = (): BufferGeometry[] => {
  const { tower, top } = HEIGHTS;
  return [
    // It also covers the capsule.
    stage([98.8, tower], [APOLLO + 0.15, 0.9], WHITE),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2;
      return box([3.2, 0.14, 0.14], [tower + 1.4, 0.45 * Math.cos(a), 0.45 * Math.sin(a)], DARK);
    }),
    tube('x', top - tower - 3, 0.66, [(top + tower + 3) / 2, 0, 0], WHITE),
    stage([top - 0.1, top + 0.6], [0.66, 0.1], WHITE),
  ];
};

/** What a lander has below its cabin: tanks in an eight-sided frame, on four legs with round feet. */
function landerBase(folded = false): BufferGeometry[] {
  const reach = folded ? 2.5 : 4.4;
  return [
    paint(new CylinderGeometry(2.28, 2.28, 1.65, 8).rotateZ(Math.PI / 2), FOIL, [2.4, 0, 0]),
    paint(new CylinderGeometry(2.1, 2.1, 0.14, 8).rotateZ(Math.PI / 2), BLACK, [3.27, 0, 0]),
    nozzle(1.6, 0.55, 1.5),
    ...[0, 1, 2, 3].flatMap((i) => {
      const turned = (geometry: BufferGeometry) => geometry.rotateX((i * Math.PI) / 2);
      const strut = (from: Triple, to: Triple, width: number, color: Triple) =>
        turned(beam(from, to, width, color));
      const foot = paint(new CylinderGeometry(0.47, 0.35, 0.16, 14).rotateZ(-Math.PI / 2), SILVER, [
        ...([0.1, 0, reach] as const),
      ]);
      return [
        turned(foot),
        strut([0.15, 0, reach], [3.1, 0, 2.2], 0.2, FOIL),
        strut([1.1, 0, reach * 0.86], [1.7, 0.9, 2], 0.1, BLACK),
        strut([1.1, 0, reach * 0.86], [1.7, -0.9, 2], 0.1, BLACK),
      ];
    }),
    // The ladder is on the front leg.
    ...both((side) => [beam([0.9, side * 0.2, 4], [3.1, side * 0.2, 2.35], 0.05, SILVER)]),
  ];
}

/** A thin bar between two places. */
function beam(from: Triple, to: Triple, width: number, color: Triple): BufferGeometry {
  const [x, y, z] = to.map((value, i) => value - from[i]);
  const length = Math.hypot(x, y, z);
  const bar = new CylinderGeometry(width / 2, width / 2, length, 6).rotateZ(-Math.PI / 2);
  bar.rotateY(-Math.asin(z / length));
  // First up or down, and then around the vertical.
  const flat = Math.hypot(x, y);
  if (flat > 1e-6) bar.rotateZ(Math.atan2(y, x));
  return paint(bar, color, [0, 1, 2].map((i) => (from[i] + to[i]) / 2) as unknown as Triple);
}

/** The cabin of a lander, with its own engine underneath. `at` is where it stands on the base. */
function landerCabin(at: number): BufferGeometry[] {
  return [
    nozzle(at + 0.25, at - 0.35, 0.8),
    tube('z', 1.9, 2.34, [at + 1.25, 0, 0.75], SILVER),
    box([1.9, 1.7, 1.6], [at + 1.2, 0, -0.9], DARK),
    ...both((side) => [
      paint(new SphereGeometry(0.75, 14, 10), SHADE, [at + 0.85, side * 1.6, 0]),
      box([0.55, 0.5, 0.06], [at + 1.55, side * 0.62, 1.72], BLACK),
      box([0.12, 0.5, 0.5], [at + 1.9, side * 1.9, 1], SILVER),
      box([0.12, 0.5, 0.5], [at + 1.9, side * 1.9, -1], SILVER),
    ]),
    box([1, 0.8, 0.06], [at + 0.45, 0, 1.72], GOLD),
    tube('x', 0.5, 0.85, [at + 2.6, 0, 0], SILVER),
    lid(at + 2.86, 0.8, BLACK),
    box([0.7, 0.7, 0.14], [at + 2.4, 0, 1.4], WHITE),
    tube('y', 0.1, 0.66, [at + 2.6, 1.3, 0.3], WHITE),
  ];
}

/** Where the cabin of Eagle begins, m above the ground. */
const CABIN = 3.35;

const cassiniBody = (): BufferGeometry[] => [
  // A dish of 4 m, on a stack of electronics, tanks and two engines.
  antenna(4, [0, 0, 0], WHITE)
    .rotateY(-Math.PI / 2)
    .translate(2.4, 0, 0),
  tube('x', 0.7, 1.4, [3.2, 0, 0], SHADE),
  paint(new CylinderGeometry(1.05, 1.05, 0.9, 12).rotateZ(Math.PI / 2), DARK, [1.9, 0, 0]),
  stage([-1.9, 1.5], [1.5, 1.5], FOIL),
  stage([-2.6, -1.9], [2.1, 1.5], GOLD),
  ...both((side) => [nozzle(-2.6, -3.3, 0.75, side * 0.42)]),
  // Three power sources at the lower end, where they warm nothing else.
  ...[0.6, 2.7, 4.8].map((a) =>
    beam(
      [-2.2, Math.cos(a) * 0.9, Math.sin(a) * 0.9],
      [-2.4, Math.cos(a) * 2.2, Math.sin(a) * 2.2],
      0.42,
      BLACK,
    ),
  ),
  // The cameras look out to one side, and the long arm of the magnetometer to the other.
  box([1.1, 1, 0.9], [0.9, 0, 1.3], GOLD),
  tube('z', 1, 0.45, [1.1, 0.2, 2], DARK),
  box([0.9, 0.9, 0.7], [0.4, 0, -1.2], GOLD),
  beam([1.6, -0.6, -0.6], [1.6, -8.4, -8.4], 0.16, GOLD),
  ...[2.2, 3.1, 4.7].map((a) =>
    beam(
      [-0.6, 0, 0.7],
      [-0.6 + 3 * Math.sin(a), 6 * Math.cos(a), 6 * Math.abs(Math.sin(a))],
      0.07,
      COPPER,
    ),
  ),
];

/** The lander for Titan behind its heat shield, 2.7 m wide. */
const huygensBody = (at: Triple): BufferGeometry[] => [
  // The back cover: a dark cone with a lid in the middle and a few openings.
  paint(
    new CylinderGeometry(1.0, 1.0, 0.03, SIDES),
    [0.42, 0.25, 0.12],
    [at[0], at[1] - 0.69, at[2]],
  ),
  paint(new CylinderGeometry(0.5, 0.5, 0.06, SIDES), SILVER, [at[0], at[1] - 0.71, at[2]]),
  ...[0, 1, 2, 3, 4, 5].map((k) => {
    const a = (k * Math.PI) / 3;
    return box(
      [0.16, 0.08, 0.16],
      [at[0] + 0.8 * Math.cos(a), at[1] - 0.72, at[2] + 0.8 * Math.sin(a)],
      k % 2 ? WHITE : DARK,
    );
  }),
  paint(new CylinderGeometry(0.35, 1.35, 0.65, SIDES), [0.72, 0.42, 0.2], at),
  paint(new CylinderGeometry(0.7, 1.2, 0.35, SIDES).rotateX(Math.PI), GOLD, [
    at[0],
    at[1] - 0.5,
    at[2],
  ]),
];

/** What is left of it after the entry: the heat shield falls away early. */
const huygensInside = (): BufferGeometry[] => [
  tube('x', 0.35, 1.2, [0.1, 0, 0], GOLD),
  tube('x', 0.25, 1.3, [-0.15, 0, 0], SILVER),
  lid(-0.29, 1, DARK),
  lid(-0.33, 0.7, GOLD),
  ...both((side) => [tube('x', 0.2, 0.16, [-0.35, side * 0.38, 0.1], SILVER)]),
  tube('x', 0.3, 0.12, [0.4, 0.3, 0], SILVER),
];

/** The main parachute, 8.3 m wide. The length of its lines is a guess. */
function huygensParachute(): BufferGeometry[] {
  const dome = new SphereGeometry(4.4, 24, 6, 0, Math.PI * 2, 0.08, Math.PI * 0.36)
    .rotateZ(-Math.PI / 2)
    .scale(0.75, 1, 1)
    .translate(17.5, 0, 0);
  const lines = Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    return beam([0.4, 0, 0], [18.8, 4 * Math.cos(a), 4 * Math.sin(a)], 0.05, SHADE);
  });
  return [paint(dome, WHITE, [0, 0, 0]), ...lines, ...huygensInside()];
}

/** Water ice as brown as the haze that settles on it. */
const PEBBLE: Triple = [0.62, 0.47, 0.3];

/**
 * Huygens on the ground, with rounded pebbles around it and the parachute beside it. Its own picture shows pebbles of
 * 4 and 15 cm (ESA, "First colour view of Titan's surface"). Where they lie here is made up, and so is the place of the
 * parachute.
 */
function huygensLanded(): BufferGeometry[] {
  const ground = -0.35;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pebbles = Array.from({ length: 240 }, (_, k) => {
    const chance = (k * 0.7548776662) % 1;
    const away = 0.95 + 11 * (k / 240) ** 1.25 + 0.5 * chance;
    const a = k * golden + 2 * chance;
    const size = 0.04 + 0.11 * ((k * 0.569840291) % 1) ** 2;
    const shade = 0.75 + 0.5 * chance;
    return paint(
      new SphereGeometry(size / 2, 7, 5).scale(0.7, 1.1, 0.9),
      [PEBBLE[0] * shade, PEBBLE[1] * shade, PEBBLE[2] * shade],
      [ground + size * 0.2, away * Math.cos(a), away * Math.sin(a)],
    );
  });
  // Fallen in, with folds.
  const cloth = new SphereGeometry(4.4, 40, 10, 0, Math.PI * 2, 0, Math.PI * 0.36).rotateZ(
    -Math.PI / 2,
  );
  const at = cloth.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [y, z] = [at.getY(i), at.getZ(i)];
    const [a, r] = [Math.atan2(z, y), Math.hypot(y, z)];
    const edge = 1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(8 * a);
    const fold = 0.16 + 0.13 * Math.sin(5 * a + 1.3 * r) + 0.1 * Math.sin(1.9 * y - 1.1 * z);
    at.setXYZ(i, 0.05 + Math.max(0, fold) * (4 - r) * 0.4, y * edge, 0.8 * z * edge);
  }
  cloth.computeVertexNormals();
  const middle: Triple = [ground, 13, -9];
  const lines = [-2, -0.7, 0.7, 2].map((k) =>
    beam([ground + 0.6, 0, 0], [ground + 0.05, 10 + k * 0.6, -7 + k], 0.02, SHADE),
  );
  return [...huygensInside(), ...pebbles, paint(cloth, WHITE, middle), ...lines];
}

const rosettaBody = (): BufferGeometry[] => [
  box([2, 2.1, 2.8], [0, 0, 0], [0.24, 0.23, 0.25]),
  box([0.06, 1.8, 2.5], [1.02, 0, 0], GOLD),
  // Cameras and other instruments on the side of the comet, and the dish on the side of the Sun.
  tube('x', 0.9, 0.5, [1.3, 0.5, 0.8], SILVER),
  tube('x', 0.6, 0.34, [1.25, -0.2, 0.9], DARK),
  box([0.5, 0.7, 0.6], [1.2, -0.5, -0.5], WHITE),
  tube('x', 0.7, 0.3, [1.3, 0.6, -0.3], SILVER),
  antenna(2.2, [0, 0, 0], WHITE).rotateX(Math.PI).translate(-0.3, 0, 2.1),
  tube('z', 0.8, 0.3, [-0.3, 0, 1.7], SHADE),
  ...both((side) => [box([0.12, 1.4, 0.12], [0, side * 1.7, 0], SILVER)]),
];

/** Two wings of 14 m, each of five panels. */
const rosettaWings = (): BufferGeometry[] =>
  both((side) =>
    [0, 1, 2, 3, 4].map((i) => box([2.28, 2.66, 0.05], [0, side * (3.6 + i * 2.76), 0], BLUE)),
  );

const philaeBody = (at: Triple, legs = false): BufferGeometry[] => [
  paint(new CylinderGeometry(0.5, 0.5, 0.8, 8).rotateZ(Math.PI / 2), [0.3, 0.38, 0.75], at),
  // Solar cells on top too, around the opening for the drill and the cameras.
  lid(0, 0.92, [0.16, 0.22, 0.55]).translate(at[0] + 0.41, at[1], at[2]),
  ...[-0.24, 0, 0.24].flatMap((k) => [
    box([0.02, 0.84, 0.025], [at[0] + 0.45, at[1], at[2] + k], [0.55, 0.62, 0.85]),
    box([0.02, 0.025, 0.84], [at[0] + 0.45, at[1] + k, at[2]], [0.55, 0.62, 0.85]),
  ]),
  box([0.12, 0.3, 0.2], [at[0] + 0.46, at[1] + 0.1, at[2] - 0.2], GOLD),
  tube('x', 0.3, 0.05, [at[0] + 0.55, at[1] - 0.25, at[2] + 0.2], SILVER),
  ...(legs
    ? [0, 2.1, 4.2].map((a) =>
        beam(
          [at[0] - 0.3, 0, 0],
          [at[0] - 0.95, 1.35 * Math.cos(a), 1.35 * Math.sin(a)],
          0.06,
          SILVER,
        ),
      )
    : []),
];

/** Three parachutes of 25 m over the capsule. */
function parachutes(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    const [y, z] = [15 * Math.cos(a), 15 * Math.sin(a)];
    const dome = new SphereGeometry(12.7, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)
      .toNonIndexed()
      .rotateZ(-Math.PI / 2)
      .scale(0.8, 1, 1);
    const at = dome.getAttribute('position');
    const colors: number[] = [];
    for (let k = 0; k < at.count; k += 3) {
      const [cy, cz] = [0, 1, 2].reduce(
        ([p, q], n) => [p + at.getY(k + n), q + at.getZ(k + n)],
        [0, 0],
      );
      const stripe = Math.floor(((Math.atan2(cz, cy) / (2 * Math.PI) + 1) % 1) * 24) % 4 < 2;
      for (let n = 0; n < 3; n++) colors.push(...(stripe ? ORANGE : WHITE));
    }
    dome.setAttribute('color', new Float32BufferAttribute(colors, 3));
    dome.deleteAttribute('uv');
    // Leaning outwards, each on its own lines.
    dome
      .rotateZ(Math.cos(a) * 0.28)
      .rotateY(-Math.sin(a) * 0.28)
      .translate(38, y, z);
    parts.push(dome);
    for (let k = 0; k < 6; k++) {
      const b = (k * Math.PI) / 3;
      parts.push(beam([3.4, 0, 0], [40, y + 12 * Math.cos(b), z + 12 * Math.sin(b)], 0.12, SHADE));
    }
  }
  return [...parts, ...commandModule(0, [0.52, 0.4, 0.3])];
}

/** The fire of an engine, m: where it starts on x, how wide it is, how far it goes towards -x, and its colour. */
export interface Fire {
  at: number;
  width: number;
  length: number;
  color: Triple;
  /** How much wider it gets, which is more in empty space. */
  spread: number;
  /** Some fuels burn with hardly any light. */
  light: number;
  /** For one that does not go along the axis of the craft: where it starts, and the way it goes, on y and z. */
  aside?: { from: Triple; way: number };
}

/** Something that came off a craft, and moves away from it by itself. */
export interface LoosePart {
  geometry: BufferGeometry;
  /** Moves the mesh to where it is so many seconds after the look began. False hides it. */
  move: (mesh: Mesh, seconds: number) => boolean;
}

export interface MissionModel {
  geometry: SpacecraftGeometry;
  /** Where the place of the craft is in the model, m along x. Looks of the same family measure x from the same end. */
  origin: number;
  fires?: Fire[];
  loose?: LoosePart[];
}

/** Falls behind a rocket that still pushes, and tumbles slowly. */
const dropped =
  (acceleration: number, spin: number, away = 0) =>
  (mesh: Mesh, seconds: number): boolean => {
    mesh.position.set(
      -0.5 * acceleration * seconds ** 2 - 2 * seconds,
      away * seconds,
      away * seconds,
    );
    mesh.rotation.set(0, spin * seconds, spin * 0.6 * seconds);
    return seconds < 60;
  };

const ease = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

const RP1: Triple = [1, 0.5, 0.13];
const HYDROGEN: Triple = [0.45, 0.62, 1];
const STORABLE: Triple = [0.75, 0.7, 0.72];

const { service, third } = HEIGHTS;
/** Where the lander stands on the third stage, and how high it is, m. */
const LANDER = { at: HEIGHTS.adapter - 0.6, height: CABIN + 2.86 };
/** From the engine room of Columbia to its nose, and to the feet of the lander docked to that. */
const NOSE = 8;
const DOCKED = NOSE + LANDER.height;
const adapterPanels = (): LoosePart[] =>
  [0, 1, 2, 3].map((i) => {
    const a = (i + 0.5) * (Math.PI / 2);
    const panel = new CylinderGeometry(
      APOLLO / 2,
      THIRD / 2,
      8.5,
      6,
      1,
      true,
      i * (Math.PI / 2),
      Math.PI / 2,
    );
    const geometry = paint(panel.rotateZ(-Math.PI / 2), WHITE, [HEIGHTS.adapter + 4.25, 0, 0]);
    return {
      geometry,
      move: (mesh, seconds) => {
        // The turn has made the angle count from z towards -y.
        mesh.position.set(0.5 * seconds, -Math.sin(a) * 1.4 * seconds, Math.cos(a) * 1.4 * seconds);
        return seconds < 200;
      },
    };
  });

/** Columbia pulls away, turns around and comes back to dock with the lander: 520 seconds in all. */
const TURNAROUND = 520;
const turnaround = (mesh: Mesh, seconds: number): boolean => {
  const share = seconds / TURNAROUND;
  const away = 15 * (ease(share / 0.3) - ease((share - 0.6) / 0.4));
  const turn = Math.PI * ease((share - 0.25) / 0.35);
  // It turns around its middle, and ends nose to nose with the lander.
  const middle = 3.5;
  const docked = LANDER.at + LANDER.height + NOSE - middle;
  mesh.position.set(service + middle + (docked - service - middle) * share + away, 0, 0);
  mesh.rotation.set(0, 0, turn);
  return share <= 1;
};

const lander = (at: number): BufferGeometry[] =>
  [...landerBase(true), ...landerCabin(CABIN)].map((part) => part.translate(at, 0, 0));

/** The tower next to the rocket, on its platform, over the pit that leads the fire away to both sides. */
function launchTower(): BufferGeometry[] {
  const red: Triple = [0.85, 0.16, 0.1];
  const [foot, floor, top] = [6.7, 14.3, 130.1];
  const [north, half] = [21, 6];
  const corners = [-half, half].flatMap((y) => [-half, half].map((z) => [y, north + z] as const));
  const parts = [
    // Its long side points from the rocket to the tower.
    ...both((side) => [box([floor - foot, 14, 49], [(foot + floor) / 2, side * 13.7, 9], SHADE)]),
    box([floor - foot, 13.7, 27], [(foot + floor) / 2, 0, 20.4], SHADE),
    box([floor - foot, 13.7, 8.5], [(foot + floor) / 2, 0, -11.2], SHADE),
    ...both((y) =>
      [-1, 0.2, 1].map((z) => box([foot, 3, 3], [foot / 2, y * 17, 9 + z * 20], DARK)),
    ),
    box([top - floor, 3.4, 3.4], [(top + floor) / 2, 0, north], [0.5, 0.12, 0.1]),
    // The crane on top.
    box([3, 4, 5], [top + 1.5, 0, north], red),
    box([1.6, 1.8, 34], [top + 4, 0, north - 9], red),
  ];
  for (const [y, z] of corners) parts.push(beam([floor, y, z], [top, y, z], 0.9, red));
  const floors = 17;
  for (let i = 0; i <= floors; i++) {
    const x = floor + ((top - floor) * i) / floors;
    const next = x + (top - floor) / floors;
    parts.push(box([0.5, 2 * half, 2 * half], [x, 0, north], red));
    if (i === floors) break;
    for (const side of [-1, 1]) {
      const turn = i % 2 ? side : -side;
      parts.push(
        beam(
          [x, -half * turn, north - half * side],
          [next, half * turn, north - half * side],
          0.45,
          red,
        ),
      );
      parts.push(
        beam(
          [x, half * side, north - half * turn],
          [next, half * side, north + half * turn],
          0.45,
          red,
        ),
      );
    }
  }
  // Nine arms, swung back at launch.
  for (const x of [26, 40, 55, 66, 75, 84, 93, 101, 110]) {
    parts.push(beam([x, half, north - half], [x, half + 15, north - half + 3], 1.5, red));
  }
  return parts;
}

const LOOKS: Readonly<Record<CraftLook, () => MissionModel>> = {
  'launch-tower': () => ({
    geometry: build(launchTower()),
    origin: 0,
    fires: [-1, 1].map((way) => ({
      ...{ at: 0, width: 15, length: 130, color: [1, 0.72, 0.45] as const, spread: 2, light: 0.8 },
      aside: { from: [5, 0, way * 9] as const, way: (way * Math.PI) / 2 },
    })),
  }),
  'saturn-v': () => ({
    geometry: build([
      ...[firstStage(), skirt(), secondStage(), thirdStage(), adapter()].flat(),
      ...[commandShip(service, false), escapeTower()].flat(),
    ]),
    origin: 55.5,
    fires: [{ at: -1.5, width: 11, length: 150, color: RP1, spread: 1.2, light: 1.1 }],
  }),
  'saturn-v-upper': () => ({
    geometry: build([
      ...[skirt(), secondStage(), thirdStage(), adapter()].flat(),
      ...[commandShip(service, false), escapeTower()].flat(),
    ]),
    origin: 76,
    fires: [{ at: 44.4, width: 7, length: 70, color: HYDROGEN, spread: 4, light: 0.9 }],
    loose: [{ geometry: build(firstStage()).hull, move: dropped(5, 0.02) }],
  }),
  'saturn-v-bare': () => ({
    geometry: build([secondStage(), thirdStage(), adapter(), commandShip(service)].flat()),
    origin: 73,
    fires: [{ at: 44.4, width: 7, length: 70, color: HYDROGEN, spread: 4, light: 0.9 }],
    loose: [
      { geometry: build(skirt()).hull, move: dropped(4, 0.05) },
      {
        // The tower flies ahead and aside with an engine of its own.
        geometry: build(escapeTower()).hull,
        move: (mesh, seconds) => {
          mesh.position.set(14 * seconds + 6 * seconds ** 2, 0, 5 * seconds + 2 * seconds ** 2);
          return seconds < 30;
        },
      },
    ],
  }),
  'third-stage': () => ({
    geometry: build([thirdStage(), adapter(), commandShip(service)].flat()),
    origin: 85,
    fires: [{ at: third - 3.3, width: 2, length: 42, color: HYDROGEN, spread: 5, light: 0.9 }],
    loose: [{ geometry: build(secondStage()).hull, move: dropped(4, 0.02) }],
  }),
  turnaround: () => ({
    geometry: build([...thirdStage(), ...lander(LANDER.at)]),
    origin: 96,
    loose: [...adapterPanels(), { geometry: build(commandShip(-3.5)).hull, move: turnaround }],
  }),
  // Columbia now flies backwards: its nose is ahead, and the third stage in front of it.
  'apollo-stack': () => ({ ...docked(true), origin: 13 }),
  'apollo-docked': () => ({
    ...docked(false),
    origin: 6,
    fires: [{ at: -2.9, width: 2.3, length: 22, color: STORABLE, spread: 2, light: 0.42 }],
    loose: [
      {
        geometry: thirdStageAhead(),
        // Springs push the pair off the third stage.
        move: (mesh, seconds) => {
          mesh.position.set(1 + 0.3 * seconds, 0, 0);
          return seconds < 3000;
        },
      },
    ],
  }),
  // Without the lower half of the lander, which stayed on the Moon.
  'apollo-reunited': () => ({
    geometry: build([...commandShip(0), ...facingColumbia(landerCabin(CABIN))]),
    origin: 6,
  }),
  columbia: () => ({
    geometry: build(commandShip(0)),
    origin: 4,
    fires: [{ at: -2.9, width: 2.3, length: 22, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  capsule: () => ({
    geometry: build(commandModule(0, [0.6, 0.5, 0.42])),
    origin: 1.2,
    // Not an engine: the air glows in front of the heat shield, and streams past it.
    fires: [{ at: -0.6, width: 4.6, length: -24, color: RP1, spread: 0.7, light: 0.5 }],
  }),
  parachutes: () => ({ geometry: build(parachutes()), origin: 24 }),
  eagle: () => ({
    geometry: build([...landerBase(), ...landerCabin(CABIN)]),
    origin: 0,
    fires: [{ at: 0.55, width: 1.4, length: 9, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  'eagle-upper': () => ({
    geometry: build(landerCabin(CABIN)),
    origin: 4.7,
    fires: [{ at: CABIN - 0.35, width: 0.75, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  'eagle-base': () => ({ geometry: build(landerBase()), origin: 0 }),
  'cassini-huygens': () => ({
    geometry: build([...cassiniBody(), ...huygensBody([0, 1.6, 0])]),
    origin: 0,
    fires: [{ at: -3.3, width: 0.7, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  cassini: () => ({
    geometry: build(cassiniBody()),
    origin: 0,
    fires: [{ at: -3.3, width: 0.7, length: 7, color: STORABLE, spread: 2, light: 0.42 }],
  }),
  huygens: () => ({
    // On Cassini it looks to the side, and here ahead.
    geometry: build(huygensBody([0, 0, 0]).map((part) => part.rotateZ(-Math.PI / 2))),
    origin: 0,
    fires: [{ at: 0.4, width: 2.9, length: 14, color: RP1, spread: 0.7, light: 0.5 }],
  }),
  'huygens-parachute': () => ({ geometry: build(huygensParachute()), origin: 9 }),
  'huygens-landed': () => ({ geometry: build(huygensLanded()), origin: -0.35 }),
  'rosetta-philae': () => ({
    geometry: build([...rosettaBody(), ...philaeBody([0, 0, -1.9])], rosettaWings()),
    origin: 0,
  }),
  rosetta: () => ({ geometry: build(rosettaBody(), rosettaWings()), origin: 0 }),
  philae: () => ({ geometry: build(philaeBody([0, 0, 0], true)), origin: 0 }),
};

const facingColumbia = (lander: BufferGeometry[]): BufferGeometry[] =>
  lander.map((part) => part.rotateY(Math.PI).translate(DOCKED, 0, 0));

/** Columbia nose to nose with the lander, and with the third stage if that is still there. */
function docked(stageToo: boolean): Pick<MissionModel, 'geometry'> {
  const eagle = [...landerBase(true), ...landerCabin(CABIN)];
  const geometry = build([...commandShip(0), ...facingColumbia(eagle)]);
  if (stageToo) geometry.hull = build([geometry.hull, thirdStageAhead()]).hull;
  return { geometry };
}

/** The third stage as Columbia sees it when it has docked with the lander inside. */
const thirdStageAhead = (): BufferGeometry =>
  build(thirdStage())
    .hull.rotateZ(Math.PI)
    .translate(LANDER.at + DOCKED, 0, 0);

const known = new Map<CraftLook, MissionModel>();

/** The model of a look, made when it is first seen. */
export function missionModel(look: CraftLook): MissionModel {
  let model = known.get(look);
  if (!model) known.set(look, (model = LOOKS[look]()));
  return model;
}
