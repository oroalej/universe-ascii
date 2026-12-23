import { type BufferGeometry, CylinderGeometry, Matrix4, type Mesh, Object3D } from 'three';
import { DEG } from '@/core/constants.ts';
import { LEGS } from '@/core/missions/starship.ts';
import { LEG_ANGLES } from '@/scene/moonLanderHull.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { box, copyOf, lathe, paint, SILVER, type Triple } from '@/scene/parts/craft.ts';

/**
 * The four legs of the lunar Starship, m, as in the picture that NASA and SpaceX published in November 2024: a long
 * strut from the top of a hollow in the black base down to a round pad 9 m from the axis, and two thinner struts from
 * there to the lower edge of the skirt. SpaceX tested one leg on make-believe Moon dust (spacex.com, "To the Moon and
 * beyond", 30 October 2025). How they fold is not published: here the strut slides together, and lies in its hollow.
 */

const TUBE: Triple = [0.34, 0.345, 0.38];
const LIGHT: Triple = [0.5, 0.51, 0.55];
const PAD: Triple = [0.38, 0.385, 0.42];

/** The hinge of a leg: its height, and its distance from the axis. */
const HINGE = { x: 6.55, away: 4.33 };
/** From the hinge to the ankle, with the leg folded and out, m. */
const LONG = { folded: 5.7, out: 10.35 };
/** The ankle is this far above the ground. */
const ANKLE = 0.32;
/** How far the leg swings out from the hull, degrees. */
const SWING = Math.acos((HINGE.x + LEGS.moon - ANKLE) / LONG.out) / DEG;
/** The lower struts begin at the skirt, this far to both sides of the leg. */
const FOOT = { x: 0.35, away: 4.28, side: 31 };
/** Three tubes slide into each other. Lengths of what is seen of the first two, folded and out. */
const FIRST = 5.15;
const SECOND = { folded: 5.35, out: 7.6 };

const ease = (from: number, to: number, x: number): number => {
  const s = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return s * s * (3 - 2 * s);
};

/** A tube that hangs down from 0 to -`long`. */
const hanging = (long: number, wide: number, color: Triple, sides = 10): BufferGeometry =>
  paint(new CylinderGeometry(wide / 2, wide / 2, long, sides).rotateZ(Math.PI / 2), color, [
    -long / 2,
    0,
    0,
  ]);

const collar = (x: number, wide: number): BufferGeometry =>
  paint(new CylinderGeometry(wide / 2, wide / 2, 0.22, 12).rotateZ(Math.PI / 2), LIGHT, [x, 0, 0]);

const PIECES = {
  first: () => [
    hanging(FIRST, 0.46, TUBE, 12),
    collar(-FIRST + 0.1, 0.56),
    // The hinge, with the motor that turns it, and the pointed plate that carries it.
    paint(new CylinderGeometry(0.24, 0.24, 0.9, 12), LIGHT, [0, 0, 0]),
    box([1.3, 0.12, 0.34], [-0.72, 0.29, 0], TUBE),
    box([1.3, 0.12, 0.34], [-0.72, -0.29, 0], TUBE),
    box([2.4, 0.14, 0.1], [-2.6, 0, 0.27], LIGHT),
  ],
  second: () => [hanging(3, 0.36, LIGHT).translate(-2.3, 0, 0), collar(-5.3, 0.5)],
  third: () => [hanging(3.4, 0.27, SILVER).translate(-2.3, 0, 0), collar(-5.6, 0.36)],
  /** A round dish that lies flat on the ground, with its ankle at the origin. */
  pad: () => [
    lathe(
      [
        [-ANKLE, 0],
        [-ANKLE, 0.78],
        [-ANKLE + 0.1, 0.95],
        [-ANKLE + 0.17, 0.93],
        [-ANKLE + 0.14, 0.6],
        [-0.02, 0.28],
        [0.12, 0.18],
        [0.12, 0],
      ],
      PAD,
      20,
    ),
    paint(new CylinderGeometry(0.17, 0.17, 0.5, 10), SILVER, [0, 0, 0]),
  ],
  /** From 0 to 1 along x, made as long as it has to be. */
  strut: () => [
    paint(new CylinderGeometry(0.13, 0.13, 1, 8).rotateZ(Math.PI / 2), TUBE, [0.5, 0, 0]),
  ],
} satisfies Record<string, () => BufferGeometry[]>;

