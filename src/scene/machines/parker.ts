import { type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  beam,
  box,
  build,
  copyOf,
  crumpled,
  GOLD,
  lathe,
  paint,
  SILVER,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import {
  type MachineGeometry,
  pair,
  type Paint,
  painted,
  type Section,
  skin,
} from '@/scene/machines/shapes.ts';

/**
 * Parker Solar Probe near the Sun, in metres. x points at the Sun: the heat shield is ahead, and all that must stay
 * cool hides behind it. Sizes: NASA, "Parker Solar Probe press kit" (August 2018; 3 m high, a shield 2.3 m wide and
 * 11.4 cm thick, a body 1 m wide, wings of 1.12 by 0.69 m, a dish of 0.6 m and antennas of 2 m); NASA, "Artifacts from
 * NASA's Webb, Parker Solar Probe on View at Smithsonian" (6.55 m long, with the boom); eoPortal, "PSP" (four radiators
 * below the shield). The rest is drawn after pictures of the craft.
 */

const CARBON: Triple = [0.25, 0.25, 0.28];
const TITANIUM: Triple = [0.72, 0.72, 0.74];
const SHADE: Triple = [0.45, 0.47, 0.52];
const DARK: Triple = [0.19, 0.2, 0.23];
const AMBER: Triple = [0.82, 0.5, 0.18];
/** The blankets around the body. */
const FOIL: Triple = [0.66, 0.65, 0.66];
const CERAMIC: Triple = [1, 1, 0.98];
/** Tubes and fins that give off the heat of the solar cells. */
const FINS: Triple = [0.34, 0.36, 0.41];

/** Everything is built backwards from the front of the shield, and then moved so that its middle is at 0. */
const LENGTH = 6.55;
const SHIELD = 0.114;
/** From the middle to the corners of the body, which has six sides, and to the middle of a side. */
const CORNER = 0.54;
const SIDE = CORNER * Math.cos(Math.PI / 6);
const DECK = -1.18;
const FLOOR = -2.74;

/** A place around the x axis. The angle starts on the left and goes up. */
const around = (x: number, radius: number, degrees: number): Triple => {
  const a = (degrees * Math.PI) / 180;
  return [x, radius * Math.cos(a), radius * Math.sin(a)];
};

/** Turns something from the left side to another side of the body. */
const turned = (parts: BufferGeometry[], degrees: number): BufferGeometry[] =>
  parts.map((part) => part.rotateX((degrees * Math.PI) / 180));

/** A small round part, which points to the left. */
const knob = (length: number, width: number, at: Triple, color: Triple): BufferGeometry =>
  paint(new CylinderGeometry(width / 2, width / 2, length, 12), color, at);

/** The corners of the body, in degrees. They lie between its sides. */
const CORNERS = [30, 90, 150, 210, 270, 330];

/** A panel between four corners, cut into fields by lines. The corners go around it, against the clock. */
function ruled(
  [a, b, c, d]: readonly [Triple, Triple, Triple, Triple],
  [columns, rows]: readonly [number, number],
  /** How wide a line is, as a share of a field: those across the columns, and those across the rows. */
  [upright, level]: readonly [number, number],
  field: Paint,
  lines: Paint,
): BufferGeometry[] {
  // A line comes first, and after each field.
  const cuts = (count: number, line: number) =>
    Array.from({ length: count + 1 }, (_, k) => [k, k + line])
      .flat()
      .map((value) => value / (count + line));
  const [across, up] = [cuts(columns, upright), cuts(rows, level)];
  const places = up.flatMap((v) =>
    across.map(
      (u) =>
        [0, 1, 2].map(
          (k) => (1 - v) * ((1 - u) * a[k] + u * b[k]) + v * ((1 - u) * d[k] + u * c[k]),
        ) as unknown as Triple,
    ),
  );
  const [inside, between]: [number[], number[]] = [[], []];
  for (let j = 0; j < up.length - 1; j++) {
    for (let i = 0; i < across.length - 1; i++) {
      const at = j * across.length + i;
      const over = at + across.length;
      (i % 2 && j % 2 ? inside : between).push(at, at + 1, over + 1, at, over + 1, over);
    }
  }
  return [painted(places, inside, field), painted(places, between, lines)];
}

/** The outline of the shield: six sides with their corners cut off. */
const shieldAt = (x: number, reach: number): Section => ({
  x,
  outline: CORNERS.flatMap((angle) =>
    [-9, 9].map((cut) => {
      const [, y, z] = around(x, reach, angle + cut);
      return [y, z] as const;
    }),
  ),
});

/** Carbon foam between two sheets of carbon, with white ceramic on the side of the Sun. */
const heatShield = (): BufferGeometry =>
  skin(
    [
      shieldAt(0, 1.145),
      shieldAt(-0.014, 1.164),
      shieldAt(-0.034, 1.164),
      shieldAt(-SHIELD + 0.012, 1.14),
      shieldAt(-SHIELD, 1.12),
    ],
    (x) => (x > -0.03 ? CERAMIC : CARBON),
    { smooth: false },
  );

/** How wide the frame below the shield is at a place along x. */
const frameAt = (x: number): number => CORNER + ((x - DECK) / (-0.17 - DECK)) * 0.36;

/** The light frame that carries the shield. It gets wider towards the Sun. */
const frame = (): BufferGeometry[] =>
  CORNERS.flatMap((angle) => {
    const top = around(-0.17, frameAt(-0.17), angle);
    const next = around(-0.17, frameAt(-0.17), angle + 60);
    const foot = around(DECK, CORNER, angle);
    const other = around(DECK, CORNER, angle + 60);
    const middle = top.map((value, i) => (value + next[i]) / 2) as unknown as Triple;
    return [
      beam(foot, top, 0.045, TITANIUM),
      beam(foot, middle, 0.032, TITANIUM),
      beam(other, middle, 0.032, TITANIUM),
      beam(top, next, 0.035, TITANIUM),
      // The feet that hold the shield.
      ...turned([box([0.07, 0.1, 0.12], [-0.145, frameAt(-0.17), 0], SILVER)], angle),
    ];
  });

/** One of four panels on the frame, with a pipe along both ends. Water brings them the heat of the wings. */
function radiator(): BufferGeometry[] {
  const [front, back] = [-0.25, -1.1];
  const at = (x: number, side: number, out: number): Triple => [
    x,
    frameAt(x) * Math.cos(Math.PI / 6) + out,
    side * frameAt(x) * 0.47,
  ];
  const face = (out: number, turn: 1 | -1) =>
    ruled(
      [at(back, turn, out), at(front, turn, out), at(front, -turn, out), at(back, -turn, out)],
      [1, 13],
      [0.05, 0.3],
      FINS,
      SILVER,
    );
  return [
    ...face(0.066, 1),
    ...face(0.034, -1),
    ...[front, back].map((x) => beam(at(x, -1, 0.05), at(x, 1, 0.05), 0.05, WHITE)),
    ...[-1, 1].map((side) => beam(at(back, side, 0.05), at(front, side, 0.05), 0.036, SILVER)),
  ];
}

/** Pumps and a tank for the water, between the radiators. */
const cooling = (): BufferGeometry[] => [
  crumpled(
    lathe(
      [
        [DECK, 0.42],
        [DECK + 0.12, 0.4],
        [DECK + 0.3, 0.27],
        [DECK + 0.34, 0],
      ],
      AMBER,
      12,
    ),
    0.2,
  ),
  paint(new SphereGeometry(0.15, 12, 8), SILVER, [-0.72, 0.04, 0]),
  tube('x', 0.2, 0.1, [-0.86, 0.04, 0], SHADE),
  crumpled(box([0.2, 0.16, 0.24], [-0.82, -0.2, 0], GOLD), 0.12),
  ...pair(beam([-0.72, 0.1, 0.03], [-1.1, 0.5, 0.1], 0.03, WHITE)),
  ...pair(beam([-0.86, 0.06, -0.03], [-1.1, 0.5, -0.1], 0.03, WHITE)),
];

/** The body: a drum with six sides, wrapped in foil. */
function body(): BufferGeometry[] {
  const [bottom, top] = [FLOOR, DECK].map((x) => ({
    x,
    outline: CORNERS.map((angle) => around(x, CORNER, angle)).map(([, y, z]) => [y, z] as const),
  }));
  return [
    crumpled(skin([bottom, top], FOIL, { smooth: false }), 0.21, 0.44, 0.28),
    ...[DECK - 0.02, -1.98, FLOOR + 0.02].flatMap((x) =>
      CORNERS.map((angle) =>
        beam(around(x, CORNER, angle), around(x, CORNER, angle + 60), 0.036, SILVER),
      ),
    ),
    ...CORNERS.map((angle) =>
      beam(around(DECK, CORNER, angle), around(FLOOR, CORNER, angle), 0.04, SILVER),
    ),
  ];
}

/** The lower end: the ring that held it on its rocket, and small thrusters. */
const lowerEnd = (): BufferGeometry[] => [
  crumpled(
    lathe(
      [
        [FLOOR - 0.05, 0],
        [FLOOR - 0.045, 0.44],
        [FLOOR, 0.47],
      ],
      AMBER,
      12,
    ),
    0.2,
  ),
  // Around the outside of the ring, and back along its inside.
  lathe(
    [
      [FLOOR - 0.24, 0.35],
      [FLOOR - 0.24, 0.41],
      [FLOOR - 0.21, 0.41],
      [FLOOR - 0.2, 0.37],
      [FLOOR - 0.02, 0.37],
    ],
    WHITE,
    24,
  ),
  lathe(
    [
      [FLOOR - 0.02, 0.33],
      [FLOOR - 0.24, 0.35],
    ],
    SHADE,
    24,
  ),
  tube('x', 0.1, 0.2, [FLOOR - 0.09, 0, 0], SILVER),
  ...[30, 150, 210, 330].flatMap((angle) => [
    box([0.12, 0.09, 0.12], [FLOOR + 0.12, 0, 0], SHADE).translate(...around(0, 0.59, angle)),
    ...[-0.03, 0.03].map((side) =>
      lathe(
        [
          [FLOOR - 0.07, 0.03],
          [FLOOR - 0.02, 0.025],
          [FLOOR + 0.06, 0.012],
        ],
        WHITE,
        8,
      ).translate(...around(0, 0.59 + side, angle)),
    ),
  ]),
];

/** A flat part of the left wing. */
interface WingPart {
  long: number;
  lean: number;
  /** A place on it: along it from its root, across it, and out of it on the side of the cells. */
  at: (along: number, across: number, out: number) => Triple;
}

/** It starts at a place and leans outwards by an angle. */
function wingPart(x: number, y: number, long: number, degrees: number): WingPart {
  const lean = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  return {
    long,
    lean,
    at: (along, across, out) => [x - along * cos + out * sin, y + along * sin + out * cos, across],
  };
}

/** Solar cells, each a little lighter or darker than the next. */
const CELL: Paint = (x, y, z) => {
  const light = 0.85 + 0.3 * Math.abs(Math.sin(37 * x + 11 * y + 53 * z));
  return [0.13 * light, 0.2 * light, 0.56 * light];
};

/** Half as wide as a wing. */
const HALF = 0.345;

/** Cells on one side, and on the other the metal with channels for the water that cools them. */
function cells({ long, lean, at }: WingPart, columns: number): BufferGeometry[] {
  const face = (out: number, edge: number, turn: 1 | -1) =>
    [
      at(edge, turn * (HALF - edge), out),
      at(long - edge, turn * (HALF - edge), out),
      at(long - edge, turn * (edge - HALF), out),
      at(edge, turn * (edge - HALF), out),
    ] as const;
  return [
    box([long, 0.024, 2 * HALF], [0, 0, 0], TITANIUM)
      .rotateZ(-lean)
      .translate(...at(long / 2, 0, 0)),
    ...ruled(face(0.022, 0.016, -1), [columns, 6], [0.08, 0.08], CELL, [0.66, 0.7, 0.8]),
    ...ruled(face(-0.022, 0.03, 1), [1, 7], [0.06, 0.3], SHADE, SILVER),
  ];
}

/** The left wing, folded back beside the body. Only its bent tip looks out of the shadow of the shield. */
function solarWing(): BufferGeometry[] {
  const main = wingPart(-1.42, 0.665, 0.84, 14);
  const [x, y] = main.at(main.long, 0, 0);
  const tip = wingPart(x, y, 0.28, 42);
  return [
    ...cells(main, 9),
    ...cells(tip, 3),
    // The two motors that fold and turn it, and the arms that hold it.
    knob(0.12, 0.2, [-1.32, SIDE + 0.05, 0], SHADE),
    tube('z', 0.26, 0.13, [-1.32, SIDE + 0.15, 0], SILVER),
    ...[-1, 1].flatMap((side) => [
      beam([-1.32, SIDE + 0.15, side * 0.11], main.at(0.03, side * 0.24, -0.02), 0.045, TITANIUM),
      // Hoses for the water, in from the radiators.
      beam([-1.1, 0.5, side * 0.1], [-1.24, SIDE + 0.12, side * 0.2], 0.03, WHITE),
      beam([-1.24, SIDE + 0.12, side * 0.2], main.at(0.05, side * 0.31, -0.02), 0.03, WHITE),
    ]),
    beam(main.at(0.02, -HALF, 0), main.at(0.02, HALF, 0), 0.045, SILVER),
  ];
}

/** The dish for the Earth, on a joint that turns it. */
function dish(): BufferGeometry[] {
  const curve = [0, 0.3, 0.55, 0.8, 1].map((r) => [0.11 * r * r, 0.3 * r] as const);
  const bowl = [
    // The outside to the rim, and the inside.
    lathe(curve, SHADE, 28),
    lathe(curve.map(([x, r]) => [x + 0.012, r] as const).reverse(), WHITE, 28),
    lathe(
      [
        [0.11, 0.3],
        [0.122, 0.3],
      ],
      SILVER,
      28,
    ),
    lathe(
      [
        [0.012, 0.05],
        [0.16, 0.018],
        [0.17, 0.055],
        [0.19, 0.055],
        [0.2, 0],
      ],
      SHADE,
      12,
    ),
  ];
  return [
    knob(0.12, 0.16, [-2.32, SIDE + 0.05, 0], SHADE),
    tube('z', 0.24, 0.09, [-2.32, SIDE + 0.12, 0], SILVER),
    ...bowl.map((part) => part.rotateZ(Math.PI / 2).translate(-2.32, SIDE + 0.16, 0)),
  ];
}

/** Two small telescopes that look for stars, to know which way is ahead. */
const starCameras = (): BufferGeometry[] => [
  box([0.2, 0.06, 0.34], [-1.55, SIDE + 0.04, 0], SHADE),
  ...[-0.09, 0.09].map((z) =>
    lathe(
      [
        [0, 0.045],
        [0.12, 0.05],
        [0.22, 0.075],
        [0.23, 0.06],
        [0.12, 0.03],
      ],
      WHITE,
      12,
    )
      .rotateZ(1.95)
      .translate(-1.52, SIDE + 0.07, z),
  ),
];

/** WISPR, the camera, as large as a shoebox. Its two eyes look past the edge of the shield. */
const camera = (): BufferGeometry[] => [
  crumpled(box([0.34, 0.2, 0.36], [-1.5, SIDE + 0.12, 0], GOLD), 0.1),
  // Steps that keep stray light out.
  ...[0, 1, 2].map((k) =>
    box([0.014, 0.12 - k * 0.025, 0.34], [-1.31 + k * 0.035, SIDE + 0.17 - k * 0.02, 0], DARK),
  ),
  box([0.3, 0.02, 0.32], [-1.5, SIDE + 0.235, 0], DARK),
  knob(0.05, 0.11, [-1.42, SIDE + 0.26, 0.08], SILVER),
  knob(0.02, 0.08, [-1.42, SIDE + 0.29, 0.08], DARK),
  knob(0.05, 0.13, [-1.57, SIDE + 0.26, -0.07], SILVER),
  knob(0.02, 0.1, [-1.57, SIDE + 0.29, -0.07], DARK),
];

/** SWEAP counts the particles of the solar wind: two round heads that look to the side, and their boxes. */
const windCounters = (): BufferGeometry[] =>
  [-1.45, -2.25].flatMap((x, k) => [
    crumpled(box([0.3, 0.16, 0.3], [x, SIDE + 0.09, 0], k ? FOIL : GOLD), 0.14),
    knob(0.12, 0.17, [x, SIDE + 0.22, 0], SHADE),
    knob(0.05, 0.21, [x, SIDE + 0.27, 0], DARK),
    knob(0.06, 0.18, [x, SIDE + 0.32, 0], WHITE),
  ]);

/** IS☉IS counts faster particles: a dome with eight sides full of small holes, and telescopes on a box. */
function fastCounters(): BufferGeometry[] {
  const dome = lathe(
    [
      [0, 0.17],
      [0.05, 0.17],
      [0.12, 0.12],
      [0.16, 0.05],
      [0.165, 0],
    ],
    SILVER,
    8,
  );
  return [
    crumpled(box([0.3, 0.1, 0.3], [-1.48, SIDE + 0.06, 0], GOLD), 0.14),
    dome.rotateZ(Math.PI / 2).translate(-1.48, SIDE + 0.12, 0),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      box([0.045, 0.02, 0.045], [0.12, SIDE + 0.225, 0], DARK)
        .rotateY((k * Math.PI) / 4)
        .translate(-1.48, 0, 0),
    ),
    crumpled(box([0.36, 0.18, 0.28], [-2.3, SIDE + 0.1, 0], FOIL), 0.14),
    knob(0.14, 0.1, [-2.22, SIDE + 0.24, 0.06], DARK),
    tube('x', 0.14, 0.1, [-2.07, SIDE + 0.12, -0.05], WHITE),
    tube('x', 0.02, 0.075, [-1.995, SIDE + 0.12, -0.05], DARK),
    knob(0.12, 0.08, [-2.4, SIDE + 0.23, -0.05], SILVER),
  ];
}

