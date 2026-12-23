import { BufferAttribute, BufferGeometry, CylinderGeometry, SphereGeometry, Vector3 } from 'three';
import {
  beam,
  both,
  box,
  build,
  COPPER,
  crumpled,
  faceted,
  GOLD,
  lathe,
  paint,
  SILVER,
  type Triple,
  tube,
  WHITE,
} from '@/scene/parts/craft.ts';
import { type MachineGeometry, oval, type Section, skin } from '@/scene/machines/shapes.ts';

/**
 * Voyager 1, in metres. Its dish looks back to the Earth at -x, and it flies towards +x. Ten-sided body of 0.47 by
 * 1.78 m and science boom: NASA Space Science Data Coordinated Archive, "Voyager 1". Dish of 3.66 m, mast of 13 m and
 * antennas of 10 m: NASA, "Voyager: spacecraft", and NASA Planetary Data System, description of the Voyager spacecraft.
 * Without the antennas it is 17.374 by 6.401 by 2.896 m: Smithsonian National Air and Space Museum, full-scale model of
 * Voyager. The rest is drawn after pictures, and so are the directions of the booms. The mast and the antennas are
 * thicker than the real ones, so that they still show.
 */

const BLANKET: Triple = [0.24, 0.245, 0.28];
const DARK: Triple = [0.17, 0.18, 0.21];
const SHADE: Triple = [0.42, 0.44, 0.49];
const TRUSS: Triple = [0.55, 0.57, 0.62];
const FOIL: Triple = [0.9, 0.62, 0.22];
const PLATE: Triple = [0.78, 0.79, 0.8];
/** The cover of the record, and the lines on it. */
const RECORD: Triple = [1, 0.8, 0.36];
const ETCHED: Triple = [0.6, 0.4, 0.13];
const LENS: Triple = [0.14, 0.2, 0.36];

const SIDES = 10;
/** Half the width of the body from one flat side to the other, its half height, and the width of a side. */
const FLAT = 0.89;
const HALF = 0.235;
const SIDE = 2 * FLAT * Math.tan(Math.PI / SIDES);

/** The dish: how deep it is, and where its middle is. Radio waves meet 1.24 m in front of that. */
const DISH = 1.83;
const DEPTH = 0.677;
const BOTTOM = -0.5;

/** Directions of the booms around x, from the left (+y) over the top. */
const MAST = Math.PI;
const SCIENCE = (54 * Math.PI) / 180;
const POWER = SCIENCE + Math.PI;

const turned = (parts: BufferGeometry[], angle: number): BufferGeometry[] =>
  parts.map((part) => part.rotateX(angle));

type Bar = readonly [from: Triple, to: Triple, width: number];

