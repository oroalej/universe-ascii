import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, build, sheet, type Triple } from '@/scene/parts/craft.ts';
import {
  type MachineGeometry,
  pair,
  painted,
  type Section,
  skin,
} from '@/scene/machines/shapes.ts';

/**
 * The L0 Series maglev train of the record of 2015, with seven cars, in metres. x is the way ahead. Sizes: Wikipedia,
 * "L0 Series"; Railway Gazette, "JR Central unveils L0 maglev"; Wikipedia, "SCMaglev", for the magnets. The curves of
 * the nose, the windows, the doors and the paint are drawn after pictures.
 */

const WHITE: Triple = [0.85, 0.87, 0.91];
const BLUE: Triple = [0.13, 0.39, 0.95];
const PEARL: Triple = [0.62, 0.65, 0.71];
const STEEL: Triple = [0.5, 0.53, 0.59];
const SEAM: Triple = [0.4, 0.42, 0.48];
const COAL: Triple = [0.2, 0.21, 0.25];
const UNDERSIDE: Triple = [0.34, 0.36, 0.42];
const GLASS: Triple = [0.18, 0.2, 0.27];
const LAMP: Triple = [1, 0.97, 0.85];
const RED: Triple = [0.9, 0.16, 0.12];

/** Lengths of the cars from coupling to coupling, and of the nose. */
const END_CAR = 28;
const MIDDLE_CAR = 24.3;
const NOSE = 15;
/** How far the front of the nose bends down to the belly. */
const CHIN = 1.3;
const HALF_TRAIN = END_CAR + 2.5 * MIDDLE_CAR;
/** From a coupling to the end of a car, so the gap between two cars is twice as wide. */
const GAP = 0.24;
/** From the middle of the train down to its belly. */
const BELLY = 1.55;

/** The shape of the hull at one place, with heights above the belly. */
interface Frame {
  /** Half of the width. */
  wide: number;
  top: number;
  bottom: number;
  /** Where the side ends and the roof begins. */
  shoulder: number;
  /** The upper and lower edge of the blue band. */
  high: number;
  low: number;
  /** 2 for a round roof, and more for a flat one with round edges. */
  square: number;
  /** How much the roof sinks in between its ridge and its edges. */
  hollow: number;
  /** How far the lower part of the side lies behind the upper one. */
  step: number;
}

/** Frames of the nose, by their distance behind the tip. The last one stays the same to the end of the train. */
const FRAMES: readonly (readonly [behind: number, ...frame: number[]])[] = [
  // wide, top, bottom, shoulder, high, low, square, hollow, step
  [0, 0.55, 0.53, 0.36, 0.49, 0.475, 0.465, 2, 0, 0],
  [0.25, 1.0, 0.82, 0.15, 0.6, 0.55, 0.535, 2, 0, 0],
  [1, 1.23, 1.07, 0.05, 0.73, 0.655, 0.61, 2, 0.1, 0],
  [2.5, 1.36, 1.37, 0.01, 0.87, 0.78, 0.68, 2, 0.3, 0],
  [5, 1.415, 1.81, 0, 1.1, 0.99, 0.8, 2.1, 0.4, 0],
  [8, 1.435, 2.28, 0, 1.43, 1.29, 0.97, 2.2, 0.32, 0],
  [11, 1.435, 2.71, 0, 1.87, 1.68, 1.18, 2.4, 0.15, 0.03],
  [13.5, 1.435, 3.01, 0, 2.3, 2.02, 1.39, 2.6, 0, 0.07],
  [NOSE, 1.435, 3.1, 0, 2.46, 2.14, 1.46, 2.7, 0, 0.08],
];

/** Goes smoothly through the frames. It counts in roots of the distance, which makes the tip round. */
function frameAt(behind: number): Frame {
  const last = FRAMES.length - 1;
  const root = (i: number) => Math.sqrt(FRAMES[i][0]);
  const place = Math.sqrt(Math.min(NOSE, Math.max(0, behind)));
  let i = 0;
  while (i < last - 1 && root(i + 1) < place) i++;
  const long = root(i + 1) - root(i);
  const t = (place - root(i)) / long;
  const value = (k: number) => {
    const slope = (at: number) => {
      const [from, to] = [Math.max(0, at - 1), at + 1];
      // Level where the nose ends.
      if (at === last) return 0;
      return ((FRAMES[to][k] - FRAMES[from][k]) / (root(to) - root(from))) * long;
    };
    const [a, b, m, n] = [FRAMES[i][k], FRAMES[i + 1][k], slope(i), slope(i + 1)];
    return a + t * (m + t * (3 * (b - a) - 2 * m - n + t * (2 * (a - b) + m + n)));
  };
  return {
    wide: value(1),
    top: value(2),
    bottom: value(3),
    shoulder: value(4),
    high: value(5),
    low: value(6),
    square: value(7),
    hollow: value(8),
    step: value(9),
  };
}

