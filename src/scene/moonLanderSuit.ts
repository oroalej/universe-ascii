import { type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import {
  along,
  beam,
  both,
  box,
  crumpled,
  lathe,
  paint,
  sheet,
  solid,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';

/**
 * The suit for the first people who land near the south pole, m: x up, y to the right of who wears it, and it faces +z.
 * Each piece hangs down from its joint, which is at the origin.
 *
 * It is drawn after the two people in the lift in the picture that NASA and SpaceX published in November 2024 ("NASA,
 * SpaceX Illustrate Key Moments of Artemis Lunar Lander Mission"): white, with a red stripe down each forearm and one
 * at the waist, dark pads at the knees, dark straps around the legs, light blue gloves and boots, a dark round visor
 * with lamps at both sides, and a backpack as high as the helmet. The flight suit of Axiom Space looks like that too:
 * dark grey pads at elbows and knees, light blue soles, and places for the red stripes of the leader (space.com,
 * "Artemis moon suit designed by Axiom Space and Prada revealed in Milan", October 2024). For the first landing NASA now
 * wants a lighter version of it (Talk of Titusville, 25 October 2026). How that one looks is not known here.
 *
 * Made up: all sizes, the switches, the cart, and the pole of the flag.
 */

const SUIT: Triple = [0.93, 0.93, 0.945];
const GREY: Triple = [0.5, 0.51, 0.55];
const DARK: Triple = [0.17, 0.17, 0.19];
const RED: Triple = [0.92, 0.09, 0.05];
const BLUE: Triple = [0.6, 0.74, 0.95];
const METAL: Triple = [0.66, 0.68, 0.73];
const VISOR: Triple = [0.13, 0.135, 0.17];
const LAMP: Triple = [4.6, 5, 5.6];

/** Lengths between the joints. The boot counts from the ankle to the ground. */
export const SIZE = { thigh: 0.42, shin: 0.41, boot: 0.13, trunk: 0.52, arm: 0.3, fore: 0.28 };
/** Half the width at the hips and at the shoulders. */
export const WIDE = { hips: 0.125, shoulders: 0.3 };

/** Part of a sleeve or a leg, with folds near both ends. */
function sleeve(from: Triple, to: Triple, wide: readonly [number, number]): BufferGeometry {
  const long = Math.hypot(...to.map((value, i) => value - from[i]));
  const steps = 9;
  const profile = Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps;
    const width = wide[0] + (wide[1] - wide[0]) * s;
    const folds = 0.05 * Math.cos(s * Math.PI * 9) * Math.abs(2 * s - 1);
    return [long * (s - 0.5), (width / 2) * (1 + 0.1 * Math.sin(Math.PI * s) + folds)] as const;
  });
  const ends = [[-long / 2 - 0.3 * wide[0], 0], ...profile, [long / 2 + 0.2 * wide[1], 0]] as const;
  return crumpled(along(lathe(ends, SUIT, 11), from, to), 0.2, 0.16, 0.07);
}

/** A ring around a limb that hangs down along x. */
const ring = (x: number, wide: number, long: number, color: Triple): BufferGeometry =>
  paint(new CylinderGeometry(wide / 2, wide / 2, long, 14).rotateZ(Math.PI / 2), color, [x, 0, 0]);

const ball = (size: Triple, at: Triple, color: Triple, around = 16): BufferGeometry =>
  paint(new SphereGeometry(0.5, around, 11).scale(...size), color, at);

