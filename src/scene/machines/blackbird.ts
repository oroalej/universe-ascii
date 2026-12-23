import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import {
  cover,
  frame,
  type MachineGeometry,
  oval,
  pair,
  type Point,
  type Rib,
  type Section,
  skin,
  straight,
  stripe,
  type Surface,
  wing,
} from '@/scene/machines/shapes.ts';
import { bell, box, build, lathe, type Triple } from '@/scene/parts/craft.ts';

/**
 * The SR-71A Blackbird in metres, as it flies: wheels in, and both cones pulled back. x is the way ahead. Sizes: NASA,
 * "SR-71 Blackbird", fact sheet FS-030 (32.74 m long, 16.94 m wide, 5.64 m high) and Aircraft Engine Historical
 * Society, "SR-71 propulsion system" (cones of 26 degrees, intakes that point 3.2 degrees inwards and 5.6 down). The
 * published height counts from the ground to the fins of an aircraft on its wheels. The rest is drawn after pictures.
 */

const LENGTH = 32.74;
/** Places along the aircraft are counted from the tip of the nose. */
const at = (station: number): number => LENGTH / 2 - station;

/** The black paint, a little lighter than it is so that it does not vanish in the night. */
const BLACK: Triple = [0.2, 0.21, 0.25];
const PANEL: Triple = [0.23, 0.24, 0.285];
/** The underside, which only gets light from the ground. */
const BELLY: Triple = [0.26, 0.27, 0.32];
/** Edges of plastic, which swallow radar. */
const EDGE: Triple = [0.28, 0.29, 0.34];
const SEAM: Triple = [0.42, 0.44, 0.51];
const RED: Triple = [0.88, 0.16, 0.12];
const SOOT: Triple = [0.08, 0.08, 0.1];
const GLASS: Triple = [0.42, 0.62, 0.8];
const TITANIUM: Triple = [0.5, 0.46, 0.43];
const DARK_TITANIUM: Triple = [0.34, 0.31, 0.3];
const HOT: Triple = [0.98, 0.55, 0.24];
const SILVER: Triple = [0.7, 0.72, 0.78];

const isSeam = (value: number, seams: readonly number[], half: number): boolean =>
  seams.some((seam) => Math.abs(value - seam) < half);

/** Places at even steps, and close to both sides of each seam. */
function places(from: number, to: number, steps: number, seams: readonly number[], half: number) {
  const even = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  const clear = even.filter((place) => seams.every((seam) => Math.abs(place - seam) > 2 * half));
  return [...clear, ...seams.flatMap((seam) => [seam - half, seam + half])].sort((a, b) => a - b);
}

/** Half the width of the body with its chines, the sharp edges that run along both sides. */
const chineWide = wayThrough([
  [0.9, 0],
  [1.2, 0.07],
  [1.8, 0.29],
  [2.6, 0.55],
  [3.6, 0.83],
  [4.8, 1.09],
  [6.2, 1.32],
  [8, 1.52],
  [10.5, 1.68],
  [13, 1.75],
  [15.6, 1.79],
  [17.5, 1.74],
  [20, 1.4],
  [23, 1.05],
  [27, 0.86],
  [29, 0.68],
  [31, 0.4],
  [32.6, 0.14],
  [33, 0.1],
]);
/** Half the width of the round part in the middle. */
const bodyWide = wayThrough([
  [0.9, 0],
  [1.2, 0.055],
  [1.8, 0.2],
  [2.6, 0.38],
  [3.6, 0.54],
  [4.8, 0.66],
  [6.2, 0.75],
  [8, 0.8],
  [11, 0.82],
  [20, 0.82],
  [24, 0.78],
  [27, 0.68],
  [29, 0.54],
  [31, 0.32],
  [32.6, 0.12],
  [33, 0.08],
]);
/** How far it goes up and down from the chines. */
const bodyUp = wayThrough([
  [0.9, 0],
  [1.2, 0.05],
  [1.8, 0.16],
  [2.6, 0.31],
  [3.6, 0.48],
  [4.8, 0.65],
  [6.2, 0.79],
  [8, 0.86],
  [11, 0.88],
  [20, 0.86],
  [24, 0.79],
  [27, 0.67],
  [29, 0.52],
  [31, 0.31],
  [32.6, 0.12],
  [33, 0.08],
]);
const bodyDown = wayThrough([
  [0.9, 0],
  [1.2, 0.05],
  [1.8, 0.14],
  [2.6, 0.25],
  [3.6, 0.36],
  [4.8, 0.46],
  [6.2, 0.55],
  [8, 0.64],
  [11, 0.73],
  [16, 0.79],
  [21, 0.78],
  [24, 0.72],
  [27, 0.6],
  [29, 0.46],
  [31, 0.28],
  [32.6, 0.12],
  [33, 0.08],
]);

