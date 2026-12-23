import { type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import {
  antenna,
  beam,
  bell,
  both,
  box,
  COPPER,
  crumpled,
  faceted,
  GOLD,
  lathe,
  paint,
  SILVER,
  solid,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';

/**
 * Cassini, Huygens, Rosetta and Philae, in metres. x is the way ahead: the antenna, the heat shield, or the side with
 * the cameras. Sizes: NASA, "Cassini quick facts"; ESA, "Cassini spacecraft", "The Rosetta orbiter" and "Rosetta
 * factsheet"; Wikipedia, "GPHS-RTG" (114 by 42 cm). What is on which side of Rosetta: NASA Planetary Data System,
 * description of the Rosetta orbiter. The rest is drawn after pictures of the craft.
 */

const BLACK: Triple = [0.07, 0.07, 0.08];
const DARK: Triple = [0.2, 0.2, 0.23];
export const FOIL: Triple = [0.98, 0.62, 0.2];
export const AMBER: Triple = [0.8, 0.46, 0.12];
const SHADE: Triple = [0.5, 0.52, 0.56];
/** The blankets of Rosetta, which are black. */
const SOOT: Triple = [0.19, 0.18, 0.2];
/** Solar cells. */
const CELLS: Triple = [0.1, 0.18, 0.55];

const disc = (x: number, width: number, color: Triple) => tube('x', 0.05, width, [x, 0, 0], color);

/** A power source: a black cylinder with eight fins, which get rid of its heat. */
function powerSource(angle: number): BufferGeometry[] {
  const parts = [
    tube('z', 1.14, 0.24, [0, 0, 0], [0.13, 0.13, 0.14]),
    ...[0, 1, 2, 3].map((k) =>
      box([0.42, 0.03, 1.02], [0, 0, 0], [0.16, 0.16, 0.18]).rotateZ((k * Math.PI) / 4),
    ),
    tube('z', 0.05, 0.3, [0, 0, 0.56], SHADE),
    tube('z', 0.05, 0.3, [0, 0, -0.56], SHADE),
    beam([0.25, 0, -1.2], [0, 0, -0.56], 0.1, GOLD),
    beam([-0.2, 0, -1.2], [0, 0, -0.56], 0.08, GOLD),
  ];
  return parts.map((part) => part.translate(-2.2, 0, 1.85).rotateX(angle));
}

/** A boom that is a lattice, thin enough to look through. */
function lattice(from: Triple, to: Triple, wide: number, color: Triple): BufferGeometry[] {
  const count = 16;
  const at = (share: number, corner: number): Triple => {
    const a = (corner * 2 * Math.PI) / 3;
    const [x, y, z] = from.map((value, i) => value + (to[i] - value) * share);
    // It runs across y and z, so x is one way to the side, and the other lies in between.
    const side = (wide / 2) * Math.sin(a);
    return [x + (wide / 2) * Math.cos(a), y - side * Math.SQRT1_2, z + side * Math.SQRT1_2];
  };
  return [0, 1, 2].flatMap((corner) => [
    beam(at(0, corner), at(1, corner), 0.035, color),
    ...Array.from({ length: count }, (_, k) =>
      beam(at(k / count, corner), at((k + 1) / count, corner + 1), 0.022, color),
    ),
  ]);
}

/** Cassini by the parts into which it may have come apart in the air of Saturn. */
export const cassiniParts = {
  dish: (): BufferGeometry[] => [
    // The dish of 4 m, with a smaller mirror in front of it on three legs.
    antenna(4, [0, 0, 0], WHITE)
      .rotateY(-Math.PI / 2)
      .translate(2.4, 0, 0),
    lathe(
      [
        [3.66, 0],
        [3.7, 0.3],
        [3.78, 0.34],
        [3.86, 0.2],
        [4.02, 0.12],
        [4.05, 0],
      ],
      [0.86, 0.87, 0.92],
    ),
    tube('x', 0.7, 0.36, [2.85, 0, 0], SHADE),
    ...[0.4, 2.5, 4.6].map((a) =>
      beam(
        [2.85, 1.35 * Math.cos(a), 1.35 * Math.sin(a)],
        [3.74, 0.25 * Math.cos(a), 0.25 * Math.sin(a)],
        0.06,
        SILVER,
      ),
    ),
  ],
  bus: (): BufferGeometry[] => [
    // Ribs on the back of the dish, and the ring of twelve bays with the electronics.
    ...Array.from({ length: 12 }, (_, k) => {
      const a = (k * Math.PI) / 6;
      return beam(
        [2.2, 0.8 * Math.cos(a), 0.8 * Math.sin(a)],
        [2.82, 1.7 * Math.cos(a), 1.7 * Math.sin(a)],
        0.05,
        SHADE,
      );
    }),
    faceted(
      paint(new CylinderGeometry(1.02, 1.02, 0.55, 12).rotateZ(Math.PI / 2), SILVER, [1.95, 0, 0]),
    ),
    ...Array.from({ length: 12 }, (_, k) =>
      // Every other bay has shutters that open when it gets warm.
      box([0.4, 0.4, 0.03], [1.95, 0, 0], k % 2 ? DARK : [0.8, 0.82, 0.87])
        .translate(0, 0, 1)
        .rotateX(((k + 0.5) * Math.PI) / 6),
    ),
    crumpled(
      lathe(
        [
          [-0.7, 0.86],
          [0.2, 0.9],
          [1.1, 0.88],
          [1.68, 0.78],
        ],
        FOIL,
        16,
      ),
    ),
  ],
  tanks: (): BufferGeometry[] => [
    // The tanks, in a cylinder with foil around it, down to the shield above the engines.
    crumpled(
      lathe(
        [
          [-2.45, 0.98],
          [-2.3, 1.03],
          [-1.6, 0.92],
          [-0.7, 0.86],
        ],
        GOLD,
        16,
      ),
    ),
    crumpled(
      lathe(
        [
          [-2.68, 0],
          [-2.66, 0.86],
          [-2.45, 0.98],
        ],
        AMBER,
        16,
      ),
    ),
    ...both((side) => [
      bell(-2.62, -3.3, 0.75, [0.36, 0.33, 0.32]).translate(0, side * 0.42, 0),
      tube('x', 0.1, 0.42, [-2.7, side * 0.42, 0], SHADE),
    ]),
    // A tank of helium on the side, and one with fuel for the small engines.
    crumpled(paint(new SphereGeometry(0.36, 16, 12), GOLD, [-1.35, 0.95, -0.55])),
    crumpled(paint(new SphereGeometry(0.33, 16, 12), AMBER, [-1.2, -0.85, -0.75])),
    // Four arms with small engines.
    ...[0, 1, 2, 3].flatMap((k) => {
      const a = ((k + 0.5) * Math.PI) / 2;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      const end: Triple = [-2.35, 1.75 * y, 1.75 * z];
      return [
        beam([-2.05, 0.9 * y, 0.9 * z], end, 0.08, SILVER),
        beam([-2.5, 0.9 * y, 0.9 * z], end, 0.06, SILVER),
        crumpled(box([0.26, 0.24, 0.24], end, GOLD), 0.12),
        bell(-0.12, -0.3, 0.12, SHADE, 10).translate(...end),
        bell(-0.12, -0.3, 0.12, SHADE, 10)
          .rotateZ((-Math.sign(y) * Math.PI) / 2)
          .translate(...end),
      ];
    }),
  ],
  power: (): BufferGeometry[] => [
    // Three power sources at the lower end, where they warm nothing else.
    ...[0.45, 2.55, 4.65].flatMap(powerSource),
  ],
  instruments: (): BufferGeometry[] => [
    // The cameras look out to one side from their shelf: two telescopes, two boxes and their cold plates.
    crumpled(box([1.2, 1.25, 0.16], [1, 0, 1], GOLD)),
    crumpled(box([1.05, 0.5, 0.75], [1.05, 0.35, 1.4], FOIL)),
    tube('z', 0.5, 0.42, [1.25, 0.35, 1.95], DARK),
    tube('z', 0.05, 0.46, [1.25, 0.35, 2.2], SILVER),
    tube('z', 0.4, 0.2, [0.75, 0.42, 1.95], DARK),
    crumpled(box([0.6, 0.55, 0.6], [1.15, -0.4, 1.35], GOLD)),
    tube('z', 0.35, 0.36, [1.2, -0.4, 1.8], BLACK),
    box([0.05, 0.9, 0.7], [1.66, 0, 1.4], WHITE),
    // Counters of particles and dust on another shelf.
    crumpled(box([0.9, 0.95, 0.5], [0.5, -0.1, -1.15], GOLD)),
    crumpled(box([0.4, 0.4, 0.45], [0.9, 0.45, -1.3], AMBER)),
    tube('z', 0.4, 0.5, [0.35, -0.3, -1.55], [0.75, 0.6, 0.35]),
    tube('z', 0.05, 0.42, [0.35, -0.3, -1.76], BLACK),
  ],
  arm: (): BufferGeometry[] => [
    // The arm of 11 m with the magnetometer at its end and another in the middle.
    ...lattice([1.55, -0.62, -0.62], [1.55, -8.4, -8.4], 0.3, [0.98, 0.78, 0.36]),
    box([0.22, 0.22, 0.22], [1.55, -8.45, -8.45], WHITE),
    box([0.24, 0.24, 0.24], [1.55, -4.6, -4.6], WHITE),
  ],
  antennas: (): BufferGeometry[] => [
    // Three antennas of 10 m that listen to waves.
    crumpled(box([0.35, 0.4, 0.4], [-0.6, 0, 0.95], GOLD), 0.14),
    ...[2.2, 3.1, 4.7].map((a) =>
      beam(
        [-0.6, 0, 1],
        [-0.6 + 5 * Math.sin(a), 8.7 * Math.cos(a), 1 + 8.7 * Math.abs(Math.sin(a))],
        0.045,
        COPPER,
      ),
    ),
  ],
};

export const cassiniBody = (): BufferGeometry[] =>
  Object.values(cassiniParts).flatMap((parts) => parts());

/** The lander for Titan behind its heat shield, 2.7 m wide. It looks to the side of Cassini. */
export function huygensBody([x, y, z]: Triple): BufferGeometry[] {
  // Built along x, with the shield ahead.
  const parts = [
    crumpled(
      lathe(
        [
          [-0.05, 1.33],
          [0, 1.35],
          [0.05, 1.33],
          [0.38, 0.72],
          [0.52, 0.4],
          [0.58, 0.16],
          [0.59, 0],
        ],
        [0.74, 0.43, 0.2],
        32,
      ),
      0.28,
      0.12,
      0.16,
    ),
    // Tiles on the shield.
    ...[0.45, 0.8, 1.15].map((r) => {
      const at = 0.02 + ((1.35 - r) / 1.35) * 0.62;
      return lathe(
        [
          [at - 0.012, r + 0.012],
          [at + 0.012, r - 0.012],
        ],
        [0.45, 0.24, 0.11],
        32,
      );
    }),
    // The cover behind it, with a lid in the middle for the parachute.
    crumpled(
      lathe(
        [
          [-0.72, 0],
          [-0.7, 0.5],
          [-0.6, 0.78],
          [-0.2, 1.16],
          [-0.05, 1.3],
        ],
        GOLD,
        32,
      ),
    ),
    disc(-0.73, 0.95, SILVER),
    disc(-0.76, 0.5, SHADE),
    ...[0, 1, 2, 3, 4, 5].map((k) =>
      box([0.1, 0.18, 0.18], [-0.52, 0, 0.88], k % 2 ? WHITE : DARK).rotateX((k * Math.PI) / 3),
    ),
  ];
  return parts.map((part) => part.rotateZ(Math.PI / 2).translate(x, y, z));
}

/** What is left of it after the entry, with its lid up along x: the heat shield falls away early. */
export const huygensInside = (): BufferGeometry[] => [
  // The round floor, and the rim with 36 small vanes that make it spin on its way down.
  crumpled(
    lathe(
      [
        [-0.4, 0],
        [-0.38, 0.22],
        [-0.3, 0.44],
        [-0.12, 0.63],
        [-0.04, 0.65],
      ],
      GOLD,
      28,
    ),
    0.18,
  ),
  tube('x', 0.09, 1.34, [0, 0, 0], SILVER),
  ...Array.from({ length: 36 }, (_, k) =>
    box([0.13, 0.012, 0.07], [-0.02, 0, 0], [0.8, 0.82, 0.86])
      .rotateZ(0.35)
      .translate(0, 0, 0.7)
      .rotateX((k * Math.PI) / 18),
  ),
  crumpled(
    lathe(
      [
        [0.04, 0.63],
        [0.22, 0.58],
        [0.27, 0.5],
        [0.28, 0],
      ],
      AMBER,
      28,
    ),
    0.18,
  ),
  // On top: the box of the parachute, boxes in foil, two antennas, and two arms that feel the air.
  tube('x', 0.3, 0.34, [0.4, 0.12, 0.05], [0.8, 0.8, 0.82]),
  tube('x', 0.03, 0.38, [0.56, 0.12, 0.05], SHADE),
  crumpled(box([0.16, 0.26, 0.2], [0.34, -0.25, 0.18], FOIL), 0.12),
  crumpled(box([0.12, 0.2, 0.26], [0.32, -0.18, -0.26], GOLD), 0.12),
  box([0.14, 0.14, 0.12], [0.33, 0.28, -0.3], DARK),
  ...both((side) => [
    tube('x', 0.26, 0.09, [0.4, side * 0.42, 0.24], WHITE),
    tube('x', 0.03, 0.14, [0.29, side * 0.42, 0.24], SHADE),
    beam([0.12, side * 0.45, -0.45], [0.14, side * 0.72, -0.78], 0.035, SILVER),
    // Three of these held the shield and the cover.
    box([0.14, 0.1, 0.12], [0.02, side * 0.62, 0.32], SHADE),
  ]),
  box([0.14, 0.12, 0.1], [0.02, 0, -0.7], SHADE),
];

/** The main parachute, 8.3 m wide. The length of its lines is a guess. */
export function huygensParachute(): BufferGeometry[] {
  const dome = new SphereGeometry(4.4, 24, 6, 0, Math.PI * 2, 0.08, Math.PI * 0.36)
    .rotateZ(-Math.PI / 2)
    .scale(0.75, 1, 1)
    .translate(17.5, 0, 0);
  // Cloth between a flat top and a band below it, with a gap that keeps it steady.
  const band = new CylinderGeometry(4.15, 4.2, 0.9, 32, 1, true)
    .rotateZ(-Math.PI / 2)
    .translate(17.9, 0, 0);
  const lines = Array.from({ length: 12 }, (_, k) => {
    const a = (k * Math.PI) / 6;
    return beam([0.4, 0.1, 0], [18.4, 4.1 * Math.cos(a), 4.1 * Math.sin(a)], 0.035, SHADE);
  });
  return [
    crumpled(paint(dome, WHITE, [0, 0, 0]), 0.9, 0.16, 0.07),
    crumpled(paint(band, WHITE, [0, 0, 0]), 0.9, 0.16, 0.07),
    ...lines,
  ];
}

/** Water ice as brown as the haze that settles on it. */
const PEBBLE: Triple = [0.62, 0.47, 0.3];

/**
 * Huygens on the ground, with rounded pebbles around it and the parachute beside it. Its own picture shows pebbles of
 * 4 and 15 cm (ESA, "First colour view of Titan's surface"). Where they lie here is made up, and so is the place of the
 * parachute.
 */
export function huygensLanded(): BufferGeometry[] {
  const ground = -0.35;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pebbles = Array.from({ length: 520 }, (_, k) => {
    const chance = (k * 0.7548776662) % 1;
    const away = 0.95 + 11 * (k / 520) ** 1.1 + 0.5 * chance;
    const a = k * golden + 2 * chance;
    const size = 0.05 + 0.12 * ((k * 0.569840291) % 1) ** 2;
    const shade = 0.75 + 0.5 * chance;
    return paint(
      new SphereGeometry(size / 2, 7, 5).scale(0.7, 1.1, 0.9),
      [PEBBLE[0] * shade, PEBBLE[1] * shade, PEBBLE[2] * shade],
      [ground + size * 0.2, away * Math.cos(a), away * Math.sin(a)],
    );
  });
  // Fallen in, with folds.
  const cloth = new SphereGeometry(4.4, 40, 10, 0, Math.PI * 2, 0, Math.PI * 0.36).rotateZ(
    -Math.PI / 2,
  );
  const at = cloth.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [y, z] = [at.getY(i), at.getZ(i)];
    const [a, r] = [Math.atan2(z, y), Math.hypot(y, z)];
    const edge = 1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(8 * a);
    const fold = 0.16 + 0.13 * Math.sin(5 * a + 1.3 * r) + 0.1 * Math.sin(1.9 * y - 1.1 * z);
    at.setXYZ(i, 0.05 + Math.max(0, fold) * (4 - r) * 0.4, y * edge, 0.8 * z * edge);
  }
  cloth.computeVertexNormals();
  const middle: Triple = [ground, 13, -9];
  const lines = [-2, -0.7, 0.7, 2].map((k) =>
    beam([ground + 0.6, 0, 0], [ground + 0.05, 10 + k * 0.6, -7 + k], 0.02, SHADE),
  );
  return [...huygensInside(), ...pebbles, paint(cloth, WHITE, middle), ...lines];
}

/** A sheet with rows of slats that open when the inside gets warm, in front of a white radiator. */
const shutters = (x: number, side: number, z: number): BufferGeometry[] => [
  box([0.62, 0.03, 0.42], [x, side * 1.06, z], [0.46, 0.46, 0.5]),
  ...[-0.24, -0.12, 0, 0.12, 0.24].map((k) =>
    box([0.05, 0.03, 0.4], [x + k, side * 1.09, z], DARK),
  ),
];

/** The side of the comet is ahead. The dish is on one side, and Philae rides on the other. */
export const rosettaBody = (): BufferGeometry[] => [
  crumpled(box([2.8, 2.1, 2], [0, 0, 0], SOOT), 0.26, 0.5, 0.3),
  // Seven of them on both sides with a wing.
  ...both((side) =>
    [
      [-1, -0.62],
      [-1, 0],
      [-1, 0.62],
      [0.85, -0.62],
      [0.85, 0.62],
      [0.1, -0.7],
      [0.1, 0.7],
    ].flatMap(([x, z]) => shutters(x, side, z)),
  ),
  // Instruments on the side of the comet, each with a cover of its own.
  crumpled(box([0.06, 2, 1.9], [1.42, 0, 0], AMBER)),
  crumpled(box([0.46, 0.5, 0.62], [1.62, 0.68, -0.55], SOOT), 0.16),
  tube('x', 0.6, 0.36, [1.75, 0.68, -0.6], DARK),
  tube('x', 0.04, 0.4, [2.05, 0.68, -0.6], SILVER),
  tube('x', 0.42, 0.22, [1.7, 0.4, -0.75], DARK),
  crumpled(box([0.5, 0.56, 0.5], [1.66, -0.6, -0.6], GOLD), 0.16),
  tube('x', 0.3, 0.3, [2, -0.6, -0.6], BLACK),
  tube('x', 0.44, 0.44, [1.66, 0.55, 0.42], SILVER),
  tube('x', 0.1, 0.34, [1.92, 0.55, 0.42], DARK),
  crumpled(box([0.34, 0.46, 0.46], [1.6, -0.2, 0.25], WHITE), 0.16, 0.2),
  crumpled(box([0.26, 0.3, 0.6], [1.56, -0.72, 0.4], GOLD), 0.16),
  // The dish of 30 cm that listens to the gas of the comet.
  antenna(0.32, [0, 0, 0], WHITE)
    .rotateY(-Math.PI / 2)
    .translate(1.72, -0.05, -0.3),
  // Antennas of the radar that looked through the comet, and two arms that feel the gas around the craft.
  ...both((side) => [beam([1.45, side * 0.95, 0.9], [2.7, side * 1.9, 1.5], 0.035, SILVER)]),
  beam([1.3, 0.9, -1], [1.9, 1.9, -1.9], 0.05, SILVER),
  beam([-1.3, -0.9, -1], [-1.5, -2, -2.1], 0.05, SILVER),
  paint(new SphereGeometry(0.07, 8, 6), GOLD, [1.9, 1.9, -1.9]),
  paint(new SphereGeometry(0.07, 8, 6), GOLD, [-1.5, -2, -2.1]),
  // The large dish, which can turn in two ways, on three legs.
  antenna(2.2, [0, 0, 0], WHITE).rotateX(Math.PI).translate(-0.7, 0, 1.75),
  tube('z', 0.5, 0.2, [-0.7, 0, 2.25], SHADE),
  ...[0.3, 2.4, 4.5].flatMap((a) => {
    const [x, y] = [Math.cos(a), Math.sin(a)];
    return [
      beam([-0.7 + 0.8 * x, 0.8 * y, 2], [-0.7 + 0.1 * x, 0.1 * y, 2.5], 0.04, SILVER),
      beam([-0.7 + 0.6 * x, 0.6 * y, 1], [-0.7, 0, 1.72], 0.07, SILVER),
    ];
  }),
  // The ring that held it on its rocket, and the main thrusters in the four lower corners.
  tube('x', 0.12, 1.194, [-1.45, 0, 0], SILVER),
  tube('x', 0.02, 1.05, [-1.52, 0, 0], DARK),
  ...both((y) =>
    [-1, 1].flatMap((z) => [
      ...[0, 0.16].flatMap((k) => [
        bell(-1.4, -1.58, 0.11, SHADE, 10).translate(0, y * (0.95 - k), z * 0.88),
        bell(0, 0.16, 0.1, SHADE, 10)
          .rotateY((-z * Math.PI) / 2)
          .translate(-1.25, y * (0.95 - k), z),
      ]),
      bell(0, 0.16, 0.1, SHADE, 10)
        .rotateY((-z * Math.PI) / 2)
        .translate(1.2, y * 0.9, z),
    ]),
  ),
  // Joints that turn the wings.
  ...both((side) => [
    tube('y', 0.5, 0.2, [0, side * 1.25, 0], SHADE),
    beam([0, side * 1.45, 0], [0.75, side * 2.25, 0], 0.07, SILVER),
    beam([0, side * 1.45, 0], [-0.75, side * 2.25, 0], 0.07, SILVER),
  ]),
];

/** Two wings of 14 m, each of five panels, with rows of cells between bright lines. */
export const rosettaWings = (): BufferGeometry[] =>
  both((side) =>
    [0, 1, 2, 3, 4].flatMap((i) => {
      const middle = side * (3.6 + i * 2.76);
      return [
        crumpled(box([2.28, 2.66, 0.04], [0, middle, 0], CELLS), 0.45, 0.1, 0.22),
        // The back is dark, and has no cells.
        box([2.26, 2.64, 0.02], [0, middle, -0.025], [0.14, 0.13, 0.13]),
        ...[-0.76, 0, 0.76].map((x) =>
          box([0.035, 2.66, 0.012], [x, middle, 0.024], [0.5, 0.55, 0.68]),
        ),
        ...[-0.89, 0, 0.89].map((y) =>
          box([2.28, 0.03, 0.012], [0, middle + y, 0.024], [0.36, 0.42, 0.6]),
        ),
        ...[-0.7, 0.7].map((x) => box([0.12, 0.14, 0.07], [x, middle - side * 1.38, 0], SILVER)),
      ];
    }),
  );

/** One leg of Philae, with its two feet and the screw between them. */
const philaeLeg = (angle: number): BufferGeometry[] => {
  const knee: Triple = [-0.42, 0, 0.75];
  const foot: Triple = [-0.86, 0, 1.35];
  return [
    beam([-0.45, 0, 0], knee, 0.055, SILVER),
    beam(knee, foot, 0.05, SILVER),
    beam([-0.6, 0, 0.1], [-0.62, 0, 1], 0.03, SHADE),
    beam([-0.88, -0.14, 1.35], [-0.88, 0.14, 1.35], 0.05, SILVER),
    ...both((side) => [tube('x', 0.05, 0.15, [-0.93, side * 0.15, 1.35], [0.8, 0.62, 0.3])]),
    beam([-0.88, 0, 1.35], [-1.02, 0, 1.35], 0.035, DARK),
  ].map((part) => part.rotateX(angle));
};

/** Eight sides, of which one is open: a balcony for the drill and the instruments. */
export const philaeBody = (at: Triple, legs = false): BufferGeometry[] => {
  const ring = (x: number, wide: number, from = 0, to = 8): Triple[] =>
    Array.from({ length: to - from }, (_, k) => {
      const a = ((from + k + 0.5) * Math.PI) / 4;
      return [x, wide * Math.cos(a), wide * Math.sin(a)];
    });
  const panel = (k: number): BufferGeometry[] => {
    const turned = (part: BufferGeometry) => part.rotateX((k * Math.PI) / 4);
    return [
      turned(crumpled(box([0.68, 0.36, 0.02], [0.02, 0, 0.475], CELLS), 0.2, 0.1, 0.2)),
      ...[-0.22, 0, 0.22].map((x) =>
        turned(box([0.018, 0.36, 0.01], [0.02 + x, 0, 0.488], [0.5, 0.56, 0.72])),
      ),
      ...[-0.09, 0.09].map((y) =>
        turned(box([0.68, 0.014, 0.01], [0.02, y, 0.488], [0.4, 0.46, 0.64])),
      ),
    ];
  };
  const parts = [
    solid([...ring(-0.38, 0.49), ...ring(0.36, 0.49)], DARK),
    // Seven sides have cells, and so has the lid.
    ...[0, 1, 2, 3, 4, 5, 6].flatMap(panel),
    crumpled(solid([...ring(0.36, 0.5, 0, 7), ...ring(0.39, 0.5, 0, 7)], CELLS), 0.2, 0.08, 0.2),
    ...[-0.22, 0, 0.22].map((z) => box([0.012, 0.8, 0.018], [0.4, 0, z], [0.5, 0.56, 0.72])),
    ...[-0.22, 0, 0.22].map((y) => box([0.012, 0.018, 0.8], [0.4, y, 0], [0.4, 0.46, 0.64])),
    // Behind the open side: the drill, and boxes in foil.
    ...[
      crumpled(box([0.5, 0.3, 0.12], [-0.05, 0, 0.46], GOLD), 0.12),
      tube('x', 0.7, 0.09, [0.02, 0.1, 0.56], SILVER),
      tube('x', 0.3, 0.12, [-0.1, -0.12, 0.55], DARK),
      // Two antennas for the way to Rosetta.
      tube('x', 0.05, 0.14, [0.42, -0.2, 0.2], WHITE),
      tube('x', 0.05, 0.14, [0.42, 0.2, 0.2], WHITE),
      tube('x', 0.16, 0.12, [0.46, 0, -0.1], SILVER),
    ].map((part) => part.rotateX((7 * Math.PI) / 4)),
    tube('x', 0.1, 0.5, [-0.43, 0, 0], SHADE),
    ...(legs ? [0, 1, 2].flatMap((k) => philaeLeg((k * 2 * Math.PI) / 3 + 0.4)) : []),
  ];
  return parts.map((part) => part.translate(...at));
};
