import { type BufferGeometry, Object3D, SphereGeometry } from 'three';
import { type Pace, paceAt, type Walker } from '@/core/missions/moonwalk.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  along,
  beam,
  both,
  box,
  copyOf,
  crumpled,
  lathe,
  paint,
  SILVER,
  solid,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';

/**
 * An astronaut in the suit of Apollo 11, in metres: x up, y to his right, and he faces +z. He is built in pieces that
 * turn in his hips, knees, shoulders and elbows, each with its joint at the origin and hanging down from there.
 *
 * What the suit has, and where: NASA, Apollo 11 Lunar Surface Journal, "Portable Life Support System" and "Buzz
 * Aldrin's Apollo 11 suit". Size of the backpack, 26 by 18 by 10 inches: Wikipedia, "Primary life support system". The
 * lengths of the limbs are those of an average tall man, and how he moved is drawn after the film of the mission.
 */

const SUIT: Triple = [0.9, 0.9, 0.92];
const CREASE: Triple = [0.6, 0.61, 0.66];
const PACK: Triple = [0.78, 0.79, 0.82];
const GLOVE: Triple = [0.5, 0.52, 0.56];
const RUBBER: Triple = [0.36, 0.45, 0.62];
const VISOR: Triple = [1, 0.66, 0.16];
const DARK: Triple = [0.13, 0.13, 0.15];
const RED: Triple = [0.85, 0.12, 0.12];
const BLUE: Triple = [0.12, 0.25, 0.85];

/** Lengths between the joints, m. The boot counts from the ankle to the ground. */
const SIZE = { thigh: 0.41, shin: 0.4, boot: 0.13, trunk: 0.5, arm: 0.3, fore: 0.28 };
/** Joints on the trunk, from the hips: half the width at the hips and at the shoulders. */
const WIDE = { hips: 0.12, shoulders: 0.29 };

/** Part of a sleeve or a leg: it bulges between the joints, and has folds where it bends. */
function sleeve(from: Triple, to: Triple, wide: readonly [number, number]): BufferGeometry[] {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const half = long / 2;
  const steps = 14;
  const profile = Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps;
    const width = wide[0] + (wide[1] - wide[0]) * s;
    // Layers of cloth over a suit full of air: folds near both ends.
    const folds = 0.07 * Math.cos(s * Math.PI * 14) * Math.abs(2 * s - 1) ** 1.5;
    return [-half + long * s, (width / 2) * (1 + 0.1 * Math.sin(Math.PI * s) + folds)] as const;
  });
  const cloth = lathe(
    [[-half - 0.35 * wide[0], 0], [-half - 0.2 * wide[0], 0.38 * wide[0]], ...profile, [half, 0]],
    SUIT,
    14,
  );
  return [crumpled(along(cloth, from, to), 0.12, 0.2, 0.09)];
}

const ball = (size: Triple, at: Triple, color: Triple) =>
  paint(new SphereGeometry(0.5, 18, 12).scale(...size), color, at);