/** Height of the skin at a station by the place across it: a round body that runs out softly into the flat edges. */
const heightAt = (station: number, side: 1 | -1) => {
  const [half, edge] = [bodyWide(station), chineWide(station)];
  const high = side === 1 ? bodyUp(station) : bodyDown(station);
  return (y: number): number => {
    const round = high * Math.sqrt(Math.max(0, 1 - (y / half) ** 2));
    const flat = 0.41 * high * Math.max(0, 1 - Math.abs(y) / edge);
    return side * Math.cbrt(round ** 3 + flat ** 3);
  };
};
const back: Surface = (station, y, lift) => [at(station), y, heightAt(station, 1)(y) + lift];
const belly: Surface = (station, y, lift) => [at(station), y, heightAt(station, -1)(y) - lift];

/** The outer part of the chines is plastic, from this share of their width. */
const PLASTIC = 0.8;
const BODY_SEAMS = [2.9, 4.6, 9.9, 12.4, 14.9, 17.4, 19.9, 22.6, 25.2, 27.4, 30];

function bodySection(station: number): Section {
  const [half, edge] = [bodyWide(station), chineWide(station)];
  // Close steps over the round part, and wide ones over the chines.
  const side = 1.02 * half;
  const plastic = Math.max(PLASTIC * edge, (side + edge) / 2);
  const ways = [
    ...[0, 0.3, 0.57, 0.8, 0.95].map((share) => share * half),
    ...[side, side + 0.4 * (plastic - side), plastic, edge],
  ];
  const across = [...ways.slice(1).reverse(), ...ways.map((y) => -y)];
  const [above, below] = [heightAt(station, 1), heightAt(station, -1)];
  const upper = across.map((y) => [y, above(y) + 0.008] as const);
  const lower = across.map((y) => [y, below(y) - 0.008] as const).reverse();
  return { x: at(station), outline: [...upper, ...lower] };
}

/** The long body with its chines, from the nose to the thin tail. */
function body(): BufferGeometry {
  const stations = [
    1.02,
    1.2,
    1.5,
    ...places(1.9, 32.3, 22, BODY_SEAMS, 0.025),
    32.6,
    LENGTH - 0.05,
  ];
  return skin(stations.map(bodySection), (x, y, z) => {
    const station = at(x);
    if (isSeam(station, BODY_SEAMS, 0.025)) return SEAM;
    if (station < 2.9) return EDGE;
    if (station < 16.5 && Math.abs(y) > (PLASTIC + 0.02) * chineWide(station)) return EDGE;
    if (z < 0) return BELLY;
    return station > 9.9 && station < 14.9 ? PANEL : BLACK;
  });
}

/** Both cockpits under one low hood that runs out into the back. */
const hoodTop = wayThrough([
  [4.5, 0.6],
  [5.1, 0.78],
  [5.85, 1.1],
  [6.6, 1.21],
  [8.4, 1.18],
  [9.6, 1.08],
  [11, 0.95],
  [12.6, 0.84],
]);
const hoodWide = wayThrough([
  [4.5, 0.02],
  [5.1, 0.24],
  [5.85, 0.44],
  [6.6, 0.5],
  [8.4, 0.5],
  [9.6, 0.43],
  [11, 0.31],
  [12.6, 0.2],
]);
const HOOD_Z = 0.5;
const HOOD_SEAMS = [5.95, 7.45, 9.05];
/** By the station and the angle above the horizon, in degrees. */
const hood: Surface = (station, degrees, lift) => {
  const angle = (degrees * Math.PI) / 180;
  return [
    at(station),
    (hoodWide(station) + lift) * Math.cos(angle),
    HOOD_Z + (hoodTop(station) - HOOD_Z + lift) * Math.sin(angle),
  ];
};

/** A window with corners given by station and angle. */
const pane = (front: number, rear: number, low: Point, high: Point): BufferGeometry =>
  cover(
    (s, t, lift) => {
      const bottom = low[0] + (low[1] - low[0]) * s;
      const top = high[0] + (high[1] - high[0]) * s;
      return hood(front + (rear - front) * s, bottom + (top - bottom) * t, lift);
    },
    [0, 0.33, 0.67, 1],
    [0, 0.33, 0.67, 1],
    GLASS,
    0.012,
  );

