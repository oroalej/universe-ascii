import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEG } from '@/core/constants.ts';
import { addScaled, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { loft, type LoftOptions, type Ring } from '@/scene/parts/loft.ts';

/**
 * Somebody in the spacesuit of the space station, NASA's Extravehicular Mobility Unit, about 1.8 m tall. Metres, with z
 * from the feet to the head, the face towards -y, and the left hand towards +x.
 *
 * The parts and where they sit follow NASA's description of the suit; its backpack measures 80 by 58.4 by 17.5 cm. The
 * limbs hang as people without weight let them: arms raised in front, knees bent, toes down.
 */

type Triple = readonly [number, number, number];
/** By the `u` and `v` of a loft. */
type Paint = Triple | ((u: number, v: number) => Triple);

/** What a surface is made of, for the shader. */
export const MADE_OF = { plain: 0, cloth: 1, hard: 2, visor: 3, lamp: 4 } as const;
type Stuff = keyof typeof MADE_OF;

const WHITE: Triple = [0.94, 0.94, 0.95];
const PACK: Triple = [0.84, 0.85, 0.88];
const METAL: Triple = [0.5, 0.54, 0.6];
const DARK: Triple = [0.07, 0.08, 0.1];
const RED: Triple = [1.05, 0.13, 0.06];
const GOLD: Triple = [1.3, 0.8, 0.24];
const GLOVE: Triple = [0.62, 0.7, 0.82];
const BOOT: Triple = [0.5, 0.55, 0.64];
const RUBBER: Triple = [0.3, 0.36, 0.45];
const SOLE: Triple = [0.24, 0.26, 0.3];
const HOSE: Triple = [0.42, 0.5, 0.62];
const GLOW: Triple = [2.2, 2.3, 2.5];
const SCREEN: Triple = [0.25, 1.2, 0.6];

interface Ball {
  at: Vec3;
  size: number;
}

/** Where the light that the drawing assumes comes from: a lamp in front, up and to the right of whoever falls. */
export const KEY_LIGHT: Vec3 = normalize([0, 0, 0], [-0.62, -0.62, 0.5]);

interface Dressed {
  body: BufferGeometry;
  helmet: BufferGeometry;
  /** Middle and radius of balls that fill the suit. */
  balls: Float32Array;
}

/** All parts of the suit, and the balls that stand for them when the shadows are worked out. */
class Suit {
  private readonly parts: BufferGeometry[] = [];
  private readonly helmet: BufferGeometry[] = [];
  private readonly balls: Ball[] = [];
  private onHead = false;

  add(geometry: BufferGeometry, paint: Paint, stuff: Stuff): void {
    const count = geometry.getAttribute('position').count;
    const uv = geometry.getAttribute('uv');
    const colors = Array.from({ length: count }, (_, i) =>
      typeof paint === 'function' ? paint(uv.getX(i), uv.getY(i)) : paint,
    );
    geometry.setAttribute('aColor', new Float32BufferAttribute(colors.flat(), 3));
    geometry.setAttribute(
      'aStuff',
      new Float32BufferAttribute(new Array<number>(count).fill(MADE_OF[stuff]), 1),
    );
    geometry.deleteAttribute('uv');
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    (this.onHead ? this.helmet : this.parts).push(geometry);
  }

  /** A limb or anything else that is round. */
  limb(rings: readonly Ring[], paint: Paint, stuff: Stuff = 'cloth', options?: LoftOptions): void {
    this.add(loft(rings, options), paint, stuff);
    for (const { at, wide, deep = wide } of rings)
      this.balls.push({ at: [...at], size: Math.min(wide, deep) });
  }

  /** A box with round edges, turned around the axis to the side. */
  box(
    size: Triple,
    at: Triple,
    paint: Triple,
    stuff: Stuff = 'hard',
    round = 0.015,
    turn = 0,
  ): void {
    const [x, y, z] = size;
    const edge = Math.min(round, x / 2.01, y / 2.01, z / 2.01);
    this.add(new RoundedBoxGeometry(x, y, z, 2, edge).rotateX(turn).translate(...at), paint, stuff);
  }

  /** A round plate or a knob that looks forwards. */
  knob(radius: number, thick: number, at: Triple, paint: Triple, stuff: Stuff = 'hard'): void {
    this.add(new CylinderGeometry(radius, radius, thick, 16).translate(...at), paint, stuff);
  }

  /** A ring of metal between two parts, around the direction of the limb there. */
  joint(at: Triple, towards: Triple, radius: number, thick: number, paint: Triple = METAL): void {
    const [x, y, z] = normalize([0, 0, 0], towards);
    const ring = new TorusGeometry(radius, thick, 8, 28)
      .rotateX(Math.acos(z))
      .rotateZ(Math.atan2(y, x) + Math.PI / 2);
    this.add(ring.translate(...at), paint, 'hard');
  }

  /** Fills a box with balls, for its shadow. */
  shade(size: Triple, at: Triple, ball: number): void {
    const steps = size.map((side) => Math.max(1, Math.round(side / (1.5 * ball))));
    const place = (axis: number, i: number) =>
      at[axis] + ((i + 0.5) / steps[axis] - 0.5) * Math.max(0, size[axis] - ball * 0.4);
    for (let i = 0; i < steps[0]; i++)
      for (let j = 0; j < steps[1]; j++)
        for (let k = 0; k < steps[2]; k++)
          this.balls.push({ at: [place(0, i), place(1, j), place(2, k)], size: ball });
  }

  /** What follows is left out when you look out of the helmet. */
  putOnHelmet(): void {
    this.onHead = true;
  }

  finish(): Dressed {
    const [body, helmet] = [this.parts, this.helmet].map((parts) => mergeGeometries(parts));
    return {
      body,
      helmet,
      balls: Float32Array.from(this.balls.flatMap(({ at, size }) => [...at, size])),
    };
  }
}

const mirrored = ([x, y, z]: Triple, side: number): Vec3 => [side * x, y, z];
const step = (from: Readonly<Vec3>, towards: Readonly<Vec3>, far: number): Vec3 =>
  addScaled([0, 0, 0], from, towards, far);

function addTorso(suit: Suit): void {
  // Down from the neck: a hard shell of fibreglass under cloth, the ring at the waist, and the seat.
  suit.limb(
    [
      { at: [0, 0.01, 0.61], wide: 0.13, deep: 0.13 },
      { at: [0, 0.01, 0.575], wide: 0.2, deep: 0.155 },
      { at: [0, 0.01, 0.5], wide: 0.245, deep: 0.175 },
      { at: [0, 0.01, 0.38], wide: 0.24, deep: 0.185 },
      { at: [0, 0.01, 0.24], wide: 0.22, deep: 0.175 },
      { at: [0, 0.01, 0.13], wide: 0.2, deep: 0.165, folds: 0.03 },
      { at: [0, 0.01, 0.04], wide: 0.205, deep: 0.17, folds: 0.05 },
      { at: [0, 0.005, -0.07], wide: 0.21, deep: 0.17, folds: 0.03 },
      { at: [0, 0, -0.15], wide: 0.18, deep: 0.145 },
      { at: [0, 0, -0.2], wide: 0.09, deep: 0.09 },
    ],
    WHITE,
    'cloth',
    { around: 40, between: 7 },
  );
  suit.joint([0, 0.01, 0.6], [0, 0, 1], 0.15, 0.017);
  suit.add(
    new TorusGeometry(0.2, 0.014, 8, 40).scale(1.03, 0.86, 1).translate(0, 0.01, 0.105),
    METAL,
    'hard',
  );
  // Rings to clip a tether to.
  for (const side of [1, -1]) {
    suit.joint([side * 0.15, -0.14, 0.055], [side, -0.6, 0], 0.024, 0.006);
  }
}

/** The controls on the chest, the bar for tools below, and the hose to the backpack. */
function addChest(suit: Suit): void {
  suit.box([0.33, 0.12, 0.17], [0, -0.215, 0.37], WHITE, 'cloth', 0.02, -0.12);
  suit.box([0.29, 0.1, 0.06], [0, -0.21, 0.475], PACK, 'hard', 0.015, 0.45);
  suit.box([0.1, 0.012, 0.03], [-0.02, -0.262, 0.487], SCREEN, 'lamp', 0.004, 0.45);
  for (const x of [-0.115, 0.075, 0.115]) suit.knob(0.013, 0.03, [x, -0.262, 0.482], DARK);
  // On its front: a gauge, a selector, and a plate with writing.
  suit.knob(0.036, 0.022, [0.1, -0.28, 0.38], METAL);
  suit.knob(0.028, 0.028, [0.1, -0.28, 0.38], DARK);
  suit.knob(0.026, 0.045, [-0.1, -0.28, 0.35], RED);
  suit.box([0.09, 0.014, 0.07], [0, -0.28, 0.36], DARK, 'hard', 0.004, -0.12);
  suit.shade([0.32, 0.12, 0.2], [0, -0.21, 0.4], 0.05);
  suit.box([0.4, 0.03, 0.035], [0, -0.225, 0.225], METAL, 'hard', 0.01);
  for (const side of [1, -1]) {
    suit.box([0.02, 0.09, 0.03], [side * 0.17, -0.18, 0.225], METAL, 'hard', 0.006);
  }
  suit.box([0.05, 0.035, 0.12], [0.15, -0.24, 0.17], DARK, 'hard', 0.01);
  suit.box([0.035, 0.03, 0.09], [-0.12, -0.24, 0.18], RED, 'hard', 0.01);
  suit.limb(
    [
      { at: [0.12, -0.22, 0.31], wide: 0.02 },
      { at: [0.22, -0.23, 0.26], wide: 0.02 },
      { at: [0.285, -0.12, 0.23], wide: 0.02 },
      { at: [0.29, 0.06, 0.24], wide: 0.02 },
      { at: [0.24, 0.2, 0.26], wide: 0.02 },
    ],
    HOSE,
    'hard',
    { side: [0, 0, 1], around: 12, between: 6 },
  );
}

/** The backpack that keeps you alive, and below it the small one with jets to fly home. */
function addBackpack(suit: Suit): void {
  const main: Triple = [0.584, 0.175, 0.8];
  const [y, z] = [0.29, 0.33];
  suit.box(main, [0, y, z], PACK, 'cloth', 0.045);
  suit.shade(main, [0, y, z], 0.1);
  // Down the back of the shell, so that nothing shows between the two.
  suit.box([0.42, 0.12, 0.5], [0, 0.18, 0.36], PACK, 'cloth', 0.03);
  for (const at of [0.62, 0.08]) suit.box([0.592, 0.183, 0.03], [0, y, at], RED, 'cloth', 0.04);
  suit.box([0.46, 0.03, 0.4], [0, y + 0.092, 0.35], WHITE, 'cloth', 0.02);
  suit.box([0.62, 0.23, 0.17], [0, y + 0.02, -0.12], WHITE, 'cloth', 0.035);
  suit.shade([0.62, 0.23, 0.17], [0, y + 0.02, -0.12], 0.08);
  for (const side of [1, -1]) {
    suit.box([0.055, 0.15, 0.72], [side * 0.315, y + 0.03, 0.28], WHITE, 'cloth', 0.02);
    for (const at of [0.6, -0.04]) {
      suit.box([0.02, 0.05, 0.05], [side * 0.347, y + 0.03, at], DARK, 'hard', 0.006);
    }
  }
  suit.limb(
    [
      { at: [-0.2, y, 0.72], wide: 0.006 },
      { at: [-0.2, y, 0.88], wide: 0.005 },
    ],
    DARK,
    'hard',
    { around: 8, between: 1 },
  );
}

/** A glove: a cuff, the palm, four fingers and a thumb, a little closed. `inwards` is where the palm looks. */
function addGlove(suit: Suit, wrist: Vec3, along: Vec3, inwards: Vec3, thumbwards: Vec3): void {
  const at = (far: number, aside: number, deep: number): Vec3 =>
    step(step(step(wrist, along, far), thumbwards, aside), inwards, deep);
  const options: LoftOptions = { side: thumbwards, around: 14, between: 5 };
  suit.joint(wrist, along, 0.058, 0.011);
  suit.limb(
    [
      { at: at(-0.01, 0, 0), wide: 0.052 },
      { at: at(0.035, 0, 0), wide: 0.05, deep: 0.042, folds: 0.1 },
      { at: at(0.075, 0, 0), wide: 0.055, deep: 0.034 },
      { at: at(0.12, 0, 0.004), wide: 0.056, deep: 0.03 },
      { at: at(0.15, 0, 0.008), wide: 0.05, deep: 0.022 },
    ],
    GLOVE,
    'cloth',
    { ...options, around: 20, foldEvery: 0.018 },
  );
  const tipped: Paint = (u) => (u > 2.1 ? RUBBER : GLOVE);
  for (const [i, long] of [0.9, 1, 0.95, 0.78].entries()) {
    const aside = 0.04 - 0.0265 * i;
    const curl = 0.8 + 0.14 * i;
    suit.limb(
      [
        { at: at(0.135, aside, 0.006), wide: 0.0145 },
        { at: at(0.135 + 0.04 * long, aside * 1.08, 0.006 + 0.008 * curl), wide: 0.0145 },
        { at: at(0.135 + 0.07 * long, aside * 1.1, 0.006 + 0.03 * curl), wide: 0.0135 },
        { at: at(0.135 + 0.082 * long, aside * 1.1, 0.006 + 0.056 * curl), wide: 0.0105 },
      ],
      tipped,
      'cloth',
      { ...options, around: 10, between: 4 },
    );
  }
  suit.limb(
    [
      { at: at(0.05, 0.035, 0.008), wide: 0.018 },
      { at: at(0.085, 0.075, 0.02), wide: 0.0175 },
      { at: at(0.12, 0.09, 0.036), wide: 0.0155 },
      { at: at(0.14, 0.088, 0.05), wide: 0.011 },
    ],
    tipped,
    'cloth',
    { ...options, side: along, around: 10, between: 4 },
  );
}

const towards = (from: Readonly<Vec3>, to: Readonly<Vec3>): Vec3 =>
  normalize([0, 0, 0], sub([0, 0, 0], to, from));

function addArm(suit: Suit, side: 1 | -1, elbowAt: Triple, wristAt: Triple): void {
  const shoulder = mirrored([0.225, 0.01, 0.455], side);
  const elbow = mirrored(elbowAt, side);
  const wrist = mirrored(wristAt, side);
  const upper = towards(shoulder, elbow);
  const lower = towards(elbow, wrist);
  const [arm, forearm] = [
    length(sub([0, 0, 0], elbow, shoulder)),
    length(sub([0, 0, 0], wrist, elbow)),
  ];
  // Around the elbow the way bends smoothly, so it cuts the corner a little.
  const bend = step(step(elbow, upper, -0.02), lower, 0.02);
  suit.limb(
    [
      { at: step(shoulder, [side, 0, 0], -0.06), wide: 0.08 },
      { at: step(shoulder, [side, 0, 0], 0.03), wide: 0.112, deep: 0.115, folds: 0.03 },
      { at: step(shoulder, upper, 0.4 * arm), wide: 0.095, folds: 0.04 },
      { at: step(shoulder, upper, 0.7 * arm), wide: 0.082, folds: 0.03 },
      { at: bend, wide: 0.08, folds: 0.13 },
      { at: step(elbow, lower, 0.3 * forearm), wide: 0.077, folds: 0.08 },
      { at: step(elbow, lower, 0.65 * forearm), wide: 0.069 },
      { at: step(wrist, lower, -0.012), wide: 0.056 },
    ],
    (u) => (u > 2.35 && u < 2.8 ? RED : WHITE),
    'cloth',
    { side: [0, 1, 0], around: 26, between: 9 },
  );
  suit.joint(step(shoulder, upper, 0.46 * arm), upper, 0.091, 0.009);
  // The palms look at each other and a little down, with the thumbs on top.
  const out = dot(lower, [0, 0, 1]);
  const thumbwards = normalize([0, 0, 0], addScaled([0, 0, 0], [0, 0, 1], lower, -out));
  const inwards: Vec3 = [
    side * (lower[1] * thumbwards[2] - lower[2] * thumbwards[1]),
    side * (lower[2] * thumbwards[0] - lower[0] * thumbwards[2]),
    side * (lower[0] * thumbwards[1] - lower[1] * thumbwards[0]),
  ];
  addGlove(suit, wrist, lower, inwards, thumbwards);
}

function addLeg(suit: Suit, side: 1 | -1, kneeAt: Triple, ankleAt: Triple): void {
  const hip = mirrored([0.1, 0, -0.1], side);
  const knee = mirrored(kneeAt, side);
  const ankle = mirrored(ankleAt, side);
  const upper = towards(hip, knee);
  const lower = towards(knee, ankle);
  const [thigh, shin] = [length(sub([0, 0, 0], knee, hip)), length(sub([0, 0, 0], ankle, knee))];
  suit.limb(
    [
      { at: step(hip, upper, -0.04), wide: 0.09, deep: 0.1 },
      { at: step(hip, upper, 0.08), wide: 0.118, deep: 0.125, folds: 0.05 },
      { at: step(hip, upper, 0.5 * thigh), wide: 0.108, deep: 0.112, folds: 0.03 },
      { at: step(hip, upper, 0.78 * thigh), wide: 0.098, deep: 0.1, folds: 0.05 },
      { at: step(step(knee, upper, -0.02), lower, 0.02), wide: 0.094, deep: 0.098, folds: 0.13 },
      { at: step(knee, lower, 0.28 * shin), wide: 0.092, deep: 0.095, folds: 0.07 },
      { at: step(knee, lower, 0.6 * shin), wide: 0.09, deep: 0.094 },
      { at: step(knee, lower, 0.88 * shin), wide: 0.08, deep: 0.086, folds: 0.09 },
      { at: step(ankle, lower, 0.03), wide: 0.07, deep: 0.08 },
    ],
    (u) => (u > 2.05 && u < 2.5 ? RED : WHITE),
    'cloth',
    { around: 28, between: 9 },
  );
  // The foot, with its toes down as without weight.
  const down = 14 * DEG;
  const foot = (far: number, up: number, aside = 0): Vec3 => {
    // A thick boot, a good deal longer than the foot in it.
    const forward = 1.22 * far;
    return [
      ankle[0] + side * (aside + 0.12 * forward),
      ankle[1] - forward * Math.cos(down) + up * Math.sin(down) * 0.4,
      ankle[2] - forward * Math.sin(down) + up * Math.cos(down),
    ];
  };
  suit.limb(
    [
      { at: foot(-0.085, -0.045), wide: 0.03, deep: 0.03 },
      { at: foot(-0.065, -0.04), wide: 0.066, deep: 0.069 },
      { at: foot(0, -0.03), wide: 0.076, deep: 0.084 },
      { at: foot(0.08, -0.045), wide: 0.074, deep: 0.063 },
      { at: foot(0.15, -0.058), wide: 0.073, deep: 0.047 },
      { at: foot(0.2, -0.066), wide: 0.059, deep: 0.034 },
      { at: foot(0.218, -0.07), wide: 0.022, deep: 0.014 },
    ],
    (u) => (u > 2.35 && u < 2.65 ? RED : BOOT),
    'cloth',
    { around: 24, between: 6 },
  );
  suit.limb(
    [
      { at: foot(-0.095, -0.1), wide: 0.03, deep: 0.012 },
      { at: foot(-0.07, -0.1), wide: 0.071, deep: 0.019 },
      { at: foot(0.03, -0.1), wide: 0.068, deep: 0.019 },
      { at: foot(0.14, -0.1), wide: 0.08, deep: 0.019 },
      { at: foot(0.205, -0.098), wide: 0.061, deep: 0.018 },
      { at: foot(0.23, -0.096), wide: 0.02, deep: 0.01 },
    ],
    SOLE,
    'hard',
    { around: 20, between: 5 },
  );
}

/** Middle and size of the helmet. */
const HEAD: Vec3 = [0, -0.005, 0.762];
const HEAD_SIZE = 0.188;
/** On a ball around the head, by the angles to the side and up. */
const onHead = (aside: number, up: number, size = HEAD_SIZE): Vec3 => [
  HEAD[0] + size * Math.sin(aside * DEG) * Math.cos(up * DEG),
  HEAD[1] - size * Math.cos(aside * DEG) * Math.cos(up * DEG),
  HEAD[2] + size * Math.sin(up * DEG),
];
/** The edge of the visor, wide with round corners: angles to the side and up. */
function visorEdge(turn: number, share = 1): readonly [number, number] {
  const round = (value: number) => Math.sign(value) * Math.abs(value) ** 0.62;
  return [80 * share * round(Math.cos(turn)), -6 + 42 * share * round(Math.sin(turn))];
}

/** The gold is on a visor of its own, which bulges out of the white shell. */
function visor(): BufferGeometry {
  const [rings, around] = [14, 48];
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const share = i / rings;
    for (let j = 0; j < around; j++) {
      const [aside, up] = visorEdge((2 * Math.PI * j) / around, share);
      positions.push(...onHead(aside, up, HEAD_SIZE * (1.075 - 0.055 * share ** 4)));
      if (i === rings) continue;
      const [here, next] = [i * around + j, i * around + ((j + 1) % around)];
      index.push(here, here + around, next, next, here + around, next + around);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(new Array(positions.length / 1.5).fill(0), 2),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Smooth as glass: the middle of the ball gives better normals than the triangles do.
  const { normal } = geometry.attributes;
  for (let i = 0; i < normal.count; i++) {
    const at: Vec3 = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    normal.setXYZ(i, ...normalize([0, 0, 0], sub([0, 0, 0], at, HEAD)));
  }
  return geometry;
}

function addHelmet(suit: Suit): void {
  suit.add(
    new SphereGeometry(HEAD_SIZE, 40, 28).scale(0.99, 1.02, 1.02).translate(...HEAD),
    WHITE,
    'hard',
  );
  suit.shade([0.01, 0.01, 0.01], HEAD, HEAD_SIZE * 0.96);
  suit.add(visor(), GOLD, 'visor');
  const edge = Array.from({ length: 33 }, (_, i): Ring => {
    const [aside, up] = visorEdge((2 * Math.PI * i) / 32);
    return { at: onHead(aside, up, HEAD_SIZE * 1.03), wide: 0.011 };
  });
  suit.add(loft(edge, { side: [0, 1, 0], around: 8, between: 2 }), PACK, 'hard');
  // The shade above the eyes.
  const brim = [-64, -40, -14, 14, 40, 64].map((aside): Ring => ({
    at: onHead(aside, 40, HEAD_SIZE * 1.1),
    wide: 0.034,
    deep: 0.009,
  }));
  suit.add(loft(brim, { side: [0, -1, 0.35], around: 12, between: 5 }), WHITE, 'hard');
  for (const side of [1, -1]) {
    // Lamps at the temples, two on each side, and a camera on one.
    suit.box([0.054, 0.1, 0.1], [side * 0.205, -0.055, 0.835], METAL, 'hard', 0.014);
    for (const z of [0.811, 0.859]) {
      suit.knob(0.021, 0.012, [side * 0.207, -0.108, z], GLOW, 'lamp');
    }
    suit.add(
      new CylinderGeometry(0.045, 0.045, 0.02, 20)
        .rotateZ(Math.PI / 2)
        .translate(side * 0.182, 0, 0.75),
      METAL,
      'hard',
    );
  }
  suit.box([0.06, 0.1, 0.05], [0.09, -0.05, 0.945], PACK, 'hard', 0.012);
  suit.knob(0.018, 0.016, [0.09, -0.104, 0.945], DARK);
}

/** The suit, its helmet apart, and what casts their shadows. */
export function astronaut(): Dressed {
  const suit = new Suit();
  addTorso(suit);
  addChest(suit);
  addBackpack(suit);
  // Not the same on both sides, as with everybody who floats.
  addArm(suit, 1, [0.45, -0.04, 0.24], [0.45, -0.29, 0.27]);
  addArm(suit, -1, [0.46, -0.02, 0.21], [0.56, -0.24, 0.13]);
  addLeg(suit, 1, [0.135, -0.09, -0.46], [0.15, 0.02, -0.77]);
  addLeg(suit, -1, [0.15, -0.16, -0.43], [0.16, -0.02, -0.74]);
  suit.putOnHelmet();
  addHelmet(suit);
  return suit.finish();
}
