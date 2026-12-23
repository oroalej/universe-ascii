import { type BufferGeometry, Matrix4, type Mesh, Quaternion, Vector3 } from 'three';
import { build, lathe, solid, type Triple } from '@/scene/parts/craft.ts';
import {
  around,
  blend,
  DEGREE,
  dice,
  HULL,
  Pieces,
  shade,
  shipRadius,
  STEEL,
  TILE,
  tileTone,
} from '@/scene/starshipHull.ts';

/**
 * The four flaps of Starship, m. Places, sizes and thickness: "Starship and Super Heavy dimensions",
 * github.com/spacecraft-models/starship, 2026, measured in photos by NASASpaceFlight and Ringwatchers: 17 m from tip to
 * tip of the aft flaps, whose hinges are at both sides, and forward flaps that lean 14 degrees to the back at rest, with
 * hinges at 98 degrees from the belly. The lower ends of the aft flaps are hidden in the photo, so they are a guess.
 */

export type FlapName = 'forward' | 'aft';
export type Side = 1 | -1;

/** From the foot of the hinge: along it, and away from it. */
type Corner = readonly [along: number, out: number];

/** The hinge of a forward flap follows the slope of the nose. */
const HINGE = (() => {
  const [low, high] = [43.3, 48.6];
  const lean = Math.atan2(shipRadius(low) - shipRadius(high), high - low);
  return { low, long: (high - low) / Math.cos(lean), lean, azimuth: 98 };
})();
/** From up and out on the ship to along and away from the hinge. */
const leaned = (up: number, out: number): Corner => [
  up * Math.cos(HINGE.lean) - out * Math.sin(HINGE.lean),
  up * Math.sin(HINGE.lean) + out * Math.cos(HINGE.lean),
];

/** The hinges of the aft flaps stand off the hull, behind a strip with tiles. */
const AFT = { low: 1, long: 12.5, out: HULL + 0.36, azimuth: 90 };

interface Shape {
  /** Around it to the left, as seen from the back of the ship on the side towards +y. */
  outline: readonly Corner[];
  /** Thickness at the hinge and at the tip. */
  thick: readonly [number, number];
  reach: number;
  hinge: number;
}

const SHAPES: Readonly<Record<FlapName, Shape>> = {
  forward: {
    outline: [
      [HINGE.long, 0.1],
      [HINGE.long - 0.35, 0.55],
      leaned(1.35, 3.62),
      leaned(0.95, 3.8),
      leaned(-0.75, 3.8),
      leaned(-1.02, 3.5),
      [-0.1, 0.1],
    ],
    ...{ thick: [0.34, 0.3], reach: 3.95, hinge: 0.24 },
  },
  aft: {
    outline: [
      [AFT.long, 0.1],
      [AFT.long - 0.5, 0.55],
      [8, 3.35],
      [7.35, 3.62],
      [0.75, 3.62],
      [0.25, 3.3],
      [0, 0.1],
    ],
    ...{ thick: [0.7, 0.35], reach: 3.62, hinge: 0.36 },
  },
};

const inside = (outline: readonly Corner[], [x, y]: Corner, room: number): boolean =>
  outline.every(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    const long = Math.hypot(bx - ax, by - ay);
    return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long > room;
  });

/** Towards the middle, so that the edges are round. */
function shrunk(outline: readonly Corner[], by: number): Corner[] {
  const middle = [0, 1].map((k) => outline.reduce((sum, c) => sum + c[k], 0) / outline.length);
  return outline.map(([x, y]) => {
    const [dx, dy] = [middle[0] - x, middle[1] - y];
    const long = Math.hypot(dx, dy);
    return [x + (dx / long) * by, y + (dy / long) * by];
  });
}

interface FlapLook {
  /** 0 as new, 1 after the way through the air. */
  worn?: number;
  /** Width of a drawn tile. */
  size?: number;
}