/** Chest, backpack and helmet. */
function trunk(): BufferGeometry[] {
  const neck = SIZE.trunk + 0.07;
  const head = neck + 0.17;
  const body = lathe(
    [
      [-0.12, 0],
      [-0.11, 0.13],
      [0, 0.205],
      [0.08, 0.2],
      [0.14, 0.185],
      [0.2, 0.2],
      [0.34, 0.235],
      [0.45, 0.225],
      [0.54, 0.15],
      [neck, 0.13],
    ],
    SUIT,
    20,
  );
  const pack = (x: readonly [number, number], y: number, z: readonly [number, number], c: Triple) =>
    crumpled(
      solid(
        x.flatMap((height, i): Triple[] => {
          // Its corners are cut off, as cloth over a box looks.
          const inset = 0.035 * (i === 0 ? 1 : 1.2);
          return [
            [height, y, z[0]],
            [height, -y, z[0]],
            [height, y - inset, z[1]],
            [height, inset - y, z[1]],
          ];
        }),
        c,
      ),
      0.14,
      0.16,
      0.08,
    );
  return [
    crumpled(body.scale(1, 1.12, 0.84), 0.13, 0.2, 0.09),
    // Backpack, with the emergency oxygen on top of it and the whip of the radio.
    pack([-0.03, 0.63], 0.23, [-0.17, -0.43], PACK),
    pack([0.645, 0.9], 0.225, [-0.2, -0.4], SUIT),
    box([0.012, 0.46, 0.24], [0.637, 0, -0.3], DARK),
    beam([0.9, -0.17, -0.3], [1.22, -0.17, -0.31], 0.018, SILVER),
    // Straps, the box with its switches on the chest, and the camera in front of that.
    ...both((side) => [
      beam([0.53, side * 0.14, -0.17], [0.56, side * 0.14, 0.05], 0.04, PACK),
      beam([0.56, side * 0.14, 0.05], [0.36, side * 0.13, 0.215], 0.04, PACK),
      beam([0.04, side * 0.22, -0.18], [0.02, side * 0.19, 0.12], 0.035, PACK),
    ]),
    box([0.17, 0.26, 0.1], [0.34, 0, 0.245], PACK),
    box([0.03, 0.2, 0.02], [0.4, 0, 0.3], DARK),
    box([0.1, 0.1, 0.09], [0.32, 0, 0.335], SILVER),
    tube('z', 0.07, 0.07, [0.32, 0, 0.4], DARK),
    // Hoses from the backpack around to the blue and red fittings.
    ...both((side) =>
      [0, 1].flatMap((row) => {
        const x = 0.13 + 0.075 * row;
        const end: Triple = [x + 0.04, side * 0.075, 0.2];
        return [
          beam([x - 0.09, side * 0.21, -0.2], [x - 0.05, side * 0.29, -0.03], 0.034, GLOVE),
          beam([x - 0.05, side * 0.29, -0.03], [x, side * 0.215, 0.15], 0.034, GLOVE),
          beam([x, side * 0.215, 0.15], end, 0.034, GLOVE),
          tube('z', 0.05, 0.055, end, row ? RED : BLUE),
        ];
      }),
    ),
    // Collar and helmet: a white shell, open at the front for a visor that is covered with gold.
    lathe(
      [
        [neck - 0.03, 0.155],
        [neck, 0.165],
        [neck + 0.03, 0.155],
      ],
      SILVER,
    ),
    ball([0.37, 0.33, 0.35], [head, 0, -0.005], SUIT),
    ball([0.255, 0.285, 0.25], [head, 0, 0.065], DARK),
    ball([0.235, 0.27, 0.27], [head, 0, 0.066], VISOR),
    ...both((side) => [ball([0.15, 0.03, 0.15], [head, side * 0.163, 0.02], PACK)]),
    // The patches of the mission and of NASA.
    ball([0.075, 0.075, 0.02], [0.45, -0.1, 0.18], BLUE),
    ball([0.075, 0.075, 0.02], [0.45, 0.1, 0.18], [0.7, 0.62, 0.3]),
  ];
}

const thigh = (side: number): BufferGeometry[] => [
  ...sleeve([0.02, 0, 0], [-SIZE.thigh, 0, 0], [0.225, 0.18]),
  // A pocket on the outside.
  crumpled(box([0.2, 0.05, 0.16], [-0.2, side * 0.1, 0.01], SUIT), 0.1, 0.2, 0.1),
];

/** Below the knee, with the boot that he wore over the one of the suit. */
const shin = (): BufferGeometry[] => {
  const ankle = -SIZE.shin;
  const sole = ankle - SIZE.boot;
  const boot = (x: number, back: number, front: number, wide: number): Triple[] => [
    [x, wide * 0.7, -back],
    [x, -wide * 0.7, -back],
    [x, wide, front * 0.6],
    [x, -wide, front * 0.6],
    [x, wide * 0.6, front],
    [x, -wide * 0.6, front],
  ];
  return [
    ...sleeve([0, 0, 0], [ankle, 0, 0], [0.19, 0.155]),
    tube('x', 0.07, 0.185, [ankle + 0.02, 0, 0], CREASE),
    crumpled(
      solid(
        [...boot(ankle + 0.03, 0.09, 0.09, 0.085), ...boot(sole + 0.035, 0.12, 0.22, 0.08)],
        PACK,
      ),
      0.1,
      0.18,
      0.08,
    ),
    solid([...boot(sole + 0.035, 0.125, 0.23, 0.085), ...boot(sole, 0.12, 0.225, 0.083)], RUBBER),
  ];
};