const cockpits = (): BufferGeometry[] => [
  cover(
    hood,
    places(4.5, 12.6, 14, HOOD_SEAMS, 0.025),
    Array.from({ length: 13 }, (_, k) => 15 * k),
    (x) => (isSeam(at(x), HOOD_SEAMS, 0.025) ? SEAM : BLACK),
  ),
  // The pointed windscreen, the side windows of the pilot, and the small ones of the officer behind.
  ...pair(pane(5.12, 5.88, [18, 24], [80, 84])),
  ...pair(pane(6.08, 7.1, [20, 24], [56, 44])),
  ...pair(pane(7.75, 8.5, [22, 24], [48, 42])),
];

interface Planform {
  y: number;
  front: number;
  back: number;
}

/** The left wing from above: where it begins and ends at places along y. It grows out of the chine. */
const PLANFORM: readonly Planform[] = [
  // Inside of the body.
  { y: 0.3, front: 14.9, back: 28.95 },
  { y: 1.2, front: 14.95, back: 28.9 },
  { y: 1.79, front: 15.55, back: 28.84 },
  { y: 1.9, front: 15.95, back: 28.83 },
  { y: 2.1, front: 16.48, back: 28.81 },
  { y: 2.4, front: 17.07, back: 28.79 },
  { y: 4.8, front: 21.22, back: 28.75 },
  { y: 8, front: 26.8, back: 28.34 },
  { y: 8.2, front: 27.18, back: 28.31 },
  { y: 8.34, front: 27.5, back: 28.28 },
  { y: 8.43, front: 27.78, back: 28.24 },
  { y: 8.47, front: 28.02, back: 28.16 },
];
function planform(y: number): Planform {
  const next = Math.max(
    1,
    PLANFORM.findIndex((rib) => rib.y >= y),
  );
  const [a, b] = [PLANFORM[next - 1], PLANFORM[next]];
  const share = (y - a.y) / (b.y - a.y);
  return {
    y,
    front: a.front + share * (b.front - a.front),
    back: a.back + share * (b.back - a.back),
  };
}

/** A side of the thin wing, 1 for above and -1 for below. Its outer front edge bends down a little. */
const wingSide =
  (side: 1 | -1): Surface =>
  (station, y, lift) => {
    const { front, back: rear } = planform(y);
    const chord = rear - front;
    const share = Math.min(1, Math.max(0, (station - front) / chord));
    const thick = (0.006 + 0.016 * chord) * 4 * share * (1 - share) + 0.004;
    const droop = 0.14 * Math.min(1, Math.max(0, (y - 4.8) / 1.8)) * (1 - share) ** 2;
    return [at(station), y, side * (thick + lift) - droop];
  };
const wingTop = wingSide(1);
const wingBelow = wingSide(-1);

/** The skin has shallow waves along x, so that it can grow in the heat. */
const WAVE = 0.4;
const SHARES = [0, 0.03, 0.1, 0.2, 0.32, 0.46, 0.6, 0.74, 0.88, 1];

function wingSkin(surface: Surface, plain: Triple, wave: Triple): BufferGeometry {
  const root = PLANFORM[1].y;
  const waves = Array.from({ length: 17 }, (_, k) => root + (k + 1) * WAVE);
  const ribs = [...waves, ...PLANFORM.map(({ y }) => y)].sort((a, b) => a - b);
  const byShare: Surface = (share, y, lift) => {
    const { front, back: rear } = planform(y);
    return surface(front + share * (rear - front), y, lift);
  };
  return cover(byShare, SHARES, ribs, (x, y) => {
    const { front } = planform(y);
    if (at(x) - front < 0.55) return EDGE;
    return y > root && Math.floor((y - root) / WAVE) % 2 ? wave : plain;
  });
}

/** A line at the same distance behind the front edge of the wing, or ahead of its back edge. */
const behindFront = (y: number, distance: number): Point => [planform(y).front + distance, y];
const aheadOfBack = (y: number, distance: number): Point => [planform(y).back - distance, y];

/** Teeth of the plastic edge: triangles between the metal skin and the front. */
const teeth = (surface: Surface, from: number, to: number, count: number): BufferGeometry =>
  stripe(
    surface,
    Array.from({ length: 2 * count + 1 }, (_, k) =>
      behindFront(from + ((to - from) * k) / (2 * count), k % 2 ? 0.14 : 0.85),
    ),
    0.045,
    SEAM,
    2,
  );