/** Where the side bends in to the belly, and where its lower part begins, which carries the magnets. */
const bend = ({ low, bottom }: Frame) => bottom + 0.07 * (low - bottom);
const ledge = ({ low, bottom }: Frame) => bottom + 0.87 * (low - bottom);

/** A place on the left of the roof, from its ridge at 0 to its edge at 1. */
function onRoof(frame: Frame, across: number): readonly [y: number, z: number] {
  const { wide, top, shoulder, square, hollow } = frame;
  const round = Math.max(0, 1 - across ** square) ** (1 / square);
  const wave = Math.cos((Math.PI * across) / 2) ** 2;
  return [wide * across, shoulder + (top - shoulder) * (round * (1 - hollow) + wave * hollow)];
}

/** Half of the width of the side at a height above the belly. */
function sideAt(frame: Frame, z: number): number {
  const { wide, bottom, shoulder, step } = frame;
  const down = Math.min(1, Math.max(0, (shoulder - z) / (shoulder - bottom)));
  // It turns in at the bottom, and more so towards the round tip.
  const tuck = 0.03 + 0.24 * Math.max(0, 1 - wide / 1.435);
  return wide * (1 - tuck * down ** 3) - (z < ledge(frame) - 0.1 * step ? step : 0);
}

/** The outline of the hull from the left side over the roof to the right one, as corners of a section. */
function outline(frame: Frame): Section['outline'] {
  const { bottom, high, low } = frame;
  const [turn, edge] = [bend(frame), ledge(frame)];
  const heights = [turn, turn + 0.4 * (edge - turn), edge - 0.3 * frame.step, edge, low, high];
  const left = [
    [sideAt(frame, bottom) - (turn - bottom), bottom] as const,
    ...heights.map((z) => [sideAt(frame, z), z] as const),
    ...[1, 0.975, 0.92, 0.83, 0.71, 0.55, 0.37, 0.18].map((across) => onRoof(frame, across)),
  ];
  const right = left.map(([y, z]) => [-y, z] as const).reverse();
  return [...left, onRoof(frame, 0), ...right, [0, bottom] as const].map(
    ([y, z]) => [y, z - BELLY] as const,
  );
}

/** The hull through some places behind the tip, which lies at 0: white, a blue band along the windows, and grey below. */
function hull(places: readonly number[]): BufferGeometry {
  const frames = places.map(frameAt);
  const paint = (x: number, _: number, z: number): Triple => {
    const next = Math.max(
      1,
      places.findIndex((behind) => behind >= -x),
    );
    const share = (-x - places[next - 1]) / (places[next] - places[next - 1]);
    // An edge of the paint runs straight from one frame to the next, like the edges of the faces.
    const above = (edge: (frame: Frame) => number) => {
      const [from, to] = [edge(frames[next - 1]), edge(frames[next])];
      return z + BELLY > from + (to - from) * share;
    };
    if (above(({ high }) => high)) return WHITE;
    if (above(({ low }) => low)) return BLUE;
    if (above(ledge)) return WHITE;
    // The chin below the tip is painted too.
    return above(bend) || -x < CHIN ? PEARL : UNDERSIDE;
  };
  const sections = places.map((behind, i) => ({ x: -behind, outline: outline(frames[i]) }));
  return skin(sections, paint);
}

/** On the left of the hull: `along` behind the tip, and `across` from the ridge at 0 over the edge at 1 to the belly at 2. */
function onHull(along: number, across: number): Triple {
  const frame = frameAt(along);
  if (across <= 1) {
    const [y, z] = onRoof(frame, across);
    return [-along, y, z - BELLY];
  }
  const z = frame.shoulder + (across - 1) * (frame.bottom + 0.1 - frame.shoulder);
  return [-along, sideAt(frame, z), z - BELLY];
}

/** A patch that follows the hull a little above it, between two places along it. */
function patch(
  from: number,
  to: number,
  edges: (share: number) => readonly [number, number],
  [rows, columns]: readonly [number, number],
  color: Triple,
  lift = 0.012,
): BufferGeometry {
  const places: Triple[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const along = from + ((to - from) * i) / rows;
    const [a, b] = edges(i / rows);
    for (let j = 0; j <= columns; j++) {
      const across = a + ((b - a) * j) / columns;
      const here = onHull(along, across);
      // The way out of the hull, from two steps on it.
      const [p, q] = [onHull(along + 0.02, across), onHull(along, across + 0.01)];
      const [ux, uy, uz] = p.map((value, k) => value - here[k]);
      const [vx, vy, vz] = q.map((value, k) => value - here[k]);
      const out = [vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux];
      const long = Math.hypot(...out) || 1;
      // Up or to the left.
      const sign = Math.sign(out[1] + out[2]);
      places.push([
        here[0] + (sign * lift * out[0]) / long,
        here[1] + (sign * lift * out[1]) / long,
        here[2] + (sign * lift * out[2]) / long,
      ]);
      if (i === rows || j === columns) continue;
      const first = i * (columns + 1) + j;
      const below = first + columns + 1;
      index.push(first, below, first + 1, first + 1, below, below + 1);
    }
  }
  return painted(places, index, color, true);
}

