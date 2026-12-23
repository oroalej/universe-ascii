import {
  type BufferGeometry,
  Float32BufferAttribute,
  Object3D,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { BAGS, RECOVERY, share, swell } from '@/core/missions/recovery.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  beam,
  both,
  box,
  build,
  crumpled,
  lathe,
  paint,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import { type Canopy, settling } from '@/scene/parts/parachute.ts';

/**
 * Columbia in the Pacific, with the swimmers, rafts and helicopters, in m: x up from the water, y to the east, z to the
 * north. The helicopter is a Sikorsky SH-3D Sea King: 16.7 m long, with a rotor of 18.9 m. Where each of them was at
 * a moment is estimated.
 */

const ORANGE: Triple = [1, 0.4, 0.08];
const BLACK: Triple = [0.09, 0.09, 0.11];
const SKIN: Triple = [0.85, 0.62, 0.48];
/** The suits that kept germs in. */
const GARMENT: Triple = [0.5, 0.55, 0.47];
const GREY: Triple = [0.8, 0.82, 0.85];
const DARK: Triple = [0.22, 0.23, 0.26];

export const ball = (size: Triple, at: Triple, color: Triple) =>
  paint(new SphereGeometry(0.5, 16, 12).scale(...size), color, at);

/** The middle of the capsule, around which it turns, m above its heat shield. */
const MIDDLE = 1.15;

const capsule = new Object3D();
let posedAt = NaN;
/** Turns the capsule as it was some s after it came down: with the tip under water at first. */
function pose(t: number, clock: number): Object3D {
  if (posedAt === t + 1e4 * clock) return capsule;
  posedAt = t + 1e4 * clock;
  const upright = share(t, RECOVERY.turns);
  const rock = 0.07 * Math.sin(1.1 * clock) + 0.03 * Math.sin(2.3 * clock);
  capsule.rotation.set(
    0.5 * rock,
    0.05 * Math.sin(0.8 * clock + 1),
    2.72 * (1 - upright) + 0.06 + rock,
  );
  capsule.updateMatrix();
  capsule.position.set(-MIDDLE, 0, 0).applyEuler(capsule.rotation);
  // It dips in when it hits the water, and comes back up.
  const dip = -1.6 * Math.exp(-0.45 * t) * Math.cos(1.3 * t);
  capsule.position.x += 0.25 * upright - 0.15 * (1 - upright) + dip + swell(0, 0, clock);
  capsule.updateMatrixWorld();
  return capsule;
}

/** Something that is fixed to the capsule. */
const onCapsule = (
  parts: BufferGeometry[],
  at: Triple,
  size: (t: number) => number | null,
): LoosePart => ({
  geometry: build(parts).hull,
  move: (mesh, t, clock) => {
    const scale = size(t);
    if (scale === null) return false;
    const { matrixWorld, quaternion } = pose(t, clock);
    mesh.position.set(...at).applyMatrix4(matrixWorld);
    mesh.quaternion.copy(quaternion);
    mesh.scale.setScalar(Math.max(0.02, scale));
    return true;
  },
});

/** Something that floats by itself, from a moment on. It unfolds in so many seconds, or is there at once. */
export const afloat = (
  parts: BufferGeometry[],
  [from, until]: readonly [number, number],
  place: (t: number) => readonly [up: number, east: number, north: number],
  grows = 0,
): LoosePart => ({
  geometry: build(parts).hull,
  move: (mesh, t, clock) => {
    if (t < from || t > until) return false;
    const [up, east, north] = place(t);
    mesh.position.set(up + swell(east, north, clock), east, north);
    mesh.rotation.set(0, 0.06 * Math.sin(1.3 * clock + east), 0.06 * Math.cos(1.1 * clock + north));
    mesh.scale.setScalar(grows ? 0.35 + 0.65 * share(t, [from, from + grows]) : 1);
    return true;
  },
});

/** An orange tube around the capsule, which keeps it from sinking. */
function collar(): BufferGeometry[] {
  const ring = new TorusGeometry(2.22, 0.36, 10, 40).rotateY(Math.PI / 2);
  const straps = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    const [y, z] = [Math.cos(a), Math.sin(a)];
    return beam([-0.42, 2.25 * y, 2.25 * z], [0.42, 2.3 * y, 2.3 * z], 0.12, WHITE);
  });
  return [paint(ring, ORANGE, [0, 0, 0]), ...straps];
}