const wingLines = (surface: Surface): BufferGeometry[] => [
  teeth(surface, 2, 3.05, 3),
  teeth(surface, 5, 7.7, 7),
  // The flaps along the back edge, inside and outside of the engine.
  straight(surface, aheadOfBack(0.8, 1.45), aheadOfBack(3.1, 1.45), 0.05, SEAM),
  straight(surface, aheadOfBack(4.85, 1.45), aheadOfBack(7.75, 1.15), 0.05, SEAM),
  straight(surface, aheadOfBack(7.75, 1.15), aheadOfBack(7.75, 0.05), 0.05, SEAM),
  straight(surface, aheadOfBack(0.95, 1.4), aheadOfBack(0.95, 0.05), 0.05, SEAM),
  straight(surface, [20.6, 1.2], [20.6, 3.05], 0.04, SEAM),
  straight(surface, [24, 1.2], [24, 3.05], 0.04, SEAM),
  straight(surface, [25.2, 4.95], [25.2, 6.6], 0.04, SEAM),
];

/** Thin red lines, inside of which the crew on the ground may walk. */
const redLines = (): BufferGeometry[] => [
  stripe(
    wingTop,
    [behindFront(1.95, 1.25), behindFront(2.4, 1.25), behindFront(3.05, 1.25)],
    0.05,
    RED,
    0.4,
    0.03,
  ),
  straight(wingTop, aheadOfBack(1.2, 1.75), aheadOfBack(3.1, 1.75), 0.05, RED, 0.8, 0.03),
  stripe(
    wingTop,
    [
      behindFront(4.95, 1.25),
      behindFront(6.8, 1.25),
      aheadOfBack(6.95, 1.55),
      aheadOfBack(4.9, 1.75),
    ],
    0.05,
    RED,
    0.8,
    0.03,
  ),
  straight(back, [9.6, 1.12], [15.9, 1.22], 0.05, RED, 0.8, 0.03),
];

const chineTeeth = (surface: Surface): BufferGeometry =>
  stripe(
    surface,
    Array.from({ length: 23 }, (_, k): Point => {
      const station = 3.1 + 0.55 * k;
      return [station, chineWide(station) * (k % 2 ? 0.96 : 0.8)];
    }),
    0.045,
    SEAM,
    2,
  );

/** Hatches on the back and the belly. */
const hatches = (): BufferGeometry[] => [
  // The window through which it finds its way by the stars.
  cover(hood, [9.3, 9.42, 9.54], [72, 84, 96, 108], GLASS, 0.02),
  // Where the tanker plugs in, and the doors of the brake parachute.
  cover(back, [11.75, 12.2], [-0.16, 0, 0.16], SOOT, 0.02),
  ...frame(back, [11.6, 12.32], [-0.24, 0.24], 0.04, [0.8, 0.82, 0.86]),
  ...frame(back, [21.3, 24.4], [-0.36, 0.36], 0.04, SEAM),
  straight(back, [21.3, 0], [24.4, 0], 0.04, SEAM),
  // Doors of the nose wheel, and bays for cameras in the chines.
  ...frame(belly, [9.95, 12.35], [-0.34, 0.34], 0.04, SEAM),
  straight(belly, [9.95, 0], [12.35, 0], 0.04, SEAM),
  ...pair(mergeGeometries(frame(belly, [6.2, 8.2], [0.75, 1.12], 0.035, SEAM))),
  ...pair(mergeGeometries(frame(belly, [12.7, 14.6], [0.85, 1.35], 0.035, SEAM))),
  // Doors of the main wheels.
  ...pair(mergeGeometries(frame(wingBelow, [19, 22.4], [1.5, 2.85], 0.045, SEAM))),
  // The view of the pilot straight down.
  cover(belly, [7, 7.3], [-0.14, 0, 0.14], GLASS, 0.02),
];

/** Middle of the left engine, and where its front begins to bend. */
const ENGINE_Y = 3.92;
const BEND = 21.8;
const LIP = 18.25;
const NOZZLE = 29.6;
/** Faces around the engine. */
const SIDES = 24;

/** The intakes look down and inwards, into the air that comes from the nose. */
function intoTheAir(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const ahead = Math.max(0, position.getX(i) - at(BEND));
    // Softly at first.
    const bent = ahead ** 2 / (ahead + 0.6);
    position.setY(i, position.getY(i) + ENGINE_Y - bent * Math.tan((3.2 * Math.PI) / 180));
    position.setZ(i, position.getZ(i) - bent * Math.tan((5.6 * Math.PI) / 180));
  }
  return geometry;
}