/** Chest, backpack and helmet. Red stripes tell the leader from the other one. */
export function trunk(leader: boolean): BufferGeometry[] {
  const neck = SIZE.trunk + 0.06;
  const head = neck + 0.17;
  const body = lathe(
    [
      [-0.13, 0],
      [-0.12, 0.14],
      [-0.02, 0.215],
      [0.06, 0.215],
      [0.13, 0.2],
      [0.2, 0.215],
      [0.36, 0.25],
      [0.48, 0.235],
      [0.56, 0.16],
      [neck, 0.15],
    ],
    SUIT,
    16,
  );
  // The door in its back through which one climbs into the suit carries everything that keeps one alive.
  const pack = (
    [low, high]: readonly [number, number],
    wide: number,
    [near, far]: readonly [number, number],
    color: Triple,
  ) =>
    solid(
      [low, high].flatMap((x, i): Triple[] =>
        [-1, 1].flatMap((side): Triple[] => [
          [x, side * wide, near],
          [x + (i ? -0.05 : 0.05), side * wide, far + 0.07],
          [x + (i ? -0.08 : 0.08), side * (wide - 0.07), far],
        ]),
      ),
      color,
    );
  return [
    crumpled(body.scale(1, 1.14, 0.84), 0.17, 0.15, 0.07),
    pack([-0.06, 0.96], 0.27, [-0.14, -0.44], SUIT),
    pack([0.02, 0.5], 0.19, [-0.3, -0.462], GREY),
    // Red corners, and dark letters up both of its sides.
    box([0.035, 0.36, 0.02], [0.86, 0, -0.437], RED),
    beam([0.92, -0.18, -0.3], [1.2, -0.18, -0.32], 0.018, METAL),
    // Rings at the waist and the neck, straps, and the box with the switches on the chest.
    ring(0.04, 0.46, 0.05, GREY).scale(1, 1.06, 0.84),
    ring(neck, 0.38, 0.05, METAL),
    ...both((side) => [
      beam([0.56, side * 0.17, -0.14], [0.52, side * 0.17, 0.13], 0.05, GREY),
      beam([0.52, side * 0.17, 0.13], [0.26, side * 0.15, 0.23], 0.05, GREY),
      box([0.05, 0.015, 0.2], [0.89, side * 0.272, -0.27], RED),
      box([0.42, 0.012, 0.07], [0.5, side * 0.272, -0.3], GREY),
      // Grey panels at the sides of the chest.
      box([0.26, 0.05, 0.2], [0.27, side * 0.235, 0.02], GREY),
      beam([0.2, side * 0.24, -0.16], [0.17, side * 0.15, 0.2], 0.03, DARK),
    ]),
    box([0.15, 0.24, 0.1], [0.33, 0, 0.24], GREY),
    box([0.1, 0.16, 0.02], [0.345, 0, 0.295], DARK),
    box([0.03, 0.05, 0.02], [0.34, 0.03, 0.305], [0.5, 2.6, 3.4]),
    box([0.03, 0.22, 0.015], [0.24, 0, 0.29], METAL),
    // The red stripe at the waist.
    box([0.045, 0.2, 0.03], [0.13, 0.1, 0.185], RED),
    ...(leader ? [box([0.03, 0.2, 0.02], [0.96, 0, -0.33], RED)] : []),
    // A large helmet: a white shell behind a round dark visor, and lamps and a camera at both sides.
    ball([0.43, 0.41, 0.42], [head, 0, -0.03], SUIT),
    ball([0.35, 0.385, 0.28], [head - 0.005, 0, 0.045], METAL),
    ball([0.31, 0.35, 0.32], [head - 0.005, 0, 0.06], VISOR, 18),
    // The sky and the ground shine in it.
    ball([0.05, 0.16, 0.05], [head + 0.085, 0.03, 0.18], [0.62, 0.68, 0.85], 8),
    ...both((side) => [
      box([0.17, 0.06, 0.13], [head + 0.05, side * 0.215, 0.05], SUIT),
      box([0.13, 0.04, 0.02], [head + 0.05, side * 0.215, 0.122], LAMP),
      box([0.06, 0.05, 0.08], [head + 0.17, side * 0.17, 0.05], DARK),
    ]),
    // The flag on the chest, and a round badge.
    box([0.045, 0.075, 0.01], [0.45, -0.1, 0.205], RED),
    ball([0.06, 0.06, 0.02], [0.45, 0.1, 0.2], [0.1, 0.2, 0.7], 10),
  ];
}