function raft(): BufferGeometry[] {
  const rim = new TorusGeometry(1.35, 0.27, 9, 30).rotateY(Math.PI / 2).scale(1, 1.35, 1);
  const floor = new SphereGeometry(1.3, 20, 6).scale(0.1, 1.35, 1);
  return [paint(rim, ORANGE, [0.12, 0, 0]), paint(floor, [0.75, 0.3, 0.08], [0.14, 0, 0])];
}

/** Head and shoulders of a diver in the water. */
export const swimmer = (): BufferGeometry[] => [
  ball([0.3, 0.26, 0.26], [0.42, 0, 0], BLACK),
  ball([0.2, 0.2, 0.12], [0.41, 0, 0.1], SKIN),
  ball([0.42, 0.62, 0.34], [0.06, 0, 0], BLACK),
  beam([0.1, 0.25, 0], [0.05, 0.5, 0.45], 0.14, BLACK),
  beam([0.1, -0.25, 0], [0.05, -0.5, 0.45], 0.14, BLACK),
];

/** Somebody who sits in the raft, in a suit with a hood and a mask. */
export const guest = (suit: Triple = GARMENT, hood = suit): BufferGeometry[] => [
  crumpled(ball([0.78, 0.52, 0.4], [0.5, 0, 0], suit), 0.16, 0.3, 0.1),
  ball([0.34, 0.3, 0.32], [1.02, 0, 0], hood),
  ball([0.18, 0.2, 0.1], [1.0, 0, 0.14], BLACK),
  ...both((side) => [
    beam([0.24, side * 0.14, 0.05], [0.42, side * 0.18, 0.5], 0.22, suit),
    beam([0.42, side * 0.18, 0.5], [0.12, side * 0.18, 0.72], 0.18, suit),
    beam([0.72, side * 0.27, 0], [0.42, side * 0.26, 0.34], 0.15, suit),
  ]),
  // Life vest.
  paint(new TorusGeometry(0.19, 0.075, 8, 16), [0.95, 0.75, 0.15], [0.78, 0, 0.12]),
];

/** A parachute that lies on the water, and slowly goes down. */
export function fallen(seed: number): BufferGeometry[] {
  const cloth = new SphereGeometry(5.4, 48, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const at = cloth.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const a = Math.atan2(z, x);
    const folds = 1 + 0.3 * Math.sin(3 * a + seed) + 0.16 * Math.sin(8 * a + 2 * seed);
    // Air is still caught below it in some places, and others are under water.
    const lump = Math.sin(0.9 * x + seed) * Math.cos(1.1 * z - seed) + 0.5 * Math.sin(2.3 * z);
    at.setXYZ(i, 0.06 * y + 0.34 * lump - 0.08, x * folds * 0.7, z * folds);
  }
  cloth.computeVertexNormals();
  const painted = paint(cloth, WHITE, [0, 0, 0]);
  const [place, color] = ['position', 'color'].map((name) => painted.getAttribute(name));
  for (let i = 0; i < place.count; i += 3) {
    const a = Math.atan2(place.getZ(i) + place.getZ(i + 1), place.getY(i) + place.getY(i + 1));
    if (Math.floor((a / Math.PI + 1) * 6) % 2) continue;
    for (let k = 0; k < 3; k++) color.setXYZ(i + k, ...ORANGE);
  }
  return [painted];
}

