import { type BufferGeometry, Object3D, TorusGeometry } from 'three';
import { FLOATS, PICKED_UP, porchAt, SHIP } from '@/core/missions/pickedUp.ts';
import { share, swell } from '@/core/missions/recovery.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  beam,
  both,
  box,
  build,
  lathe,
  paint,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import { mainParachutes } from '@/scene/orionModel.ts';
import { settling } from '@/scene/parts/parachute.ts';
import {
  afloat,
  ball,
  blend,
  circling,
  fallen,
  flying,
  guest,
  type HelicopterPart,
  type Hover,
  swimmer,
} from '@/scene/recoveryModel.ts';

/**
 * Integrity in the Pacific with the divers, their boats, two helicopters and the ship, in m: x up from the water, y to the
 * east, z to the north. MH-60S Sea Hawk: 19.8 m with its rotor of 16.4 m; USS John P. Murtha: 208 m long and 32 m wide
 * (Wikipedia). Where each of them was at a moment is estimated.
 */

const ORANGE: Triple = [1, 0.42, 0.08];
const YELLOW: Triple = [0.98, 0.74, 0.16];
const BLACK: Triple = [0.09, 0.09, 0.11];
const NAVY: Triple = [0.5, 0.54, 0.59];
const PALE: Triple = [0.62, 0.65, 0.69];
const DARK: Triple = [0.24, 0.26, 0.29];
const DECK: Triple = [0.3, 0.31, 0.33];

const capsule = new Object3D();
let posedAt = NaN;
/** It came down upright, and stayed so. */
function pose(t: number, clock: number): Object3D {
  if (posedAt === t + 1e4 * clock) return capsule;
  posedAt = t + 1e4 * clock;
  // Much less once the collar is around it.
  const loose = 1 - 0.6 * share(t, PICKED_UP.collar);
  const dip = -1.9 * Math.exp(-0.42 * t) * Math.cos(1.25 * t);
  capsule.rotation.set(
    0.05 * loose * Math.sin(1.0 * clock),
    0.06 * loose * Math.sin(0.8 * clock + 1) + 0.16 * Math.exp(-0.2 * t) * Math.sin(1.6 * t),
    0.09 * loose * Math.sin(1.15 * clock) + 0.03,
  );
  capsule.position.set(-0.75 + dip + swell(0, 0, clock), 0, 0);
  capsule.updateMatrixWorld();
  return capsule;
}
const onCapsule = (
  parts: BufferGeometry[],
  size: (t: number) => number | null,
  at: Triple = [0, 0, 0],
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

/** Round tubes of cloth full of air, one above the other. */
function collar(): BufferGeometry[] {
  const ring = (x: number, radius: number) =>
    paint(new TorusGeometry(radius, 0.33, 10, 44).rotateY(Math.PI / 2), ORANGE, [x, 0, 0]);
  return [
    ring(0.55, 2.86),
    ring(1.05, 2.72),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      return beam([0.2, 3.1 * y, 3.1 * z], [1.4, 2.9 * y, 2.9 * z], 0.11, WHITE);
    }),
  ];
}

/** The raft next to the hatch: tubes around a floor of 3 by 4.4 m. */
const porch = (): BufferGeometry[] => [
  ...both((side) => [
    tube('z', 4.6, 0.62, [0.2, side * 1.5, 0], ORANGE),
    tube('y', 3.4, 0.62, [0.2, 0, side * 2.2], ORANGE),
    ...[-1.1, 0, 1.1].map((z) => box([0.66, 0.1, 0.12], [0.2, side * 1.5, z], WHITE)),
  ]),
  // High enough that no wave comes over it.
  box([0.2, 3, 4.4], [0.24, 0, 0], YELLOW),
];

