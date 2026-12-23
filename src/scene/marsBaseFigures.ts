import {
  type BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import {
  ease,
  following,
  type Going,
  type Leg,
  type Move,
  type Piece,
  route,
} from '@/scene/marsBasePieces.ts';
import { along, box, copyOf, lathe, paint, solid, type Triple } from '@/scene/parts/craft.ts';

/**
 * Robots and people of the Mars base, in m: x up, y to the right, and they face +z. They are built in pieces that turn
 * in the hips, knees, shoulders and elbows, each with its joint at the origin and hanging down from there.
 *
 * The robots are drawn after pictures of Tesla's Optimus, 1.73 m tall: white shells over black joints, and a black face
 * without features. SpaceX wants to send them first: E. Musk, "The Road to Making Life Multiplanetary", 29 May 2025.
 * The suits are drawn after the one that SpaceX made for walks in space (Polaris Dawn, 2024): white, with grey joints
 * and boots, and a helmet with a dark visor of a copper colour. What they do is made up.
 */

const SHELL: Triple = [0.8, 0.8, 0.83];
const JOINT: Triple = [0.05, 0.05, 0.06];
const FACE: Triple = [0.02, 0.02, 0.03];
const SUIT: Triple = [0.93, 0.93, 0.94];
const SEAM: Triple = [0.34, 0.35, 0.38];
const PACK: Triple = [0.72, 0.73, 0.76];
const VISOR: Triple = [0.62, 0.3, 0.1];
const BOOT: Triple = [0.3, 0.27, 0.26];
const DUSTY_BOOT: Triple = [0.46, 0.25, 0.15];
const LAMP: Triple = [4, 4.4, 5];

interface Size {
  thigh: number;
  shin: number;
  /** From the ankle to the ground. */
  boot: number;
  trunk: number;
  arm: number;
  fore: number;
  /** Half the width at the hips and at the shoulders. */
  hips: number;
  shoulders: number;
}

const ROBOT: Size = {
  ...{ thigh: 0.42, shin: 0.42, boot: 0.08, trunk: 0.52, arm: 0.29, fore: 0.27 },
  ...{ hips: 0.1, shoulders: 0.23 },
};
const PERSON: Size = {
  ...{ thigh: 0.42, shin: 0.41, boot: 0.12, trunk: 0.5, arm: 0.3, fore: 0.27 },
  ...{ hips: 0.12, shoulders: 0.27 },
};

/** Part of an arm or a leg, thicker at one end. */
function limb(from: Triple, to: Triple, wide: readonly [number, number], color: Triple, sides = 7) {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const bar = new CylinderGeometry(wide[1] / 2, wide[0] / 2, long, sides).rotateZ(-Math.PI / 2);
  return paint(along(bar, from, to), color, [0, 0, 0]);
}

/** A round thing on x, by its radius at some heights. */
const round = (profile: readonly (readonly [number, number])[], color: Triple, at: Triple) =>
  lathe(profile, color, 8).translate(...at);

/** A block whose upper end has another size than its lower one. */
const block = (
  [low, high]: readonly [number, number],
  [wide, deep]: readonly [number, number],
  [wideUp, deepUp]: readonly [number, number],
  color: Triple,
  z = 0,
): BufferGeometry =>
  solid(
    [
      ...[-1, 1].flatMap((a) =>
        [-1, 1].map((b): Triple => [low, (a * wide) / 2, z + (b * deep) / 2]),
      ),
      ...[-1, 1].flatMap((a) =>
        [-1, 1].map((b): Triple => [high, (a * wideUp) / 2, z + (b * deepUp) / 2]),
      ),
    ],
    color,
  );

type Make = Readonly<Record<'trunk' | 'thigh' | 'shin' | 'arm' | 'fore', () => BufferGeometry[]>>;

const ROBOT_PARTS: Make = {
  trunk: () => [
    block([-0.08, 0.08], [0.24, 0.16], [0.26, 0.17], SHELL),
    limb([0.08, 0, 0], [0.24, 0, 0], [0.17, 0.2], JOINT),
    block([0.2, 0.36], [0.24, 0.15], [0.36, 0.22], SHELL),
    block([0.36, 0.52], [0.36, 0.22], [0.27, 0.16], SHELL),
    box([0.1, 0.12, 0.02], [0.36, 0, 0.115], JOINT),
    limb([0.5, 0, 0], [0.6, 0, 0], [0.09, 0.09], JOINT),
    round(
      [
        [0.57, 0.02],
        [0.6, 0.07],
        [0.7, 0.092],
        [0.79, 0.07],
        [0.82, 0],
      ],
      SHELL,
      [0, 0, -0.01],
    ),
    solid(
      [
        [0.6, -0.05, 0.05],
        [0.6, 0.05, 0.05],
        [0.78, -0.055, 0.055],
        [0.78, 0.055, 0.055],
        [0.69, -0.075, 0.05],
        [0.69, 0.075, 0.05],
        [0.63, 0, 0.1],
        [0.76, 0, 0.095],
      ],
      FACE,
    ),
  ],
  thigh: () => [
    limb([0.03, 0, 0], [-0.06, 0, 0], [0.13, 0.13], JOINT),
    limb([-0.05, 0, 0.005], [-0.36, 0, 0.005], [0.155, 0.115], SHELL),
    limb([-0.35, 0, 0], [-0.44, 0, 0], [0.1, 0.1], JOINT),
  ],
  shin: () => [
    limb([-0.04, 0, -0.01], [-0.37, 0, 0], [0.12, 0.08], SHELL),
    limb([-0.36, 0, 0], [-0.44, 0, 0], [0.07, 0.07], JOINT),
    block([-0.5, -0.43], [0.1, 0.27], [0.07, 0.12], JOINT, 0.04),
  ],
  arm: () => [
    limb([0.06, 0, 0], [-0.08, 0, 0], [0.12, 0.13], SHELL),
    limb([-0.08, 0, 0], [-0.24, 0, 0], [0.1, 0.085], SHELL),
    limb([-0.23, 0, 0], [-0.31, 0, 0], [0.075, 0.075], JOINT),
  ],
  fore: () => [
    limb([-0.03, 0, 0], [-0.23, 0, 0], [0.09, 0.065], SHELL),
    block([-0.37, -0.23], [0.03, 0.06], [0.05, 0.08], JOINT),
  ],
};

const PERSON_PARTS: Make = {
  trunk: () => [
    round(
      [
        [-0.13, 0.1],
        [-0.02, 0.185],
        [0.12, 0.17],
        [0.36, 0.215],
        [0.5, 0.17],
        [0.56, 0.12],
      ],
      SUIT,
      [0, 0, 0],
    ).scale(1, 1.1, 0.85),
    round(
      [
        [0.1, 0.185],
        [0.14, 0.185],
      ],
      SEAM,
      [0, 0, 0],
    ).scale(1, 1.1, 0.87),
    block([0.02, 0.62], [0.36, 0.2], [0.34, 0.16], PACK, -0.25),
    box([0.05, 0.2, 0.02], [0.5, 0, -0.35], SEAM),
    box([0.14, 0.22, 0.08], [0.3, 0, 0.2], SEAM),
    // Helmet: a white shell, with the visor all over its front, and a lamp on each side.
    round(
      [
        [0.53, 0.13],
        [0.6, 0.165],
        [0.72, 0.17],
        [0.82, 0.12],
        [0.86, 0],
      ],
      SUIT,
      [0, 0, -0.01],
    ),
    solid(
      [
        [0.59, -0.09, 0.1],
        [0.59, 0.09, 0.1],
        [0.69, -0.14, 0.07],
        [0.69, 0.14, 0.07],
        [0.79, -0.09, 0.1],
        [0.79, 0.09, 0.1],
        [0.63, -0.05, 0.185],
        [0.63, 0.05, 0.185],
        [0.74, -0.05, 0.18],
        [0.74, 0.05, 0.18],
      ],
      VISOR,
    ),
    box([0.03, 0.03, 0.04], [0.79, 0.15, 0.06], LAMP),
    box([0.03, 0.03, 0.04], [0.79, -0.15, 0.06], LAMP),
  ],
  thigh: () => [
    limb([0.05, 0, 0], [-0.36, 0, 0], [0.21, 0.165], SUIT, 8),
    limb([-0.35, 0, 0], [-0.46, 0, 0], [0.16, 0.16], SEAM, 8),
  ],
  shin: () => [
    limb([-0.03, 0, 0], [-0.33, 0, 0], [0.165, 0.145], SUIT, 8),
    limb([-0.31, 0, 0], [-0.43, 0, 0], [0.155, 0.15], BOOT, 8),
    block([-0.53, -0.4], [0.14, 0.33], [0.12, 0.16], DUSTY_BOOT, 0.05),
  ],
  arm: () => [
    limb([0.06, 0, 0], [-0.24, 0, 0], [0.18, 0.135], SUIT, 8),
    limb([-0.23, 0, 0], [-0.34, 0, 0], [0.135, 0.13], SEAM, 8),
  ],
  fore: () => [
    limb([-0.03, 0, 0], [-0.23, 0, 0], [0.135, 0.11], SUIT, 8),
    block([-0.38, -0.22], [0.06, 0.09], [0.09, 0.11], SEAM),
  ],
};

/** Angles of the joints in radians: forwards for the trunk, the legs and the arms, and how far they bend. */
interface Pose {
  lean: number;
  twist: number;
  hips: [number, number];
  knees: [number, number];
  shoulders: [number, number];
  elbows: [number, number];
  spread: number;
}

/** What somebody does when he does not walk. */
type Task = 'works' | 'stands' | 'kneels';

/** Seconds of the story for one reach of the hands and back: two and a half seconds of the film. */
const REACH = 50;
/** m of one stride, with both legs. */
const STRIDE = { robot: 1.4, person: 1.5 };

function still(task: Task, seconds: number, phase: number): Pose {
  const a = (seconds * 2 * Math.PI) / REACH + phase;
  const [one, other] = [Math.sin(a), Math.sin(a + 2.3)];
  const slow = Math.sin(0.31 * a + phase);
  if (task === 'stands') {
    return {
      ...{ lean: 0.03 + 0.03 * slow, twist: 0.3 * slow, spread: 0.12 },
      ...{ hips: [0.04, 0.02], knees: [0.08, 0.05] },
      ...{ shoulders: [0.15 + 0.06 * one, 0.1], elbows: [0.3 + 0.1 * one, 0.25] },
    };
  }
  const bent = task === 'kneels' ? 1 : 0.5 + 0.5 * slow;
  return {
    ...{ lean: 0.12 + 0.34 * bent, twist: 0.2 * Math.sin(0.6 * a), spread: 0.2 },
    hips: task === 'kneels' ? [1.35, 0.35] : [0.15 + 0.25 * bent, 0.05 + 0.1 * bent],
    knees: task === 'kneels' ? [1.45, 1.75] : [0.25 + 0.3 * bent, 0.15 + 0.2 * bent],
    shoulders: [0.75 + 0.4 * one, 0.75 + 0.4 * other],
    elbows: [0.8 - 0.4 * one, 0.8 - 0.4 * other],
  };
}

function walking(gone: number, stride: number): Pose {
  const a = (gone / stride) * 2 * Math.PI;
  const swing = Math.sin(a);
  // The leg that comes forward bends more.
  const [one, other] = [Math.max(0, Math.cos(a)), Math.max(0, -Math.cos(a))];
  return {
    ...{ lean: 0.09, twist: -0.12 * swing, spread: 0.12 },
    hips: [0.1 + 0.45 * swing, 0.1 - 0.45 * swing],
    knees: [0.15 + 0.75 * one, 0.15 + 0.75 * other],
    shoulders: [-0.38 * swing, 0.38 * swing],
    elbows: [0.45, 0.45],
  };
}

const between = (from: number, to: number, share: number) => from + (to - from) * share;
const pair = (from: [number, number], to: [number, number], share: number): [number, number] => [
  between(from[0], to[0], share),
  between(from[1], to[1], share),
];
const blend = (from: Pose, to: Pose, share: number): Pose => ({
  lean: between(from.lean, to.lean, share),
  twist: between(from.twist, to.twist, share),
  spread: between(from.spread, to.spread, share),
  hips: pair(from.hips, to.hips, share),
  knees: pair(from.knees, to.knees, share),
  shoulders: pair(from.shoulders, to.shoulders, share),
  elbows: pair(from.elbows, to.elbows, share),
});

const joint = (parent: Object3D, x: number, y: number, z: number): Object3D => {
  const bone = new Object3D();
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
};

/** Seconds of the story for getting off something. */
const STEPS_OFF = 26;
const [onIt, offIt, onItTurn, offItTurn, size1] = [
  ...[new Vector3(), new Vector3()],
  ...[new Quaternion(), new Quaternion()],
  new Vector3(),
] as const;
const ride = new Matrix4();

/** From a place on something that drives to the own place on the ground. False: that is not there yet. */
function stepOff(
  place: Matrix4,
  { carrier, at }: NonNullable<Someone['comesOn']>,
  seconds: number,
  share: number,
): boolean {
  if (share === 1) return true;
  if (!carrier(ride, seconds)) return false;
  place.decompose(offIt, offItTurn, size1);
  ride.multiply(new Matrix4().makeTranslation(...at)).decompose(onIt, onItTurn, size1);
  // First to the side, and then down.
  const high = onIt.x + (offIt.x - onIt.x) * share ** 3;
  onIt.lerp(offIt, share).setX(high);
  place.compose(onIt, onItTurn.slerp(offItTurn, share), size1);
  return true;
}

export interface Someone {
  kind: 'robot' | 'person';
  /** Where he goes, and when. Before the first leg he is not there, unless he comes on something that drives. */
  legs: readonly Leg[];
  /** Seconds from which he is there. */
  from: number;
  until?: number;
  task?: Task;
  /** Until his first leg begins he stands on this, so far above its ground. */
  comesOn?: { carrier: Move; at: Triple };
}

/** The pieces of somebody. All of them follow one skeleton, which is brought up to date once for each moment. */
export function someone({ kind, legs, from, until, task, comesOn }: Someone, index: number) {
  const robot = kind === 'robot';
  const size = robot ? ROBOT : PERSON;
  const makes = robot ? ROBOT_PARTS : PERSON_PARTS;
  const way = route(legs);
  const own = following(way, from);
  const root = new Object3D();
  root.matrixAutoUpdate = false;
  const hips = joint(root, 0, 0, 0);
  const chest = joint(hips, 0.04, 0, 0);
  const limbs = ([1, -1] as const).map((side) => {
    const thigh = joint(hips, 0, side * size.hips, 0);
    const arm = joint(chest, size.trunk - 0.08, side * size.shoulders, 0);
    return {
      ...{ side, thigh, arm },
      shin: joint(thigh, -size.thigh, 0, 0),
      fore: joint(arm, -size.arm, 0, 0),
    };
  });
  const leaves = legs[0].from;
  let shown = NaN;
  let there = false;

  const pose = (going: Going, seconds: number): Pose => {
    const stays = still(task ?? 'works', seconds, 1.9 * index);
    // Up to a slow walk they still move their hands.
    const goes = Math.min(1, going.pace / 0.03);
    return goes === 0
      ? stays
      : blend(stays, walking(going.gone, STRIDE[kind]), goes * goes * (3 - 2 * goes));
  };

  const follow = (seconds: number): boolean => {
    if (seconds === shown) return there;
    shown = seconds;
    there = seconds >= from && seconds < (until ?? Infinity);
    if (!there) return false;
    own(root.matrix, seconds);
    const off = comesOn ? ease(seconds, leaves, leaves + STEPS_OFF) : 1;
    if (comesOn) there = stepOff(root.matrix, comesOn, seconds, off);
    if (!there) return false;
    const { lean, twist, spread, ...bends } = blend(
      still('stands', seconds, index),
      pose(way(seconds), seconds),
      off,
    );
    // The lower foot is on the ground, however far the knees are bent.
    const reach = Math.max(
      ...bends.hips.map(
        (hip, i) => size.thigh * Math.cos(hip) + size.shin * Math.cos(hip - bends.knees[i]),
      ),
    );
    hips.position.set(reach + size.boot, 0, 0);
    chest.rotation.set(-twist, -lean, 0);
    limbs.forEach(({ side, thigh, shin, arm, fore }, i) => {
      thigh.rotation.set(0, bends.hips[i], 0);
      shin.rotation.set(0, -bends.knees[i], 0);
      arm.rotation.set(0, bends.shoulders[i], -side * spread);
      fore.rotation.set(0, bends.elbows[i], 0);
    });
    root.updateMatrixWorld(true);
    return there;
  };
  const piece = (bone: Object3D, name: keyof Make): Piece => ({
    parts: [copyOf(`mars ${kind} ${name}`, makes[name])],
    move: (place, seconds) => {
      if (!follow(seconds)) return false;
      place.copy(bone.matrixWorld);
      return true;
    },
  });
  return [
    piece(chest, 'trunk'),
    ...limbs.flatMap(({ thigh, shin, arm, fore }) => [
      ...[piece(thigh, 'thigh'), piece(shin, 'shin')],
      ...[piece(arm, 'arm'), piece(fore, 'fore')],
    ]),
  ];
}