type Piece = keyof typeof PIECES;
const make = (piece: Piece) => copyOf(`lunar leg ${piece}`, PIECES[piece]);

/** Joints of one leg, in a frame that is turned so that the leg points to +z. */
function joints(angle: number) {
  const turned = new Object3D();
  turned.rotation.x = angle * DEG;
  const add = (parent: Object3D): Object3D => {
    const bone = new Object3D();
    parent.add(bone);
    return bone;
  };
  const hinge = add(turned);
  hinge.position.set(HINGE.x, 0, HINGE.away);
  const [second, third, ankle] = [add(hinge), add(hinge), add(hinge)];
  const struts = [add(turned), add(turned)];
  return { turned, hinge, second, third, ankle, struts };
}
type Joints = ReturnType<typeof joints>;

/** Brings one leg to where it is, from 0 folded away to 1 out. */
function unfold({ turned, hinge, second, third, ankle, struts }: Joints, out: number): void {
  const swing = SWING * ease(0, 0.62, out) * DEG;
  const [slides, reaches] = [ease(0.35, 0.85, out), ease(0.5, 1, out)];
  hinge.rotation.y = swing;
  second.position.x = -(SECOND.out - SECOND.folded) * slides;
  const long = LONG.folded + (LONG.out - LONG.folded) * (0.45 * slides + 0.55 * reaches);
  third.position.x = LONG.folded - long;
  ankle.position.x = -long;
  // Flat on the hull at first, and level at the end.
  const level = ease(0.2, 0.8, out);
  ankle.rotation.y = (Math.PI / 2) * (1 - level) - swing * level;
  const knee = SECOND.folded + (SECOND.out - SECOND.folded) * slides - 0.05;
  const [x, z] = [HINGE.x - knee * Math.cos(swing), HINGE.away + knee * Math.sin(swing)];
  struts.forEach((strut, i) => {
    const side = (i ? -1 : 1) * FOOT.side * DEG;
    const from = [FOOT.x, FOOT.away * Math.sin(side), FOOT.away * Math.cos(side)];
    const way = [x - from[0], -from[1], z - from[2]];
    const far = Math.hypot(...way);
    strut.position.set(from[0], from[1], from[2]);
    strut.rotation.set(0, -Math.asin(way[2] / far), Math.atan2(way[1], way[0]), 'ZYX');
    strut.scale.set(far, 1, 1);
  });
  turned.updateMatrixWorld(true);
}

const bonesOf = (leg: Joints): (readonly [Piece, Object3D])[] => [
  ['first', leg.hinge],
  ['second', leg.second],
  ['third', leg.third],
  ['pad', leg.ankle],
  ...leg.struts.map((strut) => ['strut', strut] as const),
];

/** All four legs as they stay. */
export function legParts(state: 'folded' | 'out'): BufferGeometry[] {
  return LEG_ANGLES.flatMap((angle) => {
    const leg = joints(angle);
    unfold(leg, state === 'out' ? 1 : 0);
    return bonesOf(leg).map(([piece, bone]) => {
      const matrix = new Matrix4().copy(bone.matrixWorld);
      return make(piece).applyMatrix4(matrix);
    });
  });
}

/** Legs that fold out between two moments, one pair a little after the other. */
export function unfoldingLegs(from: number, to: number): LoosePart[] {
  return LEG_ANGLES.flatMap((angle, i) => {
    const leg = joints(angle);
    const late = 0.12 * (i % 2);
    let shown = NaN;
    return bonesOf(leg).map(([piece, bone]) => ({
      geometry: make(piece),
      casts: true,
      move: (mesh: Mesh, seconds: number) => {
        if (seconds !== shown) {
          shown = seconds;
          const share = (seconds - from) / (to - from);
          unfold(leg, Math.min(1, Math.max(0, (share - late) / 0.88)));
        }
        bone.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
        return true;
      },
    }));
  });
}