/** A boat of 7 m with a tube around it, and four people. Its bow points along z. */
function boat(): BufferGeometry[] {
  const crew = [
    [-0.45, -1.6],
    [0.5, -1.4],
    [0.1, 0.3],
    [-0.5, 1.5],
  ] as const;
  return [
    solid(
      [
        [0.4, -1.1, -3.3],
        [0.4, 1.1, -3.3],
        [-0.35, 0, -3.3],
        [0.5, 0, 3.7],
        [0.45, 1.1, 1.6],
        [0.45, -1.1, 1.6],
        [-0.3, 0, 1.8],
      ],
      DARK,
    ),
    ...both((side) => [
      beam([0.5, side * 1.15, -3.4], [0.5, side * 1.15, 1.7], 0.5, NAVY),
      beam([0.5, side * 1.15, 1.7], [0.7, 0, 3.8], 0.48, NAVY),
    ]),
    box([0.9, 0.8, 0.7], [0.95, 0, -0.4], PALE),
    beam([0.5, 0.9, -2.9], [2.5, 0.9, -2.9], 0.1, PALE),
    beam([0.5, -0.9, -2.9], [2.5, -0.9, -2.9], 0.1, PALE),
    beam([2.5, 0.9, -2.9], [2.5, -0.9, -2.9], 0.1, PALE),
    ...crew.flatMap(([y, z]) => [
      ball([0.8, 0.5, 0.36], [1.05, y, z], [0.27, 0.3, 0.27]),
      ball([0.3, 0.28, 0.28], [1.6, y, z], [0.62, 0.62, 0.58]),
      ball([0.44, 0.54, 0.4], [1.12, y, z], [0.42, 0.4, 0.28]),
    ]),
  ];
}

/** Their boats come from the ship, wait, and go around the capsule at some distance. */
const BOATS = [
  { off: 0, east: 9, north: 5, heading: -2.2 },
  { off: 260, east: -8.5, north: 6.5, heading: 2.1 },
  { off: 520, east: 6, north: -12, heading: -0.7 },
] as const;
const boatPart = (which: 0 | 1 | 2): LoosePart => {
  const { off, east, north, heading } = BOATS[which];
  return {
    geometry: build(boat()).hull,
    move: (mesh, t, clock) => {
      const [from, to] = PICKED_UP.boats;
      if (t < from + off) return false;
      const s = share(t, [from + off, to + off]);
      const start = [SHIP[0] * 0.5 + 60 * which, SHIP[1] * 0.5] as const;
      const [y, z] = [start[0] + (east - start[0]) * s, start[1] + (north - start[1]) * s];
      mesh.position.set(-0.05 + swell(y, z, clock), y, z);
      const way = Math.atan2(-(east - start[0]), north - start[1]);
      mesh.rotation.set(
        way + (heading - way) * share(s, [0.85, 1]),
        0.05 * Math.sin(1.2 * clock + which),
        0.05 * Math.sin(1.5 * clock),
      );
      return true;
    },
  };
};

/** Divers around the capsule. */
const DIVERS = [
  [3.6, 2.2],
  [-3.4, 1.8],
  [-1.2, -3.9],
  [2.2, -4.1],
  [6.9, 1.6],
] as const;

/** The body of the helicopter, with its nose along z. */
function seaHawk(): BufferGeometry[] {
  const hull = lathe(
    [
      [-4.2, 0.75],
      [-2.6, 1.14],
      [2.8, 1.16],
      [4.4, 1.02],
      [5.5, 0.6],
      [6, 0],
    ],
    NAVY,
    20,
  )
    .rotateY(-Math.PI / 2)
    .scale(1.05, 1, 1);
  const boom = lathe(
    [
      [-9.2, 0.26],
      [-4.2, 0.72],
    ],
    NAVY,
    14,
  ).rotateY(-Math.PI / 2);
  return [
    hull,
    boom.translate(0.4, 0, 0),
    // Engines above the cabin, and the tail that leans back.
    ball([1.1, 2.1, 5], [1.5, 0, 0.2], NAVY),
    ...both((side) => [
      tube('z', 2.7, 0.75, [1.55, side * 0.8, -0.2], PALE),
      box([0.62, 0.05, 1], [0.35, side * 1.02, 4.1], BLACK),
      box([1.5, 0.06, 1.75], [-0.05, side * 1.15, 0.6], BLACK),
      box([0.5, 0.05, 1.2], [0.4, side * 1.13, -1.7], DARK),
      beam([-0.9, side * 0.9, 2.5], [-1.75, side * 1.35, 2.5], 0.16, DARK),
      ball([0.66, 0.3, 0.66], [-1.75, side * 1.4, 2.5], BLACK),
    ]),
    box([0.7, 1.4, 0.4], [0.45, 0, 5], BLACK),
    ball([0.5, 0.25, 0.5], [-0.75, 0, -8.2], BLACK),
    beam([-0.6, 0, -8.2], [0.3, 0, -7.9], 0.14, DARK),
    beam([0.4, 0, -8.6], [2.9, 0, -10], 1, NAVY).scale(1, 0.32, 1),
    box([0.12, 4.3, 0.9], [0.55, 0, -9], NAVY),
    tube('x', 0.9, 0.4, [2.35, 0, 0.6], DARK),
    // The winch over the door.
    beam([1.35, -1.1, 1.2], [1.35, -1.9, 1.2], 0.2, PALE),
  ];
}
const HAWK: readonly HelicopterPart[] = [
  { parts: seaHawk, at: [0, 0, 0], spin: () => [0, 0, 0] },
  {
    parts: () => [
      ...[0, 1, 2, 3].map((i) =>
        box([0.07, 7.9, 0.53], [0, 4.2, 0], DARK).rotateX((i * Math.PI) / 2),
      ),
      ball([0.4, 0.9, 0.9], [0, 0, 0], DARK),
    ],
    at: [2.85, 0, 0.6],
    spin: (clock) => [10.2 * clock, 0, 0],
  },
  {
    parts: () =>
      [0, 1, 2, 3].map((i) =>
        box([1.6, 0.05, 0.24], [0.85, 0, 0], DARK).rotateY((i * Math.PI) / 2),
      ),
    at: [2.7, -0.45, -9.9],
    spin: (clock) => [0, 19 * clock, 0],
  },
];