/** Thin bars in one mesh. Their ends are inside other parts, so that they need no lids. */
function bars(list: readonly Bar[], color: Triple): BufferGeometry {
  const corners = 5;
  const count = list.length * corners * 6;
  const position = new BufferAttribute(new Float32Array(3 * count), 3);
  const normal = new BufferAttribute(new Float32Array(3 * count), 3);
  const [way, side, up] = [new Vector3(), new Vector3(), new Vector3()];
  let i = 0;
  for (const [from, to, width] of list) {
    way.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    side.set(0, 0, 0).setComponent(Math.abs(way.x) < 0.6 ? 0 : 1, 1);
    up.crossVectors(way, side).normalize();
    side.crossVectors(up, way);
    const corner = (k: number, end: Triple) => {
      const angle = (k * 2 * Math.PI) / corners;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const x = side.x * c + up.x * s;
      const y = side.y * c + up.y * s;
      const z = side.z * c + up.z * s;
      const out = width / 2;
      position.setXYZ(i, end[0] + out * x, end[1] + out * y, end[2] + out * z);
      normal.setXYZ(i++, x, y, z);
    };
    for (let k = 0; k < corners; k++) {
      corner(k, from);
      corner(k + 1, to);
      corner(k, to);
      corner(k, from);
      corner(k + 1, from);
      corner(k + 1, to);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position).setAttribute('normal', normal);
  return paint(geometry, color, [0, 0, 0]);
}

const place = (parts: BufferGeometry[], at: Triple): BufferGeometry[] =>
  parts.map((part) => part.translate(...at));

/** Copies around the axis x. */
const around = (count: number, part: (k: number) => BufferGeometry[]): BufferGeometry[] =>
  Array.from({ length: count }, (_, k) => turned(part(k), (k * 2 * Math.PI) / count)).flat();

// The dish

const dishAt = (radius: number): number => BOTTOM - DEPTH * (radius / DISH) ** 2;

const dish = (): BufferGeometry[] => {
  const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => (DISH * i) / count);
  return [
    lathe(
      steps(8).map((r) => [dishAt(r), r] as const),
      WHITE,
      48,
    ),
    lathe(
      steps(6)
        .map((r) => [dishAt(r) + 0.045, r] as const)
        .reverse(),
      [0.72, 0.73, 0.77],
      48,
    ),
    // Its edge, and rings where its parts are joined.
    lathe(
      [
        [dishAt(DISH), DISH - 0.03],
        [dishAt(DISH) - 0.015, DISH - 0.01],
        [dishAt(DISH) + 0.045, DISH],
      ],
      PLATE,
      48,
    ),
    ...[0.62, 1.22].map((r) =>
      lathe(
        [
          [dishAt(r - 0.012) - 0.012, r - 0.012],
          [dishAt(r + 0.012) - 0.012, r + 0.012],
        ],
        SHADE,
        48,
      ),
    ),
    // The ring on its back that carries it.
    lathe(
      [
        [dishAt(1.04) + 0.035, 1.04],
        [dishAt(1) + 0.12, 1.02],
        [dishAt(1) + 0.12, 0.94],
        [dishAt(0.92) + 0.035, 0.92],
      ],
      SILVER,
      40,
    ),
  ];
};

/** What sends and receives: a cone in the middle, and a small mirror in front of it on three legs. */
const feed = (): BufferGeometry[] => {
  const mirror = BOTTOM - 1.08;
  return [
    lathe(
      [
        [BOTTOM - 0.5, 0.1],
        [BOTTOM - 0.5, 0.125],
        [BOTTOM - 0.44, 0.13],
        [BOTTOM - 0.3, 0.19],
        [BOTTOM + 0.02, 0.26],
      ],
      PLATE,
      24,
    ),
    lathe(
      [
        [BOTTOM - 0.4, 0],
        [BOTTOM - 0.49, 0.1],
      ],
      DARK,
      24,
    ),
    tube('x', 0.05, 0.46, [BOTTOM - 0.2, 0, 0], SHADE),
    // The mirror bulges towards the dish.
    lathe(
      [
        [mirror - 0.05, 0.24],
        [mirror - 0.03, 0.265],
        [mirror, 0.25],
        [mirror + 0.06, 0.15],
        [mirror + 0.08, 0],
      ],
      WHITE,
      28,
    ),
    // Behind it is the feed for the other radio band, with the small antenna on top.
    lathe(
      [
        [mirror - 0.34, 0],
        [mirror - 0.34, 0.075],
        [mirror - 0.25, 0.1],
        [mirror - 0.18, 0.1],
        [mirror - 0.05, 0.2],
        [mirror - 0.045, 0.24],
      ],
      PLATE,
      24,
    ),
    tube('x', 0.04, 0.23, [mirror - 0.2, 0, 0], SHADE),
    ...around(3, () => [
      bars([[[dishAt(0.98) - 0.01, 0.98, 0], [mirror - 0.03, 0.25, 0], 0.045]], TRUSS),
      box([0.05, 0.12, 0.12], [dishAt(0.98) - 0.015, 0.98, 0], SHADE),
    ]),
    // The eye for the Sun looks through a hole in the dish.
    box([0.12, 0.13, 0.17], [dishAt(1.45) - 0.04, 0, 1.45], DARK),
    box([0.02, 0.07, 0.1], [dishAt(1.45) - 0.11, 0, 1.45], GOLD),
  ];
};