/** Plates that shine off the heat of the electronics, and a blanket, on the sides that the wings cover. */
const plates = (): BufferGeometry[] => [
  ...pair(box([0.52, 0.025, 0.4], [-2.38, SIDE + 0.02, 0], WHITE)),
  ...pair(crumpled(box([0.5, 0.02, 0.42], [-1.7, SIDE + 0.015, 0], AMBER), 0.16)),
];

/** One of the four antennas of 2 m of FIELDS. They start behind the shield and reach out into the sunlight. */
const whip = (): BufferGeometry[] => [
  beam([-0.2, 0.8, 0], [-0.2, 1, 0], 0.06, SILVER),
  box([0.12, 0.1, 0.1], [-0.2, 0.99, 0], SHADE),
  beam([-0.2, 1, 0], [-0.24, 1.38, 0], 0.034, [0.86, 0.76, 0.6]),
  beam([-0.24, 1.38, 0], [-0.4, 3, 0], 0.018, [0.92, 0.85, 0.72]),
];

/** The Solar Probe Cup looks past the edge of the shield, straight at the Sun. */
const cup = (): BufferGeometry[] => [
  beam([-0.18, 0.88, -0.05], [-0.16, 1.24, 0], 0.03, SILVER),
  beam([-0.18, 0.88, 0.05], [-0.16, 1.24, 0], 0.03, SILVER),
  lathe(
    [
      [-0.2, 0],
      [-0.19, 0.05],
      [-0.1, 0.062],
      [-0.06, 0.085],
      [-0.02, 0.085],
      [-0.02, 0.066],
      [-0.07, 0.05],
    ],
    [0.8, 0.78, 0.72],
    14,
  ).translate(0, 1.27, 0),
  tube('x', 0.02, 0.1, [-0.08, 1.27, 0], DARK),
];