/** Three parachutes of 25 m over the capsule. */
export const columbiaParachutes = (): Canopy[] =>
  [0, 1, 2].map((i) => {
    const a = (i * 2 * Math.PI) / 3;
    const [y, z] = [15 * Math.cos(a), 15 * Math.sin(a)];
    const gores = 48;
    const dome = new SphereGeometry(12.7, gores, 10, 0, Math.PI * 2, 0.07, Math.PI * 0.42)
      .toNonIndexed()
      .rotateZ(-Math.PI / 2)
      .scale(0.8, 1, 1);
    const at = dome.getAttribute('position');
    const colors: number[] = [];
    for (let k = 0; k < at.count; k += 3) {
      const [cx, cy, cz] = [0, 1, 2].reduce(
        ([o, p, q], n) => [o + at.getX(k + n) / 3, p + at.getY(k + n) / 3, q + at.getZ(k + n) / 3],
        [0, 0, 0],
      );
      const around = ((Math.atan2(cz, cy) / (2 * Math.PI) + 1) % 1) * gores;
      const stripe = Math.floor(around) % 8 < 4;
      // Rings of cloth with gaps between them, and seams.
      const ring = Math.floor(cx * 1.4) % 2 ? 1 : 0.84;
      const color = (stripe ? ORANGE : WHITE).map((value) => value * ring);
      for (let n = 0; n < 3; n++) colors.push(...color);
    }
    // The cloth bulges between the lines, and its rim hangs in scallops.
    for (let k = 0; k < at.count; k++) {
      const [x, u, v] = [at.getX(k), at.getY(k), at.getZ(k)];
      const bulge = Math.abs(Math.sin((Math.atan2(v, u) * gores) / 8));
      const out = 1 + 0.05 * bulge * (1 - x / 10.2);
      at.setXYZ(k, x - 0.35 * (1 - bulge) * (1 - x / 10.2), u * out, v * out);
    }
    dome.computeVertexNormals();
    dome.setAttribute('color', new Float32BufferAttribute(colors, 3));
    dome.deleteAttribute('uv');
    // Leaning outwards, each on its own lines.
    dome
      .rotateZ(Math.cos(a) * 0.28)
      .rotateY(-Math.sin(a) * 0.28)
      .translate(38, y, z);
    const lines = Array.from({ length: 12 }, (_, k) => {
      const b = (k * Math.PI) / 6;
      return beam(
        [3.4, 0, 0],
        [40, y + 12 * Math.cos(b), z + 12 * Math.sin(b)],
        0.09,
        [0.5, 0.52, 0.56],
      );
    });
    return { cloth: [dome], lines, at: [38, y, z] };
  });

/** The body of the helicopter, with its nose along z. */
function helicopter(): BufferGeometry[] {
  const hull = lathe(
    [
      [-5.6, 0.5],
      [-4.4, 1.05],
      [-2, 1.28],
      [2.5, 1.3],
      [4.6, 1.2],
      [6, 0.85],
      [6.9, 0.3],
      [7, 0],
    ],
    GREY,
    22,
  )
    // Its axis along z, and a little taller than wide.
    .rotateY(-Math.PI / 2)
    .scale(1.12, 0.92, 1);
  const boom = lathe(
    [
      [-9.6, 0.24],
      [-4.4, 0.72],
    ],
    GREY,
    14,
  ).rotateY(-Math.PI / 2);
  return [
    hull,
    boom.translate(0.62, 0, 0),
    // A keel like that of a boat, and floats with the wheels.
    box([0.7, 1.5, 8], [-1.15, 0, 1], WHITE),
    ...both((side) => [
      ball([0.8, 0.8, 2.2], [-0.75, side * 2, 1.7], WHITE),
      beam([-0.7, side * 1, 1.7], [-0.6, side * 2, 1.7], 0.3, GREY),
      beam([-0.8, side * 2, 1.7], [-1.5, side * 2, 1.7], 0.16, DARK),
      ball([0.55, 0.3, 0.55], [-1.5, side * 2, 1.7], BLACK),
      // Windows of the pilots, the door on the right and its number.
      box([0.62, 0.05, 0.9], [0.62, side * 1.0, 5.1], BLACK),
      box([0.34, 0.05, 0.34], [0.4, side * 1.21, 1.6], BLACK),
      box([0.75, 0.05, 1.3], [0.1, side * 1.2, -2.6], DARK),
      box([0.55, 0.05, 2.6], [0.75, side * 0.62, -6.2], DARK),
    ]),
    box([0.75, 1.3, 0.5], [0.72, 0, 5.72], BLACK),
    box([1.7, 0.05, 1.35], [0.05, -1.21, -0.7], BLACK),
    // Engines and gears on the roof, and the fin.
    ball([1.05, 1.7, 4.4], [1.62, 0, 1.6], GREY),
    ...both((side) => [ball([0.6, 0.6, 1.1], [1.66, side * 0.5, 3.5], DARK)]),
    tube('x', 1.1, 0.4, [2.3, 0, 0.9], DARK),
    beam([0.6, 0, -8.8], [3.1, 0, -10], 1, GREY).scale(1, 0.3, 1),
    box([0.12, 2.2, 0.8], [2.7, 1, -9.9], GREY),
  ];
}