// The body

const prism = (x: number, half: number, flat: number, color: Triple): BufferGeometry =>
  faceted(
    paint(
      new CylinderGeometry(1, 1, 2 * half, SIDES)
        .rotateZ(Math.PI / 2)
        // A flat side looks to the left.
        .rotateX(Math.PI / SIDES)
        .scale(1, flat / Math.cos(Math.PI / SIDES), flat / Math.cos(Math.PI / SIDES)),
      color,
      [x, 0, 0],
    ),
  );

/** Slats that open when the electronics behind them get warm. */
const shutters = (): BufferGeometry[] => [
  box([0.37, 0.03, SIDE - 0.06], [0, FLAT + 0.01, 0], PLATE),
  box([0.33, 0.03, SIDE - 0.12], [0, FLAT + 0.022, 0], DARK),
  ...[-0.13, -0.065, 0, 0.065, 0.13].map((x) =>
    box([0.042, 0.03, SIDE - 0.13], [x, FLAT + 0.04, 0], SILVER),
  ),
];

/** The Golden Record in its cover, with the drawings that explain it. */
const record = (): BufferGeometry[] => {
  const line = (x: number, z: number, long: number, turn: number) =>
    box([long, 0.012, 0.013], [0, 0, 0], ETCHED)
      .rotateY(turn)
      .translate(x, FLAT + 0.104, z);
  return [
    box([0.37, 0.03, SIDE - 0.06], [0, FLAT + 0.01, 0], BLANKET),
    tube('y', 0.05, 0.1, [0, FLAT + 0.045, 0], SHADE),
    tube('y', 0.03, 0.31, [0, FLAT + 0.075, 0], FOIL),
    tube('y', 0.02, 0.28, [0, FLAT + 0.09, 0], RECORD),
    // How to play it, the waves of a picture, and where the Sun is among fourteen pulsars.
    tube('y', 0.012, 0.1, [-0.06, FLAT + 0.1, 0.05], ETCHED),
    tube('y', 0.012, 0.07, [-0.06, FLAT + 0.111, 0.05], RECORD),
    ...[-0.08, -0.055, -0.03].map((x) => line(x, -0.065, 0.07, Math.PI / 2)),
    ...[0.2, 0.9, 1.7, 2.6].map((turn) => line(0.06, 0.02, 0.12, turn)),
  ];
};

/** A side with electronics behind black cloth in a frame, and the plugs of its cables. */
const cover = (k: number, cloth: BufferGeometry): BufferGeometry[] => [
  box([0.37, 0.03, SIDE - 0.05], [0, FLAT + 0.005, 0], SHADE),
  cloth.clone(),
  ...[-0.15, 0, 0.15].map((z) =>
    box([0.05, 0.05, 0.08], [k % 2 ? 0.11 : -0.11, FLAT + 0.045, z], k % 3 ? SILVER : FOIL),
  ),
];

const SHUTTERS = [3, 4, 8, 9];

function sides(): BufferGeometry[] {
  const plain = box([0.32, 0.03, SIDE - 0.12], [0, FLAT + 0.025, 0], BLANKET);
  const cloth = crumpled(plain, 0.22, 0.5, 0.3);
  return around(SIDES, (k) => {
    if (k === 0) return record();
    return SHUTTERS.includes(k) ? shutters() : cover(k, cloth);
  });
}

/** A small engine that points towards +x. */
const nozzle = (): BufferGeometry =>
  lathe(
    [
      [0, 0.014],
      [0.04, 0.02],
      [0.11, 0.038],
    ],
    SILVER,
    8,
  );

