import type { BufferGeometry } from 'three';
import {
  ARM_SECONDS,
  armsB,
  type Landmark,
  landmarksB,
  lightningTowers,
  PAD_HEIGHT,
} from '@/core/missions/launchPad.ts';
import { assemblyBuilding, grounds, hardstand, otherPad, tanks } from '@/scene/launchPadModel.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { beam, both, box, build, type Triple, tube, WHITE } from '@/scene/parts/craft.ts';

/**
 * Launch pad 39B with the mobile launcher of Artemis, in m: x up from the pad, y to the east, z to the north. The launcher
 * is a deck on six feet with a tower of 108 m: NASA, "Mobile launcher". Its small parts are a sketch.
 */

const STEEL: Triple = [0.6, 0.62, 0.66];
const DARK: Triple = [0.24, 0.25, 0.28];
const LIGHT: Triple = [0.78, 0.8, 0.83];
const RUST: Triple = [0.5, 0.42, 0.36];

const [FOOT, DECK] = [6.7, 14.3];
const TOP = DECK + 108;
/** Where the tower stands, and half its width. */
const [NORTH, HALF] = [20, 6.1];

/** The foot of the boosters. */
export const FOOT_OF_ROCKET = DECK + 1.5;

function deck(): BufferGeometry[] {
  const middle = (FOOT + DECK) / 2;
  const high = DECK - FOOT;
  return [
    // A hole of 9 by 18 m lets the fire through.
    ...both((side) => [box([high, 11.4, 49], [middle, side * 14.8, 10], STEEL)]),
    box([high, 18.2, 26], [middle, 0, 21.5], STEEL),
    box([high, 18.2, 6.5], [middle, 0, -11.2], STEEL),
    ...both((side) =>
      [-1, 0.1, 1].map((z) => box([FOOT, 3.2, 3.2], [FOOT / 2, side * 17.5, 10 + z * 20], DARK)),
    ),
    ...both((side) => [
      beam([DECK + 1.2, side * 20.2, -14], [DECK + 1.2, side * 20.2, 34], 0.22, LIGHT),
      box([2.2, 4, 8], [DECK + 1.1, side * 15, 27], LIGHT),
      // Four posts below each booster.
      ...[-1.6, 1.6].flatMap((y) =>
        [-1.6, 1.6].map((z) => box([1.5, 0.8, 0.8], [DECK + 0.75, side * 6.4 + y, z], RUST)),
      ),
      // Masts that feed the core stage from below, 10 m high.
      box([10, 1.6, 2.2], [DECK + 5, side * 3.2, 7.6], LIGHT),
      beam([DECK + 7, side * 3.2, 7], [DECK + 5, side * 2.4, 4], 0.7, WHITE),
      // Nozzles from which water floods the deck.
      ...[-7, 9].map((z) => tube('x', 3.4, 1.1, [DECK + 1.7, side * 12.4, z], LIGHT)),
    ]),
  ];
}

function tower(): BufferGeometry[] {
  const corners = [-HALF, HALF].flatMap((y) => [-HALF, HALF].map((z) => [y, NORTH + z] as const));
  const parts = [
    box([TOP - DECK, 3.6, 3.6], [(TOP + DECK) / 2, 1.6, NORTH + 1.4], DARK),
    // Pipes along the side of the rocket.
    ...[-4.4, -3.4, 3.6, 4.6].map((y) =>
      beam([DECK, y, NORTH - HALF - 0.4], [TOP - 24, y, NORTH - HALF - 0.4], 0.45, WHITE),
    ),
    box([5, 7, 7], [TOP + 2.5, 0, NORTH], LIGHT),
    beam([TOP, 0, NORTH], [TOP + 12, 0, NORTH], 0.4, WHITE),
  ];
  for (const [y, z] of corners) parts.push(beam([DECK, y, z], [TOP, y, z], 1, STEEL));
  const floors = 18;
  for (let i = 0; i <= floors; i++) {
    const x = DECK + ((TOP - DECK) * i) / floors;
    const next = x + (TOP - DECK) / floors;
    parts.push(box([0.45, 2 * HALF, 2 * HALF], [x, 0, NORTH], i % 2 ? STEEL : LIGHT));
    if (i === floors) break;
    for (const side of [-1, 1]) {
      const turn = i % 2 ? side : -side;
      parts.push(
        beam(
          [x, -HALF * turn, NORTH - HALF * side],
          [next, HALF * turn, NORTH - HALF * side],
          0.45,
          STEEL,
        ),
        beam(
          [x, HALF * side, NORTH - HALF * turn],
          [next, HALF * side, NORTH + HALF * turn],
          0.45,
          STEEL,
        ),
      );
    }
  }
  return parts;
}