/** A flap at the side towards +y: x along its hinge, y away from it, and z to the back of the ship. */
function flapAt(name: FlapName, { worn = 0, size = 0.62 }: FlapLook): BufferGeometry[] {
  const { outline, thick, reach, hinge } = SHAPES[name];
  const pieces = new Pieces();
  const half = (out: number) => (thick[0] + (thick[1] - thick[0]) * (out / reach)) / 2;
  const at = ([x, y]: Corner, way: number, more = 0): Triple => [x, y, way * (half(y) + more)];
  const inner = shrunk(outline, 0.16);
  const grout = shade(TILE, 0.55);
  const back = name === 'aft' ? grout : STEEL;
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length;
    const [a, b] = [outline[i], outline[next]];
    const [ra, rb]: Triple[] = [
      [a[0], a[1], 0],
      [b[0], b[1], 0],
    ];
    // The rim, and then both faces. The outline goes to the left as seen from the back.
    const rim = blend(shade(TILE, 1.2), STEEL, name === 'forward' ? 0.5 : 0);
    pieces.triangle(ra, rb, at(inner[next], 1), rim);
    pieces.triangle(ra, at(inner[next], 1), at(inner[i], 1), rim);
    pieces.triangle(rb, ra, at(inner[i], -1), shade(TILE, 1.3));
    pieces.triangle(rb, at(inner[i], -1), at(inner[next], -1), shade(TILE, 1.3));
    if (i > 0 && next > 0) {
      pieces.triangle(at(inner[0], 1), at(inner[i], 1), at(inner[next], 1), back);
      pieces.triangle(at(inner[0], -1), at(inner[next], -1), at(inner[i], -1), grout);
    }
  }
  const side = (size / Math.sqrt(3)) * 0.955;
  const pitch = 1.5 * (size / Math.sqrt(3));
  const [low, high] = [-2.5, 13];
  for (let row = 0; row * pitch < high - low; row++) {
    for (let k = 0; k * size < reach; k++) {
      const middle: Corner = [low + row * pitch, (k + (row % 2 ? 0.75 : 0.25)) * size];
      if (!inside(outline, middle, 0.52 * size + 0.1)) continue;
      for (const way of name === 'aft' ? ([-1, 1] as const) : ([-1] as const)) {
        const tone = tileTone(dice(row, k, way), 0.012, worn * 0.3);
        const corners = Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3;
          return at([middle[0] + side * Math.cos(a), middle[1] + side * Math.sin(a)], way, 0.025);
        });
        const normal: Triple = [0.1 * (dice(k, row, 3) - 0.5), 0.16 * (dice(k, row, 4) - 0.5), way];
        for (let i = 1; i < 5; i++) {
          const [b, c] = way > 0 ? [i, i + 1] : [i + 1, i];
          pieces.triangle(corners[0], corners[b], corners[c], tone, normal);
        }
      }
    }
  }
  const long = name === 'aft' ? AFT.long : HINGE.long;
  // Three or four hinges, one of them with the motors.
  const knuckles = name === 'aft' ? [0.1, 0.36, 0.62, 0.88] : [0.12, 0.5, 0.86];
  const large = name === 'aft' ? 2 : 1;
  return [
    pieces.build(),
    lathe(
      [
        [0.02, 0],
        [0.05, hinge],
        [long - 0.15, hinge * 0.96],
        [long + 0.12, 0],
      ],
      shade(TILE, 1.5),
      10,
    ),
    ...knuckles.map((s, k) =>
      lathe(
        [
          [s * long - (k === large ? 0.6 : 0.28), hinge + 0.02],
          [s * long - (k === large ? 0.5 : 0.2), hinge + 0.09],
          [s * long + (k === large ? 0.5 : 0.2), hinge + 0.09],
          [s * long + (k === large ? 0.6 : 0.28), hinge + 0.02],
        ],
        [0.34, 0.34, 0.36],
        10,
      ),
    ),
  ];
}