/** Four of the sixteen small engines. */
const thrusters = (angle: number): BufferGeometry[] =>
  turned(
    [
      bars([[[HALF - 0.02, 0.8, 0], [HALF + 0.12, 1.06, 0], 0.05]], TRUSS),
      box([0.1, 0.11, 0.16], [HALF + 0.13, 1.08, 0], FOIL),
      ...both((side) => [
        nozzle().translate(HALF + 0.17, 1.08, side * 0.045),
        nozzle()
          .rotateY((-side * Math.PI) / 2)
          .translate(HALF + 0.13, 1.08, side * 0.07),
      ]),
    ],
    angle,
  );

const body = (): BufferGeometry[] => [
  prism(0, HALF - 0.02, FLAT - 0.01, DARK),
  ...both((side) => [prism(side * (HALF - 0.02), 0.02, FLAT + 0.03, TRUSS)]),
  crumpled(prism(HALF + 0.004, 0.018, FLAT - 0.05, BLANKET), 0.45, 0.4, 0.3),
  // Posts between the ten sides.
  ...around(SIDES, () => [
    box([2 * HALF - 0.05, 0.04, 0.05], [0, FLAT / Math.cos(Math.PI / SIDES), 0], TRUSS).rotateX(
      Math.PI / SIDES,
    ),
  ]),
  ...sides(),
  // The neck to the dish, with struts around it.
  crumpled(
    lathe(
      [
        [dishAt(1) + 0.09, 0.95],
        [-HALF - 0.16, 0.68],
        [-HALF, 0.66],
      ],
      BLANKET,
      20,
    ),
    0.4,
  ),
  ...around(SIDES, (k) => [
    bars(
      [[[-HALF, 0.88, k % 2 ? 0.2 : -0.2], [dishAt(1) + 0.09, 0.98, k % 2 ? -0.12 : 0.12], 0.045]],
      TRUSS,
    ),
  ]),
  // The round tank with the fuel looks out of the middle, inside the feet of the motor that is long gone.
  crumpled(
    paint(
      new SphereGeometry(0.36, 16, 5, 0, 2 * Math.PI, 0, Math.PI / 2).rotateZ(-Math.PI / 2),
      SHADE,
      [HALF + 0.03, 0, 0],
    ),
    0.3,
    0.4,
  ),
  tube('x', 0.05, 0.86, [HALF + 0.035, 0, 0], SILVER),
  ...around(4, () => [
    bars(
      [0.3, -0.3].map((z) => [[HALF, 0.78, z], [0.93, 0.62, 0], 0.05] as const),
      TRUSS,
    ),
    box([0.08, 0.1, 0.1], [0.93, 0.62, 0], SILVER),
  ]),
  ...[18, 126, 198, 306].flatMap((degrees) => thrusters((degrees * Math.PI) / 180)),
  // Two eyes that follow a star.
  ...turned(
    both((side) => [
      box([0.24, 0.16, 0.14], [-0.05, 1, side * 0.13], DARK),
      tube('y', 0.22, 0.12, [-0.05, 1.18, side * 0.13], SHADE),
      tube('y', 0.02, 0.09, [-0.05, 1.295, side * 0.13], LENS),
    ]),
    (108 * Math.PI) / 180,
  ),
];

/** The white plate that the cameras look at to check their colours. It also gets rid of spare power as heat. */
const target = (): BufferGeometry[] =>
  turned(
    [
      ...place(
        [
          box([0.03, 0.56, 0.8], [0, 0, 0], WHITE),
          box([0.02, 0.6, 0.84], [-0.025, 0, 0], SHADE),
        ].map((part) => part.rotateZ(-0.5)),
        [0.62, 0.95, 0],
      ),
      bars(
        [0.25, -0.25].map((z) => [[HALF, 0.75, z], [0.58, 0.9, 1.2 * z], 0.04] as const),
        TRUSS,
      ),
    ],
    (342 * Math.PI) / 180,
  );