export const thigh = (side: number, leader: boolean): BufferGeometry[] => [
  sleeve([0.02, 0, 0], [-SIZE.thigh, 0, 0], [0.235, 0.19]),
  ring(-0.06, 0.245, 0.03, GREY),
  ring(-0.27, 0.222, 0.03, DARK),
  crumpled(box([0.12, 0.04, 0.12], [-0.17, side * 0.105, 0.01], GREY), 0.12, 0.2, 0.1),
  ...(leader ? [ring(-0.13, 0.243, 0.045, RED)] : []),
];

/** Below the knee, with a patch on it to kneel on, and a boot for cold ground. */
export function shin(): BufferGeometry[] {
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
    sleeve([0, 0, 0], [ankle, 0, 0], [0.2, 0.165]),
    box([0.21, 0.14, 0.05], [-0.03, 0, 0.09], DARK),
    ring(-0.2, 0.196, 0.03, DARK),
    ring(ankle + 0.05, 0.2, 0.05, GREY),
    solid(
      [...boot(ankle + 0.04, 0.095, 0.095, 0.09), ...boot(sole + 0.035, 0.13, 0.23, 0.085)],
      [0.8, 0.83, 0.9],
    ),
    solid([...boot(sole + 0.05, 0.135, 0.24, 0.092), ...boot(sole, 0.13, 0.235, 0.09)], BLUE),
  ];
}

export const upperArm = (side: number, leader: boolean): BufferGeometry[] => [
  sleeve([0.02, 0, 0], [-SIZE.arm, 0, 0], [0.215, 0.16]),
  // The ring on which the arm turns.
  ring(0, 0.235, 0.045, GREY),
  ...(leader ? [ring(-0.1, 0.21, 0.04, RED)] : []),
  ...(side < 0
    ? [
        box([0.05, 0.012, 0.09], [-0.17, -0.1, 0], RED),
        box([0.03, 0.014, 0.04], [-0.16, -0.1, 0.02], [0.1, 0.2, 0.7]),
      ]
    : []),
];

export function forearm(side: number): BufferGeometry[] {
  const wrist = -SIZE.fore;
  return [
    sleeve([0, 0, 0], [wrist, 0, 0], [0.165, 0.13]),
    box([0.12, 0.05, 0.12], [0, 0, -0.06], DARK),
    // The stripe down the outer side.
    box([0.19, 0.02, 0.05], [-0.115, side * 0.078, 0], RED),
    ring(wrist + 0.09, 0.15, 0.03, METAL),
    lathe(
      [
        [wrist - 0.05, 0.05],
        [wrist - 0.03, 0.062],
        [wrist + 0.07, 0.074],
      ],
      BLUE,
      12,
    ),
    ball([0.13, 0.075, 0.12], [wrist - 0.08, 0, 0], BLUE, 10),
    // Fingers with heaters in them, half bent.
    ...[-0.035, 0, 0.035].flatMap((z) => [
      beam([wrist - 0.11, 0, z], [wrist - 0.165, -side * 0.02, z * 1.1], 0.032, BLUE),
      beam(
        [wrist - 0.165, -side * 0.02, z * 1.1],
        [wrist - 0.195, -side * 0.05, z * 1.1],
        0.03,
        BLUE,
      ),
    ]),
    beam([wrist - 0.05, 0, 0.045], [wrist - 0.12, -side * 0.02, 0.09], 0.032, BLUE),
  ];
}

