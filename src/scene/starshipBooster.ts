import type { BufferGeometry, Mesh } from 'three';
import { Quaternion, Vector3 } from 'three';
import { STARSHIP } from '@/core/missions/starship.ts';
import {
  beam,
  both,
  box,
  build,
  copyOf,
  lathe,
  solid,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';
import { boosterEngines } from '@/scene/starshipEngines.ts';
import { onHull } from '@/scene/starshipBody.ts';
import {
  around,
  blend,
  DEGREE,
  dice,
  frosted,
  hills,
  HULL,
  Pieces,
  ringRows,
  shade,
  skin,
  smooth,
  STEEL,
  steelTone,
  turnedTo,
} from '@/scene/starshipHull.ts';

/**
 * Super Heavy in version 3, m: x from the ends of its engines, the rudder fin towards -z and the two fins by which it is
 * caught towards +y and -y. Heights, azimuths and sizes: "Starship and Super Heavy dimensions",
 * github.com/spacecraft-models/starship, 2026, measured in photos by NASASpaceFlight and SpaceX: 36 rings, 40 struts
 * between 20 brackets and the ring for the ship, a dome 1.9 m high below it, fins of 3.5 by 3.9 m with 8 diamonds across.
 * Where the domes between the tanks are is not published: it follows from the order of the rings. Tones and soot are
 * made up.
 */

const SKIRT = { low: 2.75, high: 4.95 };
/** The wall of the upper tank ends here, and the open truss begins. */
const WALL = 69.3;
const RING_HEIGHT = 1.82;
const TOP = STARSHIP.booster;

const BLACK: Triple = [0.05, 0.05, 0.055];
const DARK: Triple = [0.16, 0.16, 0.175];
const GREY: Triple = [0.36, 0.365, 0.385];
const SOOT: Triple = [0.13, 0.115, 0.105];

/** Oxygen below and methane above, both far below freezing. The dome between them stays bare. */
const COLD = [
  [6.2, 43.4],
  [47.8, 66.2],
] as const;

export interface BoosterOptions {
  /** Ice over the cold tanks, 0 to 1. Without a number as much as on the pad and in the first minutes. */
  frost?: number;
  /** What the engines of the ship and the way back through the air leave on it, 0 to 1. */
  soot?: number;
  /** Without them, for a model that turns them. */
  fins?: boolean;
}

/** Soot, most of it at the top, where the ship lit its engines, and above the engines. */
function sooty(color: Triple, x: number, azimuth: number, soot: number): Triple {
  if (soot === 0) return color;
  const streak = 0.25 + 0.75 * hills(x / 14, azimuth / 7.5, 77, 48);
  const top = smooth(54, WALL, x);
  const low = 1 - smooth(5, 30, x);
  return blend(color, SOOT, soot * streak * Math.min(0.9, 0.1 + 0.8 * top + 0.75 * low));
}

/** Steel in 36 rings, with a black skirt at its end. */
const barrel = ({ frost = 0, soot = 0 }: BoosterOptions): BufferGeometry[] => [
  skin({
    rows: ringRows(SKIRT.high, WALL, RING_HEIGHT, 0.08),
    radius: () => HULL,
    columns: 48,
    dents: 0.085,
    color: (x, azimuth, row) => shade(STEEL, steelTone(x, azimuth, row, 40)),
    cover: (color, x, azimuth) => sooty(frosted(color, x, azimuth, COLD, frost), x, azimuth, soot),
  }),
  skin({
    rows: [SKIRT.low, 3.4, SKIRT.high],
    radius: () => HULL,
    columns: 40,
    color: (_x, azimuth, row) => shade(BLACK, 0.8 + 0.5 * dice(Math.floor(azimuth), row, 8)),
  }),
];

/** Pipes and boxes around the black skirt, and the housings over the outer engines. */
function conduits(): BufferGeometry[] {
  const pipe = (x: number, wide: number) =>
    lathe(
      [
        [x - wide, HULL],
        [x - wide * 0.4, HULL + 0.14],
        [x + wide * 0.4, HULL + 0.14],
        [x + wide, HULL],
      ],
      [0.12, 0.12, 0.13],
      40,
    );
  return [
    ...[3.53, 3.88, 4.43, 4.68, 4.91].map((x, i) => pipe(x, i === 0 ? 0.09 : 0.055)),
    ...Array.from({ length: 40 }, (_, k) =>
      turnedTo(box([0.42, 0.24, 0.17], [4.13, 0, HULL + 0.07], [0.17, 0.17, 0.185]), 9 * k),
    ),
    ...Array.from({ length: 20 }, (_, k) =>
      turnedTo(box([0.55, 0.56, 0.24], [3.02, 0, HULL + 0.06], DARK), 9 + 18 * k),
    ),
    // A band of the vents between the barrel and the skirt, where it is lighter.
    lathe(
      [
        [SKIRT.high, HULL + 0.02],
        [SKIRT.high + 0.18, HULL + 0.02],
      ],
      GREY,
      40,
    ),
  ];
}

/** The plate that takes the thrust of all engines goes down to the middle, and has tiles of metal. */
const thrustPlate = (): BufferGeometry =>
  skin({
    rows: [2.45, 2.52, 2.58, 2.64, 2.7, SKIRT.low],
    radius: (x) => ((x - 2.45) / 0.3) * (HULL - 0.02),
    columns: 30,
    color: (x, azimuth) =>
      shade([0.25, 0.24, 0.24], 0.5 + dice(Math.floor(azimuth), Math.floor(x * 40), 14)),
  });

type Flat = readonly [across: number, out: number];
/** A fin from its root out, by half its width. */
const FIN: readonly Flat[] = [
  [-0.45, 0],
  [0.45, 0],
  [1.75, 1.3],
  [1.75, 2.95],
  [0.8, 3.9],
  [-0.8, 3.9],
  [-1.75, 2.95],
  [-1.75, 1.3],
];
const FIN_AT = { x: 65.35, root: HULL + 0.2, deep: 0.5 };
/** The rudder first, and then those that the arms of the tower catch. */
export const FINS = [0, 90, 270] as const;

/** The part of the line across + way * out = c that lies in a fin. */
function throughFin(c: number, way: 1 | -1): readonly [Flat, Flat] | null {
  const ends: Flat[] = [];
  FIN.forEach((a, i) => {
    const b = FIN[(i + 1) % FIN.length];
    const [da, db] = [a[0] + way * a[1] - c, b[0] + way * b[1] - c];
    if (da * db > 0 || da === db) return;
    const s = da / (da - db);
    ends.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
  });
  if (ends.length < 2) return null;
  const [from, to] = [ends[0], ends[ends.length - 1]];
  return Math.hypot(from[0] - to[0], from[1] - to[1]) > 0.25 ? [from, to] : null;
}

/** An upright plate between two places of a fin. */
function plate([ay, az]: Flat, [by, bz]: Flat, deep: number, wide: number, color: Triple) {
  const long = Math.hypot(by - ay, bz - az);
  return box([deep, long, wide], [0, 0, 0], color)
    .rotateX(Math.atan2(bz - az, by - ay))
    .translate(0, (ay + by) / 2, (az + bz) / 2);
}

/**
 * A fin around the shaft that turns it: z out from the axis of the booster, and x up. Its lattice stands at 45 degrees to
 * its sides, with teeth on the side of the engines.
 */
const fin = (): BufferGeometry[] => {
  const steel: Triple = [0.43, 0.42, 0.415];
  const { deep } = FIN_AT;
  // 8 diamonds across.
  const step = 3.5 / 8;
  const parts: BufferGeometry[] = [];
  for (let k = -14; k <= 14; k++) {
    for (const way of [1, -1] as const) {
      const ends = throughFin((k + 0.5) * step + way * 1.95, way);
      const tone = shade(steel, 0.8 + 0.3 * dice(k, way, 50));
      if (ends) parts.push(plate(...ends, 0.6 * deep, 0.055, tone).translate(0.2 * deep, 0, 0));
    }
  }
  const teeth = new Pieces();
  const half = 0.36 * step;
  for (let i = -9; i <= 9; i++) {
    for (let j = -9; j <= 9; j++) {
      // Where two plates cross.
      const [y, z] = [((i - j) * step) / 2, 1.95 + ((i + j + 1) * step) / 2];
      if (Math.abs(y) > 1.6 || z > 3.75 || z < 1.42 || Math.abs(y) + z > 4.5) continue;
      const tip: Triple = [-0.5 * deep, y, z];
      const foot = [0, 1, 2, 3].map((n): Triple => {
        const a = (n * Math.PI) / 2;
        return [-0.08 * deep, y + half * Math.cos(a), z + half * Math.sin(a)];
      });
      foot.forEach((corner, n) =>
        teeth.triangle(corner, tip, foot[(n + 1) % 4], shade(steel, 0.72 + 0.2 * dice(i, j, 51))),
      );
    }
  }
  return [
    ...parts,
    teeth.build(),
    // Smooth plates around it, one across, and the solid triangle at the root.
    ...FIN.map((corner, i) =>
      plate(corner, FIN[(i + 1) % 8], deep * 0.9, 0.09, shade(steel, 1.15)),
    ),
    plate([-1.75, 1.3], [1.75, 1.3], deep, 0.09, shade(steel, 1.1)),
    solid(
      [-0.2, 0.2].flatMap((x): Triple[] => [
        [x, -0.45, 0],
        [x, 0.45, 0],
        [x, 0, 1.3],
      ]),
      shade(steel, 0.95),
    ),
    tube('z', 0.5, 0.75, [0, 0, -0.1], GREY),
  ].map((part) => part.translate(0, 0, FIN_AT.root));
};

/** The pin on which the arms of the tower take the booster, below the root of a fin. */
const catchPin = (): BufferGeometry[] => [
  box([0.4, 0.2, 0.2], [-0.4, 0, HULL + 0.55], [0.6, 0.58, 0.55]),
  box([0.12, 0.62, 0.17], [-0.58, -0.2, HULL + 0.55], [0.74, 0.7, 0.62]),
];

/** A fin of its own, for `finMover`. */
export const looseFin = (azimuth: (typeof FINS)[number]): BufferGeometry => {
  const whole = copyOf(`grid fin`, fin);
  return azimuth === 0 ? whole : build([whole, ...catchPin()]).hull;
};

const shaft = new Vector3(0, 0, 1);
const up = new Vector3(1, 0, 0);
const turn = new Quaternion();
/** Turns a fin around its shaft, degrees. */
export const finMover =
  (azimuth: number) =>
  (mesh: Mesh, angle: number): void => {
    mesh.position.set(FIN_AT.x, 0, 0);
    mesh.quaternion
      .setFromAxisAngle(up, (azimuth - 180) * DEGREE)
      .multiply(turn.setFromAxisAngle(shaft, angle * DEGREE));
  };

/** What holds the fins on the wall, with a round port above each. */
const finPods = (): BufferGeometry[] =>
  FINS.flatMap((azimuth) =>
    [
      tube('z', 0.42, 1.25, [FIN_AT.x, 0, HULL + 0.04], [0.45, 0.45, 0.47]),
      tube('z', 0.5, 0.85, [FIN_AT.x, 0, HULL + 0.06], DARK),
      tube('z', 0.12, 0.42, [FIN_AT.x + 2, 0, HULL + 0.02], DARK),
    ].map((part) => turnedTo(part, azimuth)),
  );

/** An open truss carries the ship, so that the fire of its engines gets out, and a dome of steel takes the heat. */
function hotStaging(soot: number): BufferGeometry[] {
  const strut: Triple = blend([0.5, 0.5, 0.52], SOOT, 0.55 * soot);
  const high = 1.9;
  const nodes = Array.from({ length: 20 }, (_, k) => 18 * k);
  return [
    skin({
      rows: [0, 0.55, 1, 1.35, 1.62, 1.8, high].map((x) => WALL + x),
      radius: (x) => HULL * Math.sqrt(Math.max(0, 1 - ((x - WALL) / high) ** 2)),
      columns: 32,
      dents: 0.05,
      color: (x, azimuth) =>
        blend(
          shade(STEEL, 0.72 + 0.35 * dice(Math.floor(azimuth / 12), Math.floor(x * 3), 60)),
          SOOT,
          soot * (0.35 + 0.5 * dice(Math.floor(azimuth), Math.floor(x * 5), 61)),
        ),
    }),
    ...nodes.flatMap((azimuth) => [
      turnedTo(box([0.6, 0.27, 0.2], [WALL - 0.22, 0, HULL + 0.04], DARK), azimuth),
      beam(
        around(WALL, HULL + 0.02, azimuth),
        around(TOP - 0.3, HULL - 0.12, azimuth + 6.5),
        0.23,
        strut,
      ),
      beam(
        around(WALL, HULL + 0.02, azimuth),
        around(TOP - 0.3, HULL - 0.12, azimuth - 6.5),
        0.23,
        strut,
      ),
    ]),
    lathe(
      [
        [TOP - 0.36, HULL - 0.28],
        [TOP - 0.36, HULL],
        [TOP, HULL],
        [TOP, HULL - 0.28],
        [TOP - 0.36, HULL - 0.28],
      ],
      blend([0.6, 0.6, 0.63], SOOT, 0.35 * soot),
      40,
    ),
  ];
}

/** Long covers over tanks with gas and batteries, which also carry it a little on its way back. */
const CHINES = [
  { azimuth: 160, top: 36.8 },
  { azimuth: 200, top: 36.8 },
  { azimuth: 59, top: 28.8 },
  { azimuth: 301, top: 28.8 },
] as const;

function chine({ azimuth, top }: (typeof CHINES)[number], soot: number): BufferGeometry[] {
  const [low, out] = [SKIRT.high + 0.05, 1.35];
  const many = Math.round((top - low) / 3.6);
  const step = (top - low) / many;
  return Array.from({ length: many }, (_, k) => {
    const [a, b] = [low + k * step, low + (k + 1) * step - 0.06];
    // Both ends are cut at an angle.
    const [lower, upper] = [k === 0 ? a + 0.9 : a, k === many - 1 ? b - 1.4 : b];
    const color = shade(STEEL, 0.78 + 0.22 * dice(k, azimuth, 70));
    const dirt = soot * 0.6 * (1 - smooth(5, 24, a));
    return turnedTo(
      solid(
        [-1, 1].flatMap((side): Triple[] => [
          [a, side * 0.66, HULL - 0.12],
          [b, side * 0.66, HULL - 0.12],
          [lower, side * 0.4, HULL + out],
          [upper, side * 0.4, HULL + out],
        ]),
        blend(color, SOOT, dirt),
      ),
      azimuth,
    );
  });
}

const straight = () => HULL;

/** Cables run down the side of the tower, and a pipe from there to the skirt, where it splits. */
const lines = (): BufferGeometry[] => [
  onHull([52.3, 180], [31.6, 0.72, 0.26], [0.47, 0.48, 0.51], straight),
  ...Array.from({ length: 16 }, (_, k) =>
    onHull([37.6 + 1.95 * k, 180], [0.14, 0.84, 0.32], [0.3, 0.3, 0.33], straight),
  ),
  beam(around(6.4, HULL + 0.08, 180), around(36.6, HULL + 0.08, 180), 0.2, GREY),
  ...both((side) => [
    beam(around(6.4, HULL + 0.08, 180), around(5, HULL + 0.08, 180 + side * 7), 0.2, GREY),
    // The plates through which it is filled, in foil.
    onHull([6, 180 + side * 10.5], [1.35, 0.85, 0.22], [0.72, 0.66, 0.54], straight),
    onHull([6, 180 + side * 10.5], [0.5, 0.42, 0.3], DARK, straight),
  ]),
  onHull([63.5, 318], [11, 0.15, 0.06], GREY, straight),
];

/** Super Heavy. x counts from the ends of its engines. */
export function boosterParts(options: BoosterOptions = {}): BufferGeometry[] {
  const { frost = 0.85, soot = 0, fins = true } = options;
  return [
    ...barrel({ frost, soot }),
    ...conduits(),
    thrustPlate(),
    ...boosterEngines(),
    ...hotStaging(soot),
    ...finPods(),
    ...CHINES.flatMap((one) => chine(one, soot)),
    ...lines(),
    ...(fins
      ? FINS.map((azimuth) => turnedTo(looseFin(azimuth), azimuth).translate(FIN_AT.x, 0, 0))
      : []),
  ];
}