// Booms, built along y and then turned around x

type Rail = readonly [from: Triple, to: Triple];

/** An open truss: a few long tubes, with bars that go to and fro between them. */
function truss(
  rails: readonly Rail[],
  bays: number,
  [thick, thin]: readonly [number, number],
  color: Triple,
): BufferGeometry {
  const at = ([from, to]: Rail, share: number): Triple => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ];
  const all = rails.flatMap((rail, i): Bar[] => {
    const next = rails[(i + 1) % rails.length];
    const between = Array.from({ length: bays }, (_, k): Bar => {
      const [here, there] = k % 2 ? [next, rail] : [rail, next];
      return [at(here, k / bays), at(there, (k + 1) / bays), thin];
    });
    return [[...rail, thick], ...between];
  });
  return bars(all, color);
}

/** The boom with the instruments that must stay away from the power sources. It carries the cameras at its end. */
const scienceBoom = (): BufferGeometry[] => [
  truss(
    [
      [
        [-0.2, 0.9, 0.26],
        [-0.1, 3, 0.1],
      ],
      [
        [-0.2, 0.9, -0.26],
        [-0.1, 3, -0.1],
      ],
      [
        [0.21, 0.9, 0],
        [0.12, 3, 0],
      ],
    ],
    6,
    [0.05, 0.03],
    TRUSS,
  ),
  // Cosmic rays: a box with a bundle of small telescopes.
  box([0.3, 0.34, 0.34], [-0.33, 1.55, 0], BLANKET),
  tube('x', 0.2, 0.13, [-0.57, 1.47, 0.08], SILVER),
  tube('x', 0.02, 0.1, [-0.675, 1.47, 0.08], DARK),
  tube('z', 0.2, 0.13, [-0.36, 1.62, 0.26], SILVER),
  tube('z', 0.02, 0.1, [-0.36, 1.62, 0.365], DARK),
  tube('z', 0.2, 0.13, [-0.3, 1.48, -0.26], FOIL),
  tube('y', 0.16, 0.1, [-0.4, 1.78, -0.08], SILVER),
  // Plasma: three cups that look back at the Sun, and one to the side.
  box([0.2, 0.3, 0.3], [-0.24, 2.2, 0], FOIL),
  faceted(
    lathe(
      [
        [-0.56, 0],
        [-0.54, 0.09],
        [-0.38, 0.24],
        [-0.33, 0.24],
      ],
      PLATE,
      6,
    ).translate(0, 2.2, 0),
  ),
  ...[0.5, 2.6, 4.7].map((a) =>
    tube('x', 0.02, 0.1, [0, 0, 0], DARK)
      .rotateZ(-0.83)
      .translate(-0.475, 0.165, 0)
      .rotateX(a)
      .translate(0, 2.2, 0),
  ),
  // Particles of low energy: a drum that turns on a box.
  box([0.2, 0.26, 0.24], [0.24, 2.05, 0], BLANKET),
  tube('x', 0.2, 0.22, [0.42, 2.05, 0], FOIL),
  tube('z', 0.32, 0.1, [0.46, 2.05, 0], SILVER),
  ...both((side) => [tube('z', 0.02, 0.07, [0.46, 2.05, side * 0.17], DARK)]),
  // The joint that turns the cameras.
  tube('y', 0.34, 0.24, [0, 3.07, 0], SHADE),
  tube('y', 0.05, 0.3, [0, 3, 0], SILVER),
];