/** A stiff flag of 0.9 by 1.4 m away from its pole along y, with its lower edge at x = 0. */
export function cloth(): BufferGeometry[] {
  const [high, wide] = [0.9, 1.4];
  const [rows, columns] = [7, 14];
  const bend = (y: number) => 0.045 * Math.sin((y / wide) * 13) * (0.35 + y / wide);
  const pieces: BufferGeometry[] = [];
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < columns; k++) {
      const [y0, y1] = [(wide * k) / columns, (wide * (k + 1)) / columns];
      const [x1, x0] = [high * (1 - row / rows), high * (1 - (row + 1) / rows)];
      const blue = row < 4 && k < 0.4 * columns;
      const color: Triple = blue ? [0.08, 0.13, 0.5] : row % 2 ? SUIT : [0.88, 0.08, 0.09];
      pieces.push(
        sheet(
          [
            [x0, y0, bend(y0)],
            [x0, y1, bend(y1)],
            [x1, y1, bend(y1)],
            [x1, y0, bend(y0)],
          ],
          color,
        ),
      );
    }
  }
  return [...pieces, beam([high, 0, 0], [high, wide, 0], 0.03, METAL)];
}

export const POLE = 2.35;
export const pole = (): BufferGeometry[] => [
  tube('x', POLE, 0.045, [POLE / 2, 0, 0], METAL),
  tube('x', 0.3, 0.07, [1.1, 0, 0], DARK),
];

/** A cart with two wheels for tools and samples, which is pulled along +z. Its axle is over the origin. */
export function cart(): BufferGeometry[] {
  const wheel = (y: number) => [
    tube('y', 0.11, 0.56, [0.28, y, 0], [0.3, 0.3, 0.33]),
    tube('y', 0.13, 0.4, [0.28, y, 0], METAL),
    tube('y', 0.15, 0.14, [0.28, y, 0], DARK),
  ];
  const tool = (y: number, z: number, long: number, color: Triple) =>
    beam([0.75, y, z], [0.75 + long, y * 1.1, z - 0.06], 0.035, color);
  return [
    ...wheel(0.42),
    ...wheel(-0.42),
    beam([0.28, -0.42, 0], [0.28, 0.42, 0], 0.06, METAL),
    box([0.06, 0.66, 1.05], [0.42, 0, 0], GREY),
    ...both((side) => [
      beam([0.76, side * 0.32, -0.5], [0.76, side * 0.32, 0.5], 0.035, METAL),
      ...[-0.5, 0, 0.5].map((z) =>
        beam([0.42, side * 0.32, z], [0.76, side * 0.32, z], 0.03, METAL),
      ),
      // The handle, and a foot at the front.
      beam([0.45, side * 0.2, 0.5], [0.98, side * 0.1, 1.35], 0.035, METAL),
    ]),
    beam([0.98, -0.16, 1.35], [0.98, 0.16, 1.35], 0.045, RED),
    beam([0.42, 0, 0.45], [0.03, 0, 0.5], 0.05, METAL),
    // Boxes, bags for samples, and tools with long handles.
    box([0.26, 0.5, 0.34], [0.58, 0, 0.28], [0.92, 0.92, 0.95]),
    box([0.05, 0.52, 0.36], [0.68, 0, 0.28], RED),
    box([0.2, 0.26, 0.3], [0.55, 0.15, -0.12], [0.12, 0.3, 0.8]),
    crumpled(box([0.24, 0.24, 0.3], [0.57, -0.15, -0.12], [0.95, 0.7, 0.28]), 0.1, 0.4, 0.2),
    tool(0.24, -0.4, 0.85, METAL),
    tool(0.08, -0.42, 0.7, RED),
    tool(-0.1, -0.4, 0.95, METAL),
    box([0.05, 0.22, 0.05], [1.62, 0.264, -0.46], DARK),
    box([0.16, 0.12, 0.03], [1.72, -0.11, -0.46], METAL),
    // A lamp on a short mast.
    beam([0.7, -0.26, 0.05], [1.5, -0.26, 0.05], 0.035, METAL),
    box([0.1, 0.18, 0.07], [1.52, -0.26, 0.08], LAMP),
  ];
}