/** The same at the other side. */
function mirrored(geometry: BufferGeometry): BufferGeometry {
  for (const name of ['position', 'normal', 'color']) {
    const list = geometry.getAttribute(name);
    for (let i = 0; i < list.count; i += 3) {
      const [x, y, z] = [list.getX(i + 1), list.getY(i + 1), list.getZ(i + 1)];
      list.setXYZ(i + 1, list.getX(i + 2), list.getY(i + 2), list.getZ(i + 2));
      list.setXYZ(i + 2, x, y, z);
    }
    if (name !== 'color') for (let i = 0; i < list.count; i++) list.setY(i, -list.getY(i));
  }
  return geometry;
}

/** The foot of its hinge, and how the axes of the flap lie there. */
function hingeOf(name: FlapName, side: Side): { at: Vector3; axes: Quaternion } {
  const azimuth = name === 'aft' ? AFT.azimuth : HINGE.azimuth;
  const lean = name === 'aft' ? 0 : HINGE.lean;
  const at =
    name === 'aft'
      ? around(AFT.low, AFT.out, azimuth)
      : around(HINGE.low, shipRadius(HINGE.low) + 0.12, azimuth);
  const [, outY, outZ] = around(0, 1, azimuth);
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  // For the other side both the place and its axes are mirrored, which keeps them right-handed.
  const axes = new Matrix4().makeBasis(
    new Vector3(cos, -sin * outY * side, -sin * outZ),
    new Vector3(sin * side, cos * outY, cos * outZ * side),
    new Vector3(0, -outZ * side, outY),
  );
  return {
    at: new Vector3(at[0], at[1] * side, at[2]),
    axes: new Quaternion().setFromRotationMatrix(axes),
  };
}

const turn = new Quaternion();
const X = new Vector3(1, 0, 0);

/** Where a flap of its own is at an angle, degrees: 0 straight out to the side, and more to the back of the ship. */
export function flapMover(name: FlapName, side: Side): (mesh: Mesh, angle: number) => void {
  const { at, axes } = hingeOf(name, side);
  return (mesh, angle) => {
    mesh.position.copy(at);
    mesh.quaternion.copy(axes).multiply(turn.setFromAxisAngle(X, side * angle * DEGREE));
  };
}

/** A flap on axes of its own, for `flapMover`. */
export const looseFlap = (name: FlapName, side: Side, look: FlapLook = {}): BufferGeometry => {
  const { hull } = build(flapAt(name, look));
  return side > 0 ? hull : mirrored(hull);
};

/** A flap in its place at an angle. */
export function flap(
  name: FlapName,
  side: Side,
  angle: number,
  look: FlapLook = {},
): BufferGeometry {
  const { at, axes } = hingeOf(name, side);
  turn.setFromAxisAngle(X, side * angle * DEGREE);
  return looseFlap(name, side, look)
    .applyQuaternion(axes.multiply(turn))
    .translate(at.x, at.y, at.z);
}

/** What stays on the hull: strips with tiles in front of the hinges, and a cap above each aft one. */
export function flapRoots(side: Side): BufferGeometry[] {
  const strip = (x: number, wide: number, out: number): Triple[] => [
    [x, side * Math.sqrt(HULL ** 2 - 0.9 ** 2) * 0.99, -wide],
    [x, side * (HULL + out), -0.36],
    [x, side * (HULL + out), 0.1],
    [x, side * Math.sqrt(HULL ** 2 - 0.4 ** 2) * 0.99, 0.4],
  ];
  const { low, long } = AFT;
  return [
    solid([...strip(low, 0.95, 0.42), ...strip(low + long, 0.95, 0.42)], shade(TILE, 1.25)),
    solid(
      [
        ...strip(low + long, 0.9, 0.42),
        ...strip(low + long + 0.75, 0.6, 0.26),
        [low + long + 1.75, side * (HULL + 0.01), -0.3],
      ],
      shade(TILE, 1.6),
    ),
  ];
}