/** A camera or a telescope along x, with its lens at the end. */
const telescope = (length: number, width: number, at: Triple): BufferGeometry[] =>
  place(
    [
      lathe(
        [
          [-length / 2, 0],
          [-length / 2 + 0.01, width * 0.44],
          [-length * 0.2, width * 0.46],
          [-length * 0.18, width * 0.5],
          [length / 2 - 0.05, width * 0.5],
        ],
        BLANKET,
        14,
      ),
      lathe(
        [
          [length / 2 - 0.05, width * 0.53],
          [length / 2, width * 0.53],
          [length / 2, width * 0.42],
          [length / 2 - 0.05, width * 0.4],
        ],
        SILVER,
        16,
      ),
      tube('x', 0.02, width * 0.84, [length / 2 - 0.06, 0, 0], LENS),
      tube('x', 0.02, width * 0.3, [length / 2 - 0.04, 0, 0], SHADE),
      tube('x', 0.03, width * 1.04, [-length * 0.12, 0, 0], SHADE),
    ],
    at,
  );

/** Cameras and spectrometers side by side. They all look the same way. */
const cameras = (): BufferGeometry[] =>
  [
    crumpled(box([0.42, 0.24, 0.62], [-0.05, 0, 0], BLANKET), 0.3, 0.5, 0.3),
    box([0.5, 0.03, 0.7], [-0.05, -0.14, 0], SHADE),
    // The camera with the long lens, and the one that sees more at once.
    ...telescope(1, 0.25, [0.05, 0.13, -0.42]),
    ...telescope(0.56, 0.2, [0.12, -0.12, -0.4]),
    // Heat: a white telescope with a mirror of half a metre.
    lathe(
      [
        [-0.32, 0],
        [-0.31, 0.14],
        [-0.12, 0.16],
        [-0.02, 0.23],
        [0.28, 0.27],
        [0.28, 0.25],
        [0.02, 0.21],
        [0, 0],
      ],
      WHITE,
      24,
    ).translate(0, 0.02, 0.5),
    tube('x', 0.03, 0.14, [0.22, 0.02, 0.5], SILVER),
    ...[0.3, 2.4, 4.5].map((a) =>
      beam([0.22, 0, 0], [0.24, 0.25 * Math.cos(a), 0.25 * Math.sin(a)], 0.02, SHADE).translate(
        0,
        0.02,
        0.5,
      ),
    ),
    // Ultraviolet light: a long box. Beside it a small eye that measures how bright things are.
    box([0.62, 0.16, 0.16], [0.1, 0.22, 0], FOIL),
    box([0.02, 0.11, 0.11], [0.415, 0.22, 0], DARK),
    tube('x', 0.42, 0.15, [0.16, 0.05, 0.02], PLATE),
    tube('x', 0.02, 0.11, [0.375, 0.05, 0.02], LENS),
  ].map((part) => part.rotateY(-0.4));

/** A power source: rows of bolts on a dark drum with six ribs, warm from plutonium. */
function powerSource(from: number): BufferGeometry[] {
  const long = 0.583;
  const middle = from + long / 2;
  const row = (y: number, wide: number): Section => oval({ x: y, wide, high: wide }, 20);
  const drum = skin(
    [
      row(0, 0.24),
      row(0.035, 0.33),
      ...[0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.49].map((y) => row(y, 0.33)),
      row(0.548, 0.33),
      row(long, 0.24),
    ],
    (x, y, z) => {
      if (x < 0.07 || x > 0.5) return SHADE;
      const bolt = Math.floor((Math.atan2(z, y) / Math.PI + 1) * 10) + Math.floor(x / 0.07);
      return bolt % 2 ? [0.33, 0.32, 0.34] : [0.19, 0.19, 0.22];
    },
  );
  return [
    drum.rotateZ(Math.PI / 2).translate(0, from, 0),
    ...[0, 1, 2].map((k) =>
      box([0.397, 0.47, 0.022], [0, middle, 0], TRUSS).rotateY((k * Math.PI) / 3 + 0.2),
    ),
    tube('y', 0.07, 0.18, [0, from - 0.03, 0], SILVER),
  ];
}