const upperArm = (side: number): BufferGeometry[] => [
  ...sleeve([0.02, 0, 0], [-SIZE.arm, 0, 0], [0.2, 0.15]),
  // The flag on his left arm.
  ...(side < 0
    ? [
        box([0.05, 0.01, 0.09], [-0.12, -0.103, 0], RED),
        box([0.03, 0.012, 0.04], [-0.11, -0.103, 0.02], BLUE),
      ]
    : []),
];

const forearm = (side: number): BufferGeometry[] => {
  const wrist = -SIZE.fore;
  return [
    ...sleeve([0, 0, 0], [wrist, 0, 0], [0.155, 0.125]),
    lathe(
      [
        [wrist - 0.05, 0.05],
        [wrist - 0.04, 0.062],
        [wrist + 0.09, 0.075],
        [wrist + 0.1, 0.065],
      ],
      GLOVE,
      14,
    ),
    tube('x', 0.02, 0.15, [wrist + 0.1, 0, 0], side > 0 ? BLUE : RED),
    ball([0.12, 0.07, 0.11], [wrist - 0.08, 0, 0], GLOVE),
    // Fingers with blue tips, half bent, because the glove is stiff.
    ...[-0.035, -0.012, 0.012, 0.035].flatMap((z) => [
      beam([wrist - 0.11, 0, z], [wrist - 0.165, -side * 0.02, z * 1.1], 0.027, GLOVE),
      beam(
        [wrist - 0.165, -side * 0.02, z * 1.1],
        [wrist - 0.195, -side * 0.045, z * 1.1],
        0.026,
        BLUE,
      ),
    ]),
    beam([wrist - 0.06, 0, 0.045], [wrist - 0.12, -side * 0.02, 0.085], 0.028, GLOVE),
  ];
};