/** Small eyes at the edge of the shadow. They see at once when the shield leans too far. */
const edgeSensors = (): BufferGeometry[] =>
  CORNERS.filter((angle) => angle !== 270).flatMap((angle) => [
    beam(around(-2.6, CORNER, angle), around(-2.56, 0.74, angle), 0.024, SILVER),
    ...turned([box([0.12, 0.05, 0.07], [-2.55, 0.76, 0], WHITE)], angle),
  ]);

/** The boom behind the body, with sensors that must be far from its magnetism. */
function boom(): BufferGeometry[] {
  const z = -0.44;
  const at = (x: number): Triple => [x, 0, z];
  const sensor = (x: number) => [
    crumpled(box([0.16, 0.13, 0.13], [x, 0, z + 0.05], GOLD), 0.12),
    box([0.03, 0.17, 0.17], [x + 0.09, 0, z + 0.04], WHITE),
  ];
  return [
    beam([FLOOR + 0.1, 0, z], at(-3.02), 0.09, SHADE),
    knob(0.16, 0.12, at(-3.04), SILVER),
    beam(at(-3.04), at(-6.3), 0.05, [0.74, 0.74, 0.78]),
    ...[-4.1, -5.3].map((x) => knob(0.12, 0.09, at(x), SHADE)),
    ...sensor(-4.7),
    ...sensor(-5.75),
    // The fifth antenna: two short rods across.
    beam([-5.98, -0.22, z], [-5.98, 0.22, z], 0.026, [0.92, 0.85, 0.72]),
    beam([-6.06, 0, z - 0.22], [-6.06, 0, z + 0.22], 0.026, [0.92, 0.85, 0.72]),
    // Three coils that stand across each other.
    crumpled(box([0.1, 0.1, 0.1], at(-6.32), GOLD), 0.12),
    tube('x', 0.2, 0.04, at(-LENGTH + 0.1), DARK),
    tube('x', 0.03, 0.05, at(-LENGTH + 0.215), WHITE),
    knob(0.24, 0.04, at(-6.33), SHADE),
    tube('z', 0.24, 0.04, at(-6.33), SHADE),
  ];
}

export function parker(): MachineGeometry {
  const craft = build([
    heatShield(),
    ...frame(),
    ...[60, 120, 240, 300].flatMap((side) => turned([copyOf('Parker radiator', radiator)], side)),
    ...cooling(),
    ...body(),
    ...plates(),
    ...lowerEnd(),
    ...pair(mergeGeometries(solarWing())),
    ...turned(camera(), 60),
    ...turned([...dish(), ...starCameras()], 120),
    ...turned(windCounters(), 240),
    ...turned(fastCounters(), 300),
    ...[42, 138, 222, 318].flatMap((angle) => turned(whip(), angle)),
    ...turned(cup(), 90),
    ...edgeSensors(),
    ...boom(),
  ]);
  craft.hull.translate(LENGTH / 2, 0, 0);
  return craft;
}