const podWide = wayThrough([
  [LIP - 0.4, 0.69],
  [LIP, 0.74],
  [19.2, 0.84],
  [20.6, 0.92],
  [22.5, 0.95],
  [25.5, 0.95],
  [27.4, 0.9],
  [28.5, 0.82],
  [NOZZLE, 0.72],
  [NOZZLE + 0.4, 0.68],
]);
const POD_SEAMS = [19.15, 20.9, 23.2, 25.6, 27.35, 28.45];
/** Rings of small doors that let air in or out. */
const DOORS: readonly Point[] = [
  [19.45, 19.85],
  [26.15, 26.75],
  [27.65, 28.15],
];

/** The outside of the engine pod. */
function pod(): BufferGeometry {
  const ends = [LIP, 18.45, 22, 24.4, 29, NOZZLE];
  const seams = POD_SEAMS.flatMap((seam) => [seam - 0.025, seam + 0.025]);
  const stations = [...ends, ...seams, ...DOORS.flat()].sort((a, b) => a - b);
  return skin(
    stations.map((station) =>
      oval({ x: at(station), wide: 2 * podWide(station), high: 2 * podWide(station) }, SIDES),
    ),
    (x, y, z) => {
      const station = at(x);
      const face = Math.floor((Math.atan2(z, y) / (2 * Math.PI) + 1) * SIDES) % SIDES;
      if (isSeam(station, POD_SEAMS, 0.025)) return SEAM;
      if (station < 18.45) return EDGE;
      // Long petals that move with the stream of gas.
      if (station > 28.45) return face % 2 ? TITANIUM : DARK_TITANIUM;
      const door = DOORS.findIndex(([from, to]) => station > from && station < to);
      if (door === 0) return face % 2 ? SOOT : BLACK;
      if (door > 0) return face % 4 < 3 ? DARK_TITANIUM : BLACK;
      if (z < 0) return BELLY;
      return station > 25.6 ? PANEL : BLACK;
    },
    { closed: false },
  );
}

/** The left engine: the pod, the cone in its intake, and the nozzle with its hot inside. */
const engine = (): BufferGeometry[] =>
  [
    pod(),
    // The inside of the intake, back to the dark.
    lathe(
      [
        [at(LIP), 0.74],
        [at(18.7), 0.7],
        [at(19.6), 0.66],
        [at(20.6), 0.6],
      ],
      [0.3, 0.31, 0.36],
      SIDES,
    ),
    lathe(
      [
        [at(20.6), 0.6],
        [at(20.62), 0],
      ],
      SOOT,
      SIDES,
    ),
    // The cone, 13 degrees to each side, with a band of small holes where it is widest.
    lathe(
      [
        [at(20.6), 0.4],
        [at(19.7), 0.47],
        [at(19.2), 0.48],
      ],
      SEAM,
      SIDES,
    ),
    lathe(
      [
        [at(19.2), 0.48],
        [at(18.9), 0.46],
        [at(18.7), 0.425],
        [at(17.05), 0.045],
        [at(16.88), 0],
      ],
      [0.36, 0.38, 0.44],
      SIDES,
    ),
    // Inside of the nozzle, back from its edge to the burner.
    lathe(
      [
        [at(NOZZLE), 0.72],
        [at(29.2), 0.66],
        [at(28.7), 0.6],
      ],
      DARK_TITANIUM,
      SIDES,
    ),
    lathe(
      [
        [at(28.7), 0.6],
        [at(28.2), 0.62],
        [at(27.9), 0.6],
      ],
      HOT,
      SIDES,
    ),
    lathe(
      [
        [at(27.9), 0.6],
        [at(27.86), 0.35],
        [at(27.88), 0],
      ],
      [1, 0.82, 0.55],
      SIDES,
    ),
  ].map(intoTheAir);

const LEAN = Math.tan((15 * Math.PI) / 180);
/** One end of the left fin at a height. It leans inwards. */
const finRib = (z: number, front: number, rear: number, thick: number): Rib => ({
  at: [at(front), ENGINE_Y - (z - 0.8) * LEAN, z],
  chord: rear - front,
  thick,
});