/** The arms with cables and pipes, which let go of the rocket and swing back. */
export const launcherArms = (countdown: number): LoosePart[] =>
  armsB.map(({ height, wide, swings }, i) => {
    const long = height > 70 ? 11 : 9.6;
    const bars: BufferGeometry[] = [];
    for (const y of [-wide / 2, wide / 2]) {
      for (const x of [-1.2, 1.2]) bars.push(beam([x, y, 0], [x, y, -long], 0.32, STEEL));
      for (let k = 0; k < 5; k++) {
        const [z, next] = [(-long * k) / 5, (-long * (k + 1)) / 5];
        bars.push(beam([k % 2 ? 1.2 : -1.2, y, z], [k % 2 ? -1.2 : 1.2, y, next], 0.24, STEEL));
      }
    }
    // The room at the end of the arm for the crew is white, and others end in a plate with plugs.
    bars.push(
      swings === null
        ? box([3.2, 3.2, 3.4], [0, 0, -long], WHITE)
        : box([2.6, wide, 0.9], [0, 0, -long], LIGHT),
      beam([-1.5, 0.3, -0.1 * long], [-2.2, 0.2, -0.9 * long], 0.4, WHITE),
    );
    return {
      geometry: build(bars).hull,
      move: (mesh, age) => {
        const since = swings === null ? Infinity : age - countdown - swings;
        const share = Math.min(1, Math.max(0, since / (0.55 * ARM_SECONDS)));
        const turned = 1 - (1 - share) ** 2.6;
        mesh.position.set(DECK + height, i % 2 ? HALF - 1 : 1 - HALF, NORTH - HALF);
        const side = i % 2 ? -1 : 1;
        mesh.rotation.set(side * (-0.42 + 1.95 * turned), 0, 0);
        return true;
      },
    };
  });

/** Three towers, with wires from each to the next and down to the ground. */
function lightningProtection(): BufferGeometry[] {
  const high = 181 - PAD_HEIGHT;
  const mast = high - 25;
  return lightningTowers.flatMap(([east, north], i) => {
    const [east2, north2] = lightningTowers[(i + 1) % 3];
    const parts: BufferGeometry[] = [];
    const half = (x: number) => 5 - (3.4 * (x + PAD_HEIGHT)) / (mast + PAD_HEIGHT);
    const steps = 12;
    for (let k = 0; k < steps; k++) {
      const [x, next] = [k, k + 1].map((s) => -PAD_HEIGHT + ((mast + PAD_HEIGHT) * s) / steps);
      const [a, b] = [half(x), half(next)];
      for (const [y, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        parts.push(
          beam([x, east + a * y, north + a * z], [next, east + b * y, north + b * z], 0.7, LIGHT),
          beam([x, east + a * y, north + a * z], [next, east - b * z, north + b * y], 0.4, STEEL),
        );
      }
    }
    parts.push(beam([mast, east, north], [high, east, north], 1.4, [0.92, 0.86, 0.55]));
    // The wires hang through.
    const bends = 8;
    for (let k = 0; k < bends; k++) {
      const at = (s: number): Triple => [
        high - 9 * 4 * s * (1 - s),
        east + (east2 - east) * s,
        north + (north2 - north) * s,
      ];
      parts.push(beam(at(k / bends), at((k + 1) / bends), 0.28, STEEL));
    }
    const out = 2.1;
    parts.push(beam([high, east, north], [-PAD_HEIGHT, out * east, out * north], 0.26, STEEL));
    return parts;
  });
}

const placeOf = (id: Landmark['id']) => landmarksB.find((one) => one.id === id)!.place;

/** The tower that holds water for the start: 400,000 gallons, NASA. */
function waterTower(): BufferGeometry[] {
  const [east, north] = [128, 96];
  const [low, high] = [-PAD_HEIGHT, 62];
  return [
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const [y, z] = [6.5 * Math.cos((i * Math.PI) / 3), 6.5 * Math.sin((i * Math.PI) / 3)];
      return beam([low, east + 1.4 * y, north + 1.4 * z], [high, east + y, north + z], 0.8, WHITE);
    }),
    tube('x', 14, 17, [high + 6, east, north], WHITE),
    tube('x', high - low, 2, [(high + low) / 2, east, north], WHITE),
  ];
}

export const launchPadB = (): BufferGeometry[] => [
  ...hardstand(),
  ...deck(),
  ...tower(),
  ...lightningProtection(),
  ...waterTower(),
  ...tanks(landmarksB),
  ...grounds(),
  ...assemblyBuilding(placeOf('assembly')),
  ...otherPad(placeOf('pad-a')),
];