const powerBoom = (): BufferGeometry[] => [
  // Struts from the body to the hinge, and from there to the three sources in a row.
  bars(
    [0.28, -0.28].flatMap((z): Bar[] => [
      [[-0.2, 0.9, z], [0.02, 1.6, 0.18 * z], 0.05],
      [[0.21, 0.9, z], [0.02, 1.6, 0.18 * z], 0.05],
      [[0.21, 0.9, z], [-0.09, 1.25, 0.6 * z], 0.035],
    ]),
    TRUSS,
  ),
  tube('z', 0.26, 0.13, [0.02, 1.64, 0], SILVER),
  tube('y', 0.22, 0.12, [0.02, 1.78, 0], SHADE),
  ...[1.91, 2.56, 3.21].flatMap(powerSource).map((part) => part.translate(0.02, 0, 0)),
  tube('y', 0.05, 0.15, [0.02, 3.81, 0], SILVER),
];

/** Where the mast leaves its case, and its end 13 m further out. */
const CASE = 1.55;
const END = CASE + 13;

const magnetometerBoom = (): BufferGeometry[] => {
  const corner = (k: number): Rail => {
    const a = (k * 2 * Math.PI) / 3 + 0.5;
    const [x, z] = [0.15 * Math.cos(a), 0.15 * Math.sin(a)];
    return [
      [x, CASE, z],
      [x, END - 0.1, z],
    ];
  };
  const sensor = (y: number, wide: number, color: Triple) =>
    lathe(
      [
        [-0.15, 0],
        [-0.15, 0.1],
        [-0.13, wide / 2 - 0.04],
        [-0.09, wide / 2],
        [0.09, wide / 2],
        [0.13, wide / 2 - 0.04],
        [0.15, 0.1],
        [0.15, 0],
      ],
      color,
      14,
    )
      .rotateZ(Math.PI / 2)
      .translate(0, y, 0);
  return [
    // It was folded in this case for the launch.
    tube('y', CASE - 0.88, 0.38, [0, (CASE + 0.88) / 2, 0], SILVER),
    ...[0.98, 1.25, CASE - 0.02].map((y) => tube('y', 0.05, 0.43, [0, y, 0], SHADE)),
    truss([corner(0), corner(1), corner(2)], 26, [0.06, 0.035], [0.78, 0.56, 0.3]),
    // Two sensors for strong fields near the body, and two for weak ones far from it.
    sensor(CASE + 0.7, 0.38, FOIL),
    sensor(CASE + 1.8, 0.38, FOIL),
    sensor((CASE + END) / 2, 0.44, WHITE),
    sensor(END - 0.15, 0.44, WHITE),
  ];
};

/** Two antennas of 10 m at a right angle, which listen to radio waves and to the thin gas. */
const antennas = (): BufferGeometry[] => {
  const tilt = (28 * Math.PI) / 180;
  const root: Triple = [HALF + 0.12, 0.72, 0];
  const s = Math.SQRT1_2;
  return turned(
    [
      box([0.2, 0.26, 0.36], [HALF + 0.12, 0.62, 0], FOIL),
      ...both((side) => {
        const way = (length: number): Triple => [
          root[0] + length * s * Math.sin(tilt),
          root[1] + length * s * Math.cos(tilt),
          root[2] + side * (0.1 + length * s),
        ];
        return [beam(way(0), way(0.3), 0.13, SILVER), beam(way(0), way(10), 0.06, COPPER)];
      }),
    ],
    (258 * Math.PI) / 180,
  );
};

export const voyager = (): MachineGeometry => {
  const machine = build([
    ...dish(),
    ...feed(),
    ...body(),
    ...target(),
    ...turned([...scienceBoom(), ...place(cameras(), [0.03, 3.38, 0])], SCIENCE),
    ...turned(powerBoom(), POWER),
    ...turned(magnetometerBoom(), MAST),
    ...antennas(),
  ]);
  // The body is far from the middle, because one boom is so much longer than the others.
  machine.hull.center();
  return machine;
};