/** The left fin: a low root on the pod, and all of the rest turns to steer. */
const fin = (): BufferGeometry => {
  const up: Triple = [0, Math.cos(Math.atan(LEAN)), LEAN * Math.cos(Math.atan(LEAN))];
  return wing(
    [
      finRib(0.7, 24.05, 28.75, 0.24),
      finRib(1.2, 24.5, 28.72, 0.21),
      finRib(1.27, 24.56, 28.71, 0.2),
      finRib(2.4, 25.52, 28.65, 0.15),
      finRib(2.45, 25.56, 28.65, 0.15),
      finRib(3.04, 26.08, 28.62, 0.1),
      finRib(3.15, 26.25, 28.6, 0.08),
      finRib(3.2, 26.55, 28.5, 0.05),
    ],
    (x, _, z) => {
      if ((z > 1.2 && z < 1.27) || (z > 2.4 && z < 2.45) || z > 3.15) return SEAM;
      return at(x) < 24.55 + 0.86 * (z - 0.7) ? EDGE : BLACK;
    },
    { up, thickest: 0.5 },
  );
};

/** The long probe in front of the nose, which feels the air. */
const probe = (): BufferGeometry[] => [
  lathe(
    [
      [at(1.12), 0.075],
      [at(0.95), 0.045],
      [at(0.3), 0.032],
      [at(0.04), 0.03],
      [at(0), 0],
    ],
    SILVER,
    10,
  ),
  box([0.12, 0.3, 0.016], [at(0.62), 0, 0], SILVER),
  // The end of the tail, where fuel is let out.
  bell(at(32.55), at(LENGTH), 0.17, TITANIUM, 12),
];

/** Light along x that fades: its radius and its strength at places behind the nozzle. */
function flame(
  profile: readonly (readonly [behind: number, radius: number, strength: number])[],
  color: Triple,
  sides: number,
): BufferGeometry {
  const light = wayThrough(profile.map(([behind, , strength]) => [behind, strength]));
  const geometry = lathe(
    profile.map(([behind, radius]) => [at(NOZZLE) - behind, radius] as const),
    color,
    sides,
  );
  const [place, colors] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
  for (let i = 0; i < place.count; i++) {
    const strength = light(at(NOZZLE) - place.getX(i));
    colors.setXYZ(i, color[0] * strength, color[1] * strength, color[2] * strength);
  }
  return geometry.translate(0, ENGINE_Y, 0);
}

/** A row of diamonds, each a little shorter, thinner and paler than the one before. */
function diamonds(radius: number, share: number, color: Triple): BufferGeometry {
  const profile = Array.from({ length: 10 }, (_, k) => {
    const long = 1.2 * 0.95 ** k;
    const start = 0.15 + (1.2 * (1 - 0.95 ** k)) / 0.05;
    const [thin, wide, bright] = [0.02, radius * 0.95 ** k, 0.84 ** k];
    return [
      [start + long * (0.4 - 0.38 * share), thin, 0.05 * bright],
      [start + long * 0.4, wide, bright],
      [start + long * (0.4 + 0.45 * share), thin, 0.03 * bright],
    ] as const;
  });
  return flame(profile.flat(), color, 10);
}

/** The flame of the left engine: a pale mantle around bright diamonds, where shocks cross the stream. */
const flames = (): BufferGeometry[] => [
  flame(
    [
      [-1.4, 0.55, 0.9],
      [0, 0.68, 1],
      [2, 0.7, 0.8],
      [6, 0.52, 0.4],
      [12.5, 0.08, 0],
    ],
    [0.03, 0.03, 0.1],
    16,
  ),
  flame(
    [
      [-1.4, 0.4, 1],
      [2, 0.4, 0.8],
      [11, 0.05, 0],
    ],
    [0.022, 0.012, 0.006],
    16,
  ),
  diamonds(0.42, 1, [0.34, 0.13, 0.03]),
  diamonds(0.24, 0.6, [0.42, 0.33, 0.18]),
];

const both = (parts: BufferGeometry[]): BufferGeometry[] => pair(mergeGeometries(parts));

export const blackbird = (): MachineGeometry => ({
  ...build([
    body(),
    ...probe(),
    ...cockpits(),
    ...hatches(),
    ...both([
      wingSkin(wingTop, BLACK, PANEL),
      wingSkin(wingBelow, BELLY, EDGE),
      ...wingLines(wingTop),
      ...wingLines(wingBelow),
      ...redLines(),
      chineTeeth(back),
      chineTeeth(belly),
      ...engine(),
      fin(),
    ]),
  ]),
  glow: mergeGeometries(both(flames())),
});