/** The first picks up Koch and Glover, and the second waits its turn. */
export function hawkAt(which: 0 | 1, t: number, clock: number): Hover {
  const still = 0.4 * Math.sin(0.7 * clock + which);
  const { helicopters } = PICKED_UP;
  if (which === 1) return circling(clock, 240, 46, 3.6);
  const [east, north] = porchAt(t);
  const hover = { up: 14 + still, east: east + 2, north: north - 0.6, heading: 0.5 };
  return blend(
    circling(clock, 190, 38, 0.9),
    hover,
    share(t, [helicopters[0], helicopters[0] + 230]),
  );
}

/** The basket on its line. */
const line = (): LoosePart => ({
  geometry: build([
    beam([0, 0, 0], [12.6, 0, 0], 0.07, DARK),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2;
      return beam([-1, 0.45 * Math.cos(a), 0.45 * Math.sin(a)], [0.1, 0, 0], 0.06, ORANGE);
    }),
    paint(new TorusGeometry(0.46, 0.09, 6, 18).rotateY(Math.PI / 2), ORANGE, [-1, 0, 0]),
  ]).hull,
  move: (mesh, t, clock) => {
    const from = PICKED_UP.helicopters[0] + 230;
    if (t < from) return false;
    const { up, east, north } = hawkAt(0, t, clock);
    const down = share(t, [from, from + 70]);
    mesh.position.set(up + 1.35 - 12.6 * down, east - 1.9, north + 1.2);
    mesh.scale.set(Math.max(0.05, down), 1, 1);
    mesh.rotation.set(0, 0.03 * Math.sin(clock), 0.03 * Math.cos(0.8 * clock));
    return true;
  },
});

/** USS John P. Murtha, with its bow along z. It carries boats in a dock at its stern, and helicopters on its deck. */
function ship(): BufferGeometry[] {
  const block = (
    [low, high]: readonly [number, number],
    wide: number,
    [aft, bow]: readonly [number, number],
    color: Triple = PALE,
  ) => box([high - low, wide, bow - aft], [(low + high) / 2, 0, (aft + bow) / 2], color);
  /** A mast with eight sides that hides the antennas. */
  const mast = (z: number) =>
    lathe(
      [
        [27, 6],
        [36, 5.4],
        [52, 2.4],
        [54, 0],
      ],
      PALE,
      8,
    ).translate(0, 0, z);
  return [
    solid(
      [-1, 1].flatMap((side) => [
        [-2, side * 13.5, -103] as const,
        [15, side * 16, -104] as const,
        [15, side * 16, 48] as const,
        [-2, side * 11.5, 45] as const,
        [19, side * 1.2, 104] as const,
        [-2, side * 0.6, 88] as const,
        [18, side * 13, 72] as const,
      ]),
      NAVY,
    ),
    // The deck for helicopters, and the gate of the dock below it.
    block([14.9, 15.3], 31, [-103, -28], DECK),
    ...[-78, -48].map((z) => box([0.1, 14, 0.8], [15.4, 0, z], WHITE)),
    box([12, 18, 0.6], [7, 0, -104], DARK),
    // Hangar, bridge and the two masts.
    block([15, 27], 28, [-28, 34]),
    block([15, 24], 26, [34, 52]),
    block([27, 32], 24, [18, 36]),
    box([1.4, 23, 0.6], [30.5, 0, 36], BLACK),
    box([7, 16, 0.6], [19, 0, -28.2], DARK),
    mast(-12),
    mast(27),
    ...both((side) => [
      box([5, 5, 10], [29.5, side * 7, 4], NAVY),
      box([2, 0.5, 40], [21, side * 14.1, 6], DARK),
    ]),
    // The gun mounts and capstans in front.
    block([18, 20.5], 8, [60, 70], PALE),
  ];
}
const shipPart = (): LoosePart => ({
  geometry: build(ship()).hull,
  move: (mesh, _, clock) => {
    mesh.position.set(0.25 * Math.sin(0.4 * clock), ...SHIP);
    mesh.rotation.set(1.15, 0, 0.006 * Math.sin(0.5 * clock));
    return true;
  },
});