const rotor = (): BufferGeometry[] => [
  ...Array.from({ length: 5 }, (_, i) =>
    box([0.07, 9.2, 0.5], [0, 4.8, 0], DARK).rotateX((i * 2 * Math.PI) / 5),
  ),
  ball([0.4, 0.9, 0.9], [0, 0, 0], DARK),
];
const tailRotor = (): BufferGeometry[] =>
  Array.from({ length: 5 }, (_, i) =>
    box([1.55, 0.05, 0.2], [0.8, 0, 0], DARK).rotateY((i * 2 * Math.PI) / 5),
  );

export interface Hover {
  up: number;
  east: number;
  north: number;
  /** From north to west, radians. */
  heading: number;
}

/** They fly circles, and now and then one of them comes close and stands still in the air. */
export function circling(clock: number, far: number, up: number, phase: number): Hover {
  const a = phase + 0.11 * clock;
  return {
    ...{ up: up + 3 * Math.sin(0.4 * clock), east: far * Math.cos(a), north: far * Math.sin(a) },
    heading: a,
  };
}
export function blend(a: Hover, b: Hover, s: number): Hover {
  const mix = (x: number, y: number) => x + (y - x) * s;
  const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
  return {
    ...{ up: mix(a.up, b.up), east: mix(a.east, b.east), north: mix(a.north, b.north) },
    heading: a.heading + turn * s,
  };
}

/** The raft in which the crew waits. */
export const CREW_RAFT = [4.9, -1.2] as const;
const SWIMMERS = [
  [3.1, 0.9],
  [-2.2, 2.4],
  [0.6, -3.2],
] as const;

/** Where the helicopter with the swimmers is, and the one that picks up the crew. */
export function helicopterAt(which: 0 | 1, t: number, clock: number): Hover {
  const still = 0.4 * Math.sin(0.7 * clock + which);
  if (which === 0) {
    const close = share(t, [240, 500]) - share(t, [600, 760]);
    const hover = { up: 9.5 + still, east: -7, north: 9, heading: 0.5 };
    return blend(circling(clock, 260, 48, 1.2), hover, close);
  }
  const [east, north] = CREW_RAFT;
  // 40 feet above the raft: Naval History and Heritage Command.
  const hover = { up: 12.2 + still, east: east + 1.5, north: north + 1, heading: 0.35 };
  return blend(circling(clock, 170, 34, 3.4), hover, share(t, [2150, 2390]));
}

/** A part of a helicopter: its place on that, and how it turns by itself. */
export interface HelicopterPart {
  parts: () => BufferGeometry[];
  at: Triple;
  spin: (clock: number) => Triple;
}

export const flying = (
  place: (t: number, clock: number) => Hover,
  all: readonly HelicopterPart[],
): LoosePart[] => {
  const body = new Object3D();
  const follow = (t: number, clock: number) => {
    const { up, east, north, heading } = place(t, clock);
    body.position.set(up, east, north);
    body.rotation.set(heading, 0, 0);
    body.updateMatrixWorld();
    return body;
  };
  return all.map(({ parts, at, spin }) => ({
    geometry: build(parts()).hull,
    move: (mesh, t, clock) => {
      const { matrixWorld, quaternion } = follow(t, clock);
      mesh.position.set(...at).applyMatrix4(matrixWorld);
      mesh.rotation.set(...spin(clock));
      mesh.quaternion.premultiply(quaternion);
      return true;
    },
  }));
};

const SEA_KING: readonly HelicopterPart[] = [
  { parts: helicopter, at: [0, 0, 0], spin: () => [0, 0, 0] },
  // It would stand still or go backwards on the screen at its real 3.4 turns per second.
  { parts: rotor, at: [2.95, 0, 0.9], spin: (clock) => [9.5 * clock, 0, 0] },
  { parts: tailRotor, at: [2.9, -0.5, -9.8], spin: (clock) => [0, 17 * clock, 0] },
];