/** A thin line around the hull where two parts of it meet. */
function seam(behind: number): BufferGeometry {
  const corners = outline(frameAt(behind));
  const lifted = corners.map(([y, z], i) => {
    const [before, after] = [-1, 1].map((k) => corners[(i + k + corners.length) % corners.length]);
    const [dy, dz] = [after[0] - before[0], after[1] - before[1]];
    const long = Math.hypot(dy, dz);
    return [y + (0.014 * dz) / long, z - (0.014 * dy) / long] as const;
  });
  const sections = [-0.022, 0.022].map((dx) => ({ x: dx - behind, outline: lifted }));
  return skin(sections, SEAM, { closed: false });
}

/** The frame of all parts that are not the nose. */
const REST = frameAt(NOSE);

/** A flat piece on the left side of a car, which follows it from one height above the belly to another. */
function plate(
  [from, to]: readonly [number, number],
  [low, high]: readonly [number, number],
  color: Triple,
): BufferGeometry {
  const [below, above] = [sideAt(REST, low) + 0.012, sideAt(REST, high) + 0.012];
  return sheet(
    [
      [from, below, low - BELLY],
      [to, below, low - BELLY],
      [to, above, high - BELLY],
      [from, above, high - BELLY],
    ],
    color,
  );
}

/** A flat piece with cut corners on the left side. */
function pane(x: number, z: number, wide: number, high: number, y: number, color: Triple) {
  const cut = 0.24 * Math.min(wide, high);
  const [a, b] = [wide / 2, high / 2];
  return sheet(
    [
      [a, b - cut],
      [a - cut, b],
      [cut - a, b],
      [-a, b - cut],
      [-a, cut - b],
      [cut - a, -b],
      [a - cut, -b],
      [a, cut - b],
    ].map(([dx, dz]): Triple => [x + dx, y, z + dz - BELLY]),
    color,
  );
}

/** Many parts of the left side, and the same on the right. */
const sides = (parts: BufferGeometry[]) => pair(mergeGeometries(parts));

/** One of the small windows in the blue band, with a light rim. */
const smallWindow = (x: number): BufferGeometry[] => [
  pane(x, 1.82, 0.52, 0.5, REST.wide + 0.012, PEARL),
  pane(x, 1.82, 0.42, 0.4, REST.wide + 0.024, GLASS),
];

/** A door with a small window. The paint goes on over it, inside a dark joint. */
const door = (x: number): BufferGeometry[] => [
  box([1.02, 0.12, 1.84], [x, REST.wide - 0.048, 1.62 - BELLY], SEAM),
  ...[
    [0.76, ledge(REST), PEARL] as const,
    [ledge(REST), REST.low, WHITE] as const,
    [REST.low, REST.high, BLUE] as const,
    [REST.high, 2.48, WHITE] as const,
  ].map(([low, high, color]) =>
    sheet(
      [
        [x - 0.45, REST.wide + 0.024, low - BELLY],
        [x + 0.45, REST.wide + 0.024, low - BELLY],
        [x + 0.45, REST.wide + 0.024, high - BELLY],
        [x - 0.45, REST.wide + 0.024, high - BELLY],
      ],
      color,
    ),
  ),
  pane(x, 1.86, 0.4, 0.5, REST.wide + 0.036, GLASS),
];

/** Joints between the covers below the windows, and slots for air. */
const skirt = (joints: readonly number[], slots: readonly number[]): BufferGeometry[] => [
  ...joints.map((x) => plate([x - 0.02, x + 0.02], [0.12, 1.2], SEAM)),
  ...slots.flatMap((x) =>
    [0.5, 0.64, 0.78, 0.92].map((z) => plate([x - 0.5, x + 0.5], [z, z + 0.07], COAL)),
  ),
];

/** Four superconducting magnets in a row on the left, 5.4 m long, which carry the train and pull it ahead. */
const magnets = (x: number, high: number): BufferGeometry[] => [
  box([5.4, 0.09, high], [x, 1.365, 0.14 + high / 2 - BELLY], STEEL),
  ...[-2.02, -0.67, 0.67, 2.02].flatMap((dx) => {
    const z = 0.14 + high / 2;
    return [
      pane(x + dx, z, 1.2, 0.74 * high, 1.422, WHITE),
      pane(x + dx, z, 0.92, 0.42 * high, 1.434, COAL),
    ];
  }),
];