/** Angles of the joints in radians: forwards for legs, arms and the trunk, and how far they bend. */
interface Pose {
  lean: number;
  /** Of the trunk, to his right. */
  twist: number;
  /** His right and his left. */
  hips: readonly [number, number];
  knees: readonly [number, number];
  shoulders: readonly [number, number];
  elbows: readonly [number, number];
  /** Of the arms, away from the body. */
  spread: number;
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const pair = (
  from: readonly [number, number],
  to: readonly [number, number],
  share: number,
): [number, number] => [mix(from[0], to[0], share), mix(from[1], to[1], share)];

const blend = (from: Pose, to: Pose, share: number): Pose => ({
  lean: mix(from.lean, to.lean, share),
  twist: mix(from.twist, to.twist, share),
  hips: pair(from.hips, to.hips, share),
  knees: pair(from.knees, to.knees, share),
  shoulders: pair(from.shoulders, to.shoulders, share),
  elbows: pair(from.elbows, to.elbows, share),
  spread: mix(from.spread, to.spread, share),
});

/** Seconds of the mission for one reach of his hands and back, which is a second or two of the story. */
const REACH = 640;

/** He bends over what he does, and reaches out with one hand and then the other. */
function working(age: number, phase: number): Pose {
  const a = (age * 2 * Math.PI) / REACH + phase;
  // Up straight now and then.
  const bent = 0.5 + 0.5 * Math.sin(0.37 * a + phase);
  const [one, other] = [Math.sin(a), Math.sin(a + 2.2)];
  return {
    lean: 0.1 + 0.28 * bent,
    twist: 0.16 * Math.sin(0.6 * a),
    hips: [0.12 + 0.2 * bent, 0.04 + 0.12 * bent],
    knees: [0.16 + 0.3 * bent, 0.1 + 0.2 * bent],
    shoulders: [0.62 + 0.36 * one, 0.62 + 0.36 * other],
    elbows: [0.75 - 0.35 * one, 0.75 - 0.35 * other],
    spread: 0.26,
  };
}

/** A long, easy stride, with the arms held out against the stiff suit. */
function striding(stride: number): Pose {
  const swing = Math.cos(stride);
  const lifted = Math.abs(Math.sin(stride));
  // The leg that comes forward bends more.
  const [one, other] = [Math.max(0, -Math.sin(stride)), Math.max(0, Math.sin(stride))];
  return {
    lean: 0.24 + 0.05 * lifted,
    twist: -0.14 * swing,
    hips: [0.18 + 0.52 * swing, 0.18 - 0.52 * swing],
    knees: [0.22 + 0.5 * one + 0.15 * lifted, 0.22 + 0.5 * other + 0.15 * lifted],
    shoulders: [0.4 - 0.4 * swing, 0.4 + 0.4 * swing],
    elbows: [0.95, 0.95],
    spread: 0.36,
  };
}

/** m between two rungs of the ladder, nine inches. */
const RUNG = 0.229;

/** Hands on the rails, and one foot after the other. */
function climbing(rung: number): Pose {
  const step = Math.cos((Math.PI * rung) / RUNG);
  return {
    lean: 0.12,
    twist: 0.06 * step,
    hips: [0.5 + 0.36 * step, 0.5 - 0.36 * step],
    knees: [0.72 + 0.5 * step, 0.72 - 0.5 * step],
    shoulders: [1.5 - 0.3 * step, 1.5 + 0.3 * step],
    elbows: [0.55, 0.55],
    spread: 0.12,
  };
}

/** @param phase so that two of them do not move alike */
export function poseOf({ stride, effort, rung }: Pace, age: number, phase: number): Pose {
  const still = working(age, phase);
  if (rung > 0) return blend(still, climbing(rung), Math.min(1, rung / 0.2));
  return blend(still, striding(stride), effort);
}

const joint = (parent: Object3D, x: number, y: number, z: number): Object3D => {
  const bone = new Object3D();
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
};

/** The pieces of one astronaut, which follow his pace next to Eagle. */
export function astronaut(walker: Walker, index: number): LoosePart[] {
  const root = new Object3D();
  root.rotation.order = 'XYZ';
  const hips = joint(root, 0, 0, 0);
  const chest = joint(hips, 0.05, 0, 0);
  const legs = ([1, -1] as const).map((side) => {
    const upper = joint(hips, 0, side * WIDE.hips, 0);
    return { upper, lower: joint(upper, -SIZE.thigh, 0, 0) };
  });
  const arms = ([1, -1] as const).map((side) => {
    const upper = joint(chest, SIZE.trunk - 0.06, side * WIDE.shoulders, -0.01);
    return { side, upper, lower: joint(upper, -SIZE.arm, 0, 0) };
  });
  let shown = NaN;
  let outside = false;
  /** Brings all joints to where they are at a time. */
  const follow = (age: number): boolean => {
    if (age === shown) return outside;
    shown = age;
    const pace = paceAt(walker, age);
    outside = pace !== null;
    if (!pace) return false;
    const pose = poseOf(pace, age, 1.9 * index);
    // The lower foot is on the ground, however far his knees are bent.
    const reach = Math.max(
      ...pose.hips.map(
        (hip, i) => SIZE.thigh * Math.cos(hip) + SIZE.shin * Math.cos(hip - pose.knees[i]),
      ),
    );
    root.position.set(...pace.place);
    // From z towards y is backwards around x.
    root.rotation.set(-pace.heading, 0, 0);
    hips.position.set(reach + SIZE.boot, 0, 0);
    chest.rotation.set(-pose.twist, -pose.lean, 0);
    legs.forEach(({ upper, lower }, i) => {
      upper.rotation.set(0, pose.hips[i], 0);
      lower.rotation.set(0, -pose.knees[i], 0);
    });
    arms.forEach(({ side, upper, lower }, i) => {
      upper.rotation.set(0, pose.shoulders[i], -side * pose.spread);
      lower.rotation.set(0, pose.elbows[i], 0);
    });
    root.updateMatrixWorld(true);
    return true;
  };
  const part = (bone: Object3D, name: string, make: () => BufferGeometry[]): LoosePart => ({
    geometry: copyOf(`astronaut ${name}`, make),
    casts: true,
    move: (mesh, age) => {
      if (!follow(age)) return false;
      bone.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      return true;
    },
  });
  return [
    part(chest, 'trunk', trunk),
    ...legs.flatMap(({ upper, lower }, i) => [
      part(upper, `thigh ${i}`, () => thigh(i ? -1 : 1)),
      part(lower, 'shin', shin),
    ]),
    ...arms.flatMap(({ side, upper, lower }) => [
      part(upper, `arm ${side}`, () => upperArm(side)),
      part(lower, `forearm ${side}`, () => forearm(side)),
    ]),
  ];
}