/** The net in which each of them was pulled up. */
const net = (): LoosePart => ({
  geometry: build([
    beam([0, 0, 0], [9.6, 0, 0], 0.07, DARK),
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i * Math.PI) / 3;
      return beam([-1.3, 0.55 * Math.cos(a), 0.55 * Math.sin(a)], [0.1, 0, 0], 0.06, ORANGE);
    }),
    paint(new TorusGeometry(0.55, 0.08, 6, 18).rotateY(Math.PI / 2), ORANGE, [-1.3, 0, 0]),
  ]).hull,
  move: (mesh, t, clock) => {
    if (t < 2330) return false;
    const { up, east, north } = helicopterAt(1, t, clock);
    const down = share(t, [2330, 2420]);
    mesh.position.set(up - 9.6 * down, east - 1.3, north - 0.7);
    mesh.scale.set(Math.max(0.05, down), 1, 1);
    mesh.rotation.set(0, 0.03 * Math.sin(clock), 0.03 * Math.cos(0.8 * clock));
    return true;
  },
});

/** Where the parachutes come to lie, m to the east and north, and after how many seconds. */
const CLOTH_AT = [
  [13, 10],
  [3, 13],
  [15, -3],
] as const;
const SETTLED = 6;

export function recovery(shell: () => BufferGeometry[]): LoosePart[] {
  const { bagsFill, collar: tube_, rafts, crew, hatch, swimmersJump } = RECOVERY;
  const [raftEast, raftNorth] = CREW_RAFT;
  const all = [
    onCapsule(shell(), [0, 0, 0], () => 1),
    ...BAGS.map(({ wide, at }) =>
      onCapsule(
        // They swell out of the tip of the capsule.
        [ball([wide, wide, wide], [0.5, 0.55 * at[1], 0.55 * at[2]], WHITE)],
        [at[0] - 0.5, 0.45 * at[1], 0.45 * at[2]],
        (t) => (t < bagsFill[0] ? null : share(t, bagsFill) ** 0.4),
      ),
    ),
    onCapsule(collar(), [0.85, 0, 0], (t) => (t < tube_[0] ? null : 0.86 + 0.14 * share(t, tube_))),
    ...settling(columbiaParachutes(), CLOTH_AT),
    ...CLOTH_AT.map(([east, north], i) =>
      afloat(
        fallen(i * 2.1),
        [SETTLED, 420],
        (t) => [0.1 - 0.0024 * t, east - 0.004 * t, north],
        2.5,
      ),
    ),
    afloat(raft(), [rafts[0], Infinity], () => [0, raftEast, raftNorth], 60),
    afloat(raft(), [rafts[0] + 90, Infinity], () => [0, 3.4, 6.2], 60),
    ...SWIMMERS.map(([east, north], i) => {
      const jumps = swimmersJump + (i === 0 ? 0 : 60 + 18 * i);
      return afloat(swimmer(), [jumps, Infinity], (t) => {
        // From the door of the helicopter into the water, and then to the capsule.
        const swims = share(t, [jumps + 5, jumps + 90]);
        const falls = 9 * Math.max(0, 1 - ((t - jumps) / 1.4) ** 2);
        return [falls, -7 + (east + 7) * swims, 7 + (north - 7) * swims];
      });
    }),
    // The swimmer who brought the suits, and then the three in them.
    afloat(guest(), [hatch - 300, Infinity], () => [0.2, raftEast - 0.9, raftNorth + 0.55]),
    ...crew.map((out, i) =>
      afloat(guest(), [out, Infinity], (t) => {
        const there = share(t, [out, out + 25]);
        const [east, north] = [raftEast + 0.1 + 0.55 * i, raftNorth - 0.65 + 0.35 * (i % 2)];
        return [0.2 + 1.5 * (1 - there), 1.9 + (east - 1.9) * there, north * there];
      }),
    ),
    ...([0, 1] as const).flatMap((which) =>
      flying((t, clock) => helicopterAt(which, t, clock), SEA_KING),
    ),
    net(),
  ];
  // The helicopters are there before Columbia is.
  return all.map((part, i) => ({
    ...part,
    move: (mesh, age, clock) =>
      (age >= RECOVERY.lead || i >= all.length - 7) && part.move(mesh, age - RECOVERY.lead, clock),
  }));
}