/** A line around a car anywhere behind the nose, and a hatch on its roof. */
const joint = (x: number) => seam(NOSE).translate(x + NOSE, 0, 0);
const hatch = (x: number, long: number): BufferGeometry[] =>
  [
    patch(NOSE, NOSE + long + 0.08, () => [0, 0.44], [1, 4], SEAM),
    patch(NOSE + 0.04, NOSE + long + 0.04, () => [0, 0.42], [1, 4], WHITE, 0.024),
  ].map((part) => part.translate(x + NOSE + long / 2, 0, 0));

/** A middle car around 0, with 17 rows of seats. */
function middleCar(): BufferGeometry[] {
  const half = MIDDLE_CAR / 2 - GAP;
  return [
    hull([NOSE, NOSE + 2 * half]).translate(NOSE + half, 0, 0),
    joint(half - 0.5),
    joint(0.5 - half),
    ...sides([
      ...[-6, 0, 6].flatMap((x) => hatch(x, 2.4)),
      ...Array.from({ length: 17 }, (_, i) => smallWindow(-7.9 + 0.88 * i)).flat(),
      ...door(8.2),
      ...skirt([-6.6, -3.3, 0, 3.3, 6.6], [-5, 1.65]),
    ]),
  ];
}

/** The first car, with the tip of its nose at 0. */
function endCar(): BufferGeometry[] {
  const nose = [0, 0.03, 0.1, 0.25, 0.5, 0.85, CHIN, 1.9, 2.6, 3.5, 4.6, 5.8, 7, 8.3, 9.6, 11];
  return [
    hull([...nose, 12.3, 13.6, NOSE, END_CAR - GAP]),
    ...sides([
      // Nobody drives from here, because the track moves the train. There is only a window for a camera.
      patch(4.2, 5.7, (t) => [0, 0.23 + 0.05 * t], [4, 4], SEAM),
      patch(4.3, 5.6, (t) => [0, 0.2 + 0.05 * t], [4, 4], GLASS, 0.024),
      // Lamps under dark glass at the edges of the nose: white ones for the front and a red one for the back.
      patch(1.35, 2.9, (t) => [0.72 + 0.05 * t, 0.93], [4, 3], COAL),
      patch(1.5, 1.86, () => [0.775, 0.88], [1, 2], LAMP, 0.026),
      patch(1.96, 2.32, () => [0.785, 0.89], [1, 2], LAMP, 0.026),
      patch(2.44, 2.7, () => [0.8, 0.9], [1, 2], RED, 0.026),
      // The lid over the coupling for towing, and covers along the lower edge.
      patch(0.55, 3.28, (t) => [0.5 + 0.06 * t, 0.525 + 0.06 * t], [10, 1], SEAM),
      ...[5.2, 7.2].map((at) => patch(at, at + 0.04, () => [1.42, 2], [1, 6], SEAM)),
    ]),
    seam(3.3),
    seam(NOSE + 0.2),
    joint(-END_CAR + GAP + 0.5),
    ...sides([
      ...hatch(-18, 2.4),
      ...hatch(-22.5, 2.4),
      ...door(-16.4),
      ...Array.from({ length: 7 }, (_, i) => smallWindow(-18.2 - 0.88 * i)).flat(),
      ...skirt([-17.6, -20.4, -23.2], [-19, -21.8]),
      ...magnets(-12, 0.8),
    ]),
  ];
}

/** What joins two cars: folds of dark rubber, and the magnets below, which both cars share. */
const coupling = (x: number): BufferGeometry[] => [
  skin(
    [-1.2, 0, 1.2].map((k) => {
      const size = k ? 0.965 : 0.93;
      const section = outline(REST).map(([y, z]) => [size * y, size * z] as const);
      return { x: x + k * GAP, outline: section };
    }),
    COAL,
    { closed: false, smooth: false },
  ),
  ...sides(magnets(x, 1.06)),
];

export function maglev(): MachineGeometry {
  const [first, middle] = [mergeGeometries(endCar()), mergeGeometries(middleCar())];
  return build([
    first.clone().translate(HALF_TRAIN, 0, 0),
    // The last car is the same as the first, turned around.
    first.rotateZ(Math.PI).translate(-HALF_TRAIN, 0, 0),
    ...[-2, -1, 0, 1, 2].map((k) => middle.clone().translate(k * MIDDLE_CAR, 0, 0)),
    ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].flatMap((k) => coupling(k * MIDDLE_CAR)),
  ]);
}