/** Their suits are orange. */
const SUIT: Triple = [1, 0.4, 0.1];

/** Where the parachutes come to lie, m to the east and north, and after how many seconds. */
const CLOTH_AT = [
  [27, 12],
  [-19, 24],
  [10, 20],
] as const;
const SETTLED = 7.6;

export function pickedUp(shell: () => BufferGeometry[]): LoosePart[] {
  const { lead, bagsFill, collar: ring, porch: raft, crew } = PICKED_UP;
  const all: LoosePart[] = [
    onCapsule(shell(), () => 1),
    ...FLOATS.map((angle) =>
      onCapsule(
        [ball([1.35, 1.35, 1.35], [0, 0, 0], ORANGE), tube('x', 1.38, 0.3, [0, 0, 0], YELLOW)].map(
          (part) => part.translate(0.6, 0.53 * Math.cos(angle), 0.53 * Math.sin(angle)),
        ),
        (t) => (t < bagsFill[0] ? null : share(t, bagsFill) ** 0.4),
        // They swell out of the top of the capsule.
        [2.95, 0.72 * Math.cos(angle), 0.72 * Math.sin(angle)],
      ),
    ),
    onCapsule(collar(), (t) => (t < ring[0] ? null : 0.86 + 0.14 * share(t, ring))),
    ...settling(mainParachutes(), CLOTH_AT),
    ...CLOTH_AT.map(([east, north], i) =>
      afloat(
        fallen(3 + i * 1.7).map((part) => part.scale(1.3, 1.9, 1.9)),
        [SETTLED, 700],
        (t) => [0.1 - 0.0016 * t, east + 0.012 * t, north],
        2.5,
      ),
    ),
    ...([0, 1, 2] as const).map(boatPart),
    ...DIVERS.map(([east, north], i) => {
      const jumps = 2500 + 70 * i;
      return afloat(swimmer(), [jumps, Infinity], (t) => {
        const swims = share(t, [jumps, jumps + 200]);
        const from = i % 2 ? [-8, 5] : [8, 4];
        return [0, from[0] + (east - from[0]) * swims, from[1] + (north - from[1]) * swims];
      });
    }),
    {
      geometry: build(porch()).hull,
      move: (mesh, t, clock) => {
        if (t < raft[0]) return false;
        const [east, north] = porchAt(t);
        mesh.position.set(0.1 + swell(east, north, clock), east, north);
        mesh.rotation.set(0.35 * share(t, PICKED_UP.drifts), 0, 0.04 * Math.sin(1.1 * clock));
        mesh.scale.setScalar(0.35 + 0.65 * share(t, raft));
        return true;
      },
    },
    ...crew.map((out, i) =>
      afloat(guest(SUIT, [0.9, 0.9, 0.92]), [out, Infinity], (t) => {
        const there = share(t, [out, out + 30]);
        const [east, north] = porchAt(t);
        const seat = [east + (i % 2 ? 0.75 : -0.6), north + (i < 2 ? 1.1 : -1.1)];
        return [0.45 + 1.3 * (1 - there), 2.4 + (seat[0] - 2.4) * there, seat[1] * there];
      }),
    ),
    // Somebody who helps them.
    afloat(guest([0.16, 0.2, 0.2], BLACK), [raft[1], Infinity], (t) => {
      const [east, north] = porchAt(t);
      return [0.45, east + 0.1, north];
    }),
    line(),
    ...([0, 1] as const).flatMap((which) => flying((t, clock) => hawkAt(which, t, clock), HAWK)),
    shipPart(),
  ];
  // The ship and the helicopters are there before Integrity is.
  return all.map((part, i) => ({
    ...part,
    move: (mesh, age, clock) =>
      (age >= lead || i >= all.length - 7) && part.move(mesh, age - lead, clock),
  }));
}
